import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { correctWordAndContext, loadBrowserDictionary } from './autocorrect';

const AUTO_CORRECT_META = 'autoCorrectApplied';
const BOUNDARY_CHARS = new Set([' ', '.', ',', '!', '?', ';', ':']);

export const AutoCorrectExtension = Extension.create({
  name: 'autoCorrect',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('autoCorrect'),

        view() {
          // Preload US English dictionary asynchronously in the browser
          void loadBrowserDictionary();
          return {};
        },

        appendTransaction(transactions, oldState, newState) {
          if (
            typeof window !== 'undefined' &&
            window.localStorage.getItem('ajaia_autocorrect') === 'false'
          ) {
            return null;
          }

          // Only react to user document changes; ignore our own transactions and undo/redo
          const docChanged = transactions.some(
            (tr) =>
              tr.docChanged &&
              !tr.getMeta(AUTO_CORRECT_META) &&
              !tr.getMeta('history$')
          );
          if (!docChanged) return null;

          const { selection } = newState;
          if (!selection.empty) return null;

          const $pos = selection.$from;
          if ($pos.parent.type.name === 'codeBlock') return null;

          const cursorPos = $pos.pos;
          const parentOffset = $pos.parentOffset;
          const textBefore = $pos.parent.textBetween(0, parentOffset, undefined, '\ufffc');

          // Detect Enter key (new empty block created after previous block)
          if (
            parentOffset === 0 &&
            newState.doc.content.size > oldState.doc.content.size &&
            oldState.selection.empty
          ) {
            const oldPos = Math.min(oldState.selection.from, newState.doc.content.size);
            const $oldInNew = newState.doc.resolve(oldPos);
            if ($oldInNew.parent.type.name !== 'codeBlock') {
              const prevBlockText = $oldInNew.parent.textBetween(
                0,
                $oldInNew.parentOffset,
                undefined,
                '\ufffc'
              );
              const match = prevBlockText.match(/(?:^|[\s(\["'])([a-zA-Z]+)$/);
              if (match) {
                const word = match[1];
                const beforeWord = prevBlockText.slice(0, prevBlockText.length - word.length);
                const prevMatch = beforeWord.match(/([a-zA-Z]+)\s+$/);
                const prevWord = prevMatch ? prevMatch[1] : undefined;
                const result = correctWordAndContext(word, prevWord);

                if (result.changed) {
                  const tr = newState.tr.setMeta(AUTO_CORRECT_META, true);
                  const wordEnd = oldPos;
                  const wordStart = wordEnd - word.length;

                  if (result.removeDuplicate && prevWord) {
                    const spaceLen = beforeWord.length - beforeWord.trimEnd().length;
                    tr.delete(wordStart - spaceLen, wordEnd);
                    return tr;
                  }

                  if (result.word !== word) {
                    tr.insertText(result.word, wordStart, wordEnd);
                  }
                  if (result.prevWord && prevWord) {
                    const spaceLen = beforeWord.length - beforeWord.trimEnd().length;
                    const prevEnd = wordStart - spaceLen;
                    const prevStart = prevEnd - prevWord.length;
                    tr.insertText(result.prevWord, prevStart, prevEnd);
                  }
                  return tr.docChanged ? tr : null;
                }
              }
            }
            return null;
          }

          if (textBefore.length === 0) return null;

          // 1. Capitalize first letter of block or after sentence-ending punctuation
          const lastChar = textBefore[textBefore.length - 1];
          if (/^[a-z]$/.test(lastChar)) {
            const beforeLast = textBefore.slice(0, -1);
            if (beforeLast.length === 0 || /[.!?]\s+$/.test(beforeLast)) {
              const tr = newState.tr
                .insertText(lastChar.toUpperCase(), cursorPos - 1, cursorPos)
                .setMeta(AUTO_CORRECT_META, true);
              return tr;
            }
            return null;
          }

          // 2. Word-boundary trigger (" ", ".", ",", "!", "?", ";", ":")
          if (!BOUNDARY_CHARS.has(lastChar)) return null;

          // Collapse accidental double spaces
          if (lastChar === ' ' && textBefore.endsWith('  ')) {
            const tr = newState.tr
              .delete(cursorPos - 1, cursorPos)
              .setMeta(AUTO_CORRECT_META, true);
            return tr;
          }

          const beforeBoundary = textBefore.slice(0, -1);
          const wordMatch = beforeBoundary.match(/(?:^|[\s(\["'])([a-zA-Z]+)$/);
          if (!wordMatch) return null;

          const word = wordMatch[1];
          const wordEnd = cursorPos - 1;
          const wordStart = wordEnd - word.length;

          const beforeWord = beforeBoundary.slice(0, beforeBoundary.length - word.length);
          const prevMatch = beforeWord.match(/([a-zA-Z]+)\s+$/);
          const prevWord = prevMatch ? prevMatch[1] : undefined;

          const result = correctWordAndContext(word, prevWord);
          if (!result.changed) return null;

          const tr = newState.tr.setMeta(AUTO_CORRECT_META, true);

          if (result.removeDuplicate && prevWord) {
            const spaceLen = beforeWord.length - beforeWord.trimEnd().length;
            tr.delete(wordStart - spaceLen, wordEnd);
            return tr;
          }

          // Apply right-to-left so earlier positions stay valid
          if (result.word !== word) {
            tr.insertText(result.word, wordStart, wordEnd);
          }
          if (result.prevWord && prevWord) {
            const spaceLen = beforeWord.length - beforeWord.trimEnd().length;
            const prevEnd = wordStart - spaceLen;
            const prevStart = prevEnd - prevWord.length;
            tr.insertText(result.prevWord, prevStart, prevEnd);
          }

          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});
