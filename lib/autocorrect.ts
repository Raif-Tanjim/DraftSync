import Typo from 'typo-js';

export const TYPO_MAP: Record<string, string> = {
  fot: 'for',
  ths: 'the',
  teh: 'the',
  adn: 'and',
  taht: 'that',
  waht: 'what',
  wiht: 'with',
  jsut: 'just',
  becuase: 'because',
  recieve: 'receive',
  beleive: 'believe',
  seperate: 'separate',
  occured: 'occurred',
  definately: 'definitely',
  tommorow: 'tomorrow',
  untill: 'until',
  wich: 'which',
  dont: "don't",
  cant: "can't",
  wont: "won't",
  im: "I'm",
  ive: "I've",
  didint: "didn't",
  doesnt: "doesn't",
  isnt: "isn't",
  wasnt: "wasn't",
  i: 'I',
};

const SILENT_H_WORDS = /^(hour|hours|hourly|honest|honestly|honor|honorable|heir|heirs|herb|herbs)$/i;

let cachedDictionary: Typo | null = null;
let loadPromise: Promise<Typo | null> | null = null;

/**
 * Synchronously loads Typo("en_US") in Node.js (for tests/SSR) if not already cached.
 */
export function getSyncDictionary(): Typo | null {
  if (cachedDictionary) return cachedDictionary;
  if (typeof window !== 'undefined') return null;

  try {
    // Dynamic require so Next.js browser bundler never bundles `fs` or `path`
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs') as typeof import('node:fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('node:path') as typeof import('node:path');
    const dictDir = path.join(process.cwd(), 'public', 'dictionaries', 'en_US');
    const affData = fs.readFileSync(path.join(dictDir, 'en_US.aff'), 'utf-8');
    const dicData = fs.readFileSync(path.join(dictDir, 'en_US.dic'), 'utf-8');
    cachedDictionary = new Typo('en_US', affData, dicData);
    return cachedDictionary;
  } catch {
    return null;
  }
}

/**
 * Asynchronously loads Typo("en_US") in the browser via /dictionaries/en_US/*.
 */
export async function loadBrowserDictionary(): Promise<Typo | null> {
  if (cachedDictionary) return cachedDictionary;
  if (typeof window === 'undefined') return getSyncDictionary();

  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        const [affRes, dicRes] = await Promise.all([
          fetch('/dictionaries/en_US/en_US.aff'),
          fetch('/dictionaries/en_US/en_US.dic'),
        ]);
        if (!affRes.ok || !dicRes.ok) return null;
        const [affData, dicData] = await Promise.all([affRes.text(), dicRes.text()]);
        cachedDictionary = new Typo('en_US', affData, dicData);
        return cachedDictionary;
      } catch {
        return null;
      }
    })();
  }
  return loadPromise;
}

function matchWordCase(original: string, replacement: string): string {
  if (replacement === 'I' || replacement.startsWith("I'")) {
    return replacement;
  }
  if (original.length > 0 && original[0] === original[0].toUpperCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

export interface ContextCorrectionResult {
  word: string;
  prevWord?: string;
  removeDuplicate?: boolean;
  changed: boolean;
}

export function correctWordAndContext(
  word: string,
  prevWord?: string
): ContextCorrectionResult {
  if (!word) return { word, changed: false };

  const lower = word.toLowerCase();
  const prevLower = prevWord?.toLowerCase();

  // 1. Contextual grammar rules on (prevWord, word)
  if (prevLower === 'go' || prevLower === 'going' || prevLower === 'went') {
    if (lower === 'at') {
      return {
        word: matchWordCase(word, 'to'),
        changed: true,
      };
    }
  }

  if (prevLower === 'should' || prevLower === 'could' || prevLower === 'would') {
    if (lower === 'of') {
      return {
        word: matchWordCase(word, 'have'),
        changed: true,
      };
    }
  }

  // Duplicate consecutive words (e.g. "the the", "to to")
  if (prevLower && prevLower === lower && /^[a-zA-Z]+$/.test(word)) {
    return {
      word,
      removeDuplicate: true,
      changed: true,
    };
  }

  // 2. High-confidence typo & contraction map
  let correctedWord = word;
  let wordChanged = false;
  const mapped = TYPO_MAP[lower];
  if (mapped) {
    const candidate = matchWordCase(word, mapped);
    if (candidate !== word) {
      correctedWord = candidate;
      wordChanged = true;
    }
  }

  // 3. Dictionary fallback via Typo("en_US")
  if (
    !wordChanged &&
    /^[a-zA-Z]+$/.test(correctedWord) &&
    correctedWord.length >= 3 &&
    correctedWord !== correctedWord.toUpperCase() &&
    correctedWord[0] !== correctedWord[0].toUpperCase()
  ) {
    const dict = cachedDictionary ?? getSyncDictionary();
    if (dict && !dict.check(correctedWord)) {
      const suggestions = dict.suggest(correctedWord, 3);
      if (suggestions.length > 0) {
        const best = suggestions[0];
        if (!best.includes(' ') && editDistance(lower, best.toLowerCase()) <= 2) {
          correctedWord = matchWordCase(correctedWord, best);
          wordChanged = correctedWord !== word;
        }
      }
    }
  }

  // 4. Article agreement ("a apple" -> "an apple", "an dog" -> "a dog")
  let nextPrevWord: string | undefined;
  const effectiveLower = correctedWord.toLowerCase();
  if (/^[a-zA-Z]+$/.test(correctedWord)) {
    if (prevLower === 'a') {
      if (/^[aeiou]/i.test(effectiveLower) || SILENT_H_WORDS.test(effectiveLower)) {
        nextPrevWord = matchWordCase(prevWord!, 'an');
      }
    } else if (prevLower === 'an') {
      if (!/^[aeiou]/i.test(effectiveLower) && !SILENT_H_WORDS.test(effectiveLower)) {
        nextPrevWord = matchWordCase(prevWord!, 'a');
      }
    }
  }

  return {
    word: correctedWord,
    prevWord: nextPrevWord,
    changed: wordChanged || nextPrevWord !== undefined,
  };
}

/**
 * Helper used in tests and sentence-level verification to simulate word-by-word auto-correction.
 */
export function applyAutoCorrectToSentence(input: string): string {
  const tokens = input.split(/(\s+)/);
  const wordIndices: number[] = [];

  for (let i = 0; i < tokens.length; i++) {
    if (!/^\s+$/.test(tokens[i]) && tokens[i].length > 0) {
      wordIndices.push(i);
    }
  }

  for (let w = 0; w < wordIndices.length; w++) {
    const idx = wordIndices[w];
    const prevIdx = w > 0 ? wordIndices[w - 1] : -1;
    const prevWord = prevIdx >= 0 ? tokens[prevIdx] : undefined;

    const result = correctWordAndContext(tokens[idx], prevWord);
    if (result.removeDuplicate && prevIdx >= 0) {
      tokens[idx] = '';
      if (idx - 1 >= 0 && /^\s+$/.test(tokens[idx - 1])) {
        tokens[idx - 1] = '';
      }
      continue;
    }

    if (result.prevWord && prevIdx >= 0) {
      tokens[prevIdx] = result.prevWord;
    }
    tokens[idx] = result.word;
  }

  return tokens.join('').replace(/^\s+|\s+$/g, '');
}
