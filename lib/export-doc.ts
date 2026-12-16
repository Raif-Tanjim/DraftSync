import {
  Document as DocxDocument,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
  UnderlineType,
} from 'docx';
import TurndownService from 'turndown';

export function slugifyTitle(title: string): string {
  return (
    (title || 'document')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'document'
  );
}

export function convertHtmlToMarkdown(html: string): string {
  const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-' });
  return turndown.turndown(html || '');
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

interface InlineStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  code?: boolean;
}

/**
 * Parses inline HTML tags (<strong>, <b>, <em>, <i>, <u>, <code>) into docx TextRuns.
 */
function parseInlineRuns(htmlFragment: string): TextRun[] {
  const runs: TextRun[] = [];
  const tokenRegex = /(<\/?(?:strong|b|em|i|u|code|mark|br)\b[^>]*>)/gi;
  const parts = htmlFragment.split(tokenRegex);

  const style: InlineStyle = {};
  let boldDepth = 0;
  let italicDepth = 0;
  let underlineDepth = 0;
  let codeDepth = 0;

  for (const part of parts) {
    if (!part) continue;
    const lower = part.toLowerCase();

    if (lower === '<strong>' || lower === '<b>') {
      boldDepth++;
      style.bold = true;
    } else if (lower === '</strong>' || lower === '</b>') {
      boldDepth = Math.max(0, boldDepth - 1);
      style.bold = boldDepth > 0;
    } else if (lower === '<em>' || lower === '<i>') {
      italicDepth++;
      style.italics = true;
    } else if (lower === '</em>' || lower === '</i>') {
      italicDepth = Math.max(0, italicDepth - 1);
      style.italics = italicDepth > 0;
    } else if (lower === '<u>') {
      underlineDepth++;
      style.underline = true;
    } else if (lower === '</u>') {
      underlineDepth = Math.max(0, underlineDepth - 1);
      style.underline = underlineDepth > 0;
    } else if (lower === '<code>') {
      codeDepth++;
      style.code = true;
    } else if (lower === '</code>') {
      codeDepth = Math.max(0, codeDepth - 1);
      style.code = codeDepth > 0;
    } else if (lower.startsWith('<br')) {
      runs.push(new TextRun({ break: 1 }));
    } else if (lower.startsWith('<')) {
      // Skip other inline tags like <mark>, <span>
    } else {
      const text = decodeEntities(part);
      if (text.length > 0) {
        runs.push(
          new TextRun({
            text,
            bold: style.bold,
            italics: style.italics,
            underline: style.underline ? { type: UnderlineType.SINGLE } : undefined,
            font: style.code ? 'Courier New' : undefined,
          })
        );
      }
    }
  }

  if (runs.length === 0) {
    runs.push(new TextRun(''));
  }
  return runs;
}

function buildDocxDocument(title: string, html: string): DocxDocument {
  const children: Paragraph[] = [
    new Paragraph({
      text: title || 'Untitled Document',
      heading: HeadingLevel.TITLE,
      spacing: { after: 240 },
    }),
  ];

  // Match top-level block elements in order
  const blockRegex =
    /<(h1|h2|p|blockquote|pre)\b[^>]*>([\s\S]*?)<\/\1>|<(ul|ol)\b([^>]*)>([\s\S]*?)<\/\3>/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(html)) !== null) {
    if (match[1]) {
      const tag = match[1].toLowerCase();
      const inner = match[2];

      if (tag === 'h1') {
        children.push(
          new Paragraph({
            children: parseInlineRuns(inner),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 240, after: 120 },
          })
        );
      } else if (tag === 'h2') {
        children.push(
          new Paragraph({
            children: parseInlineRuns(inner),
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
          })
        );
      } else if (tag === 'blockquote') {
        children.push(
          new Paragraph({
            children: parseInlineRuns(inner),
            indent: { left: 480 },
            spacing: { after: 120 },
          })
        );
      } else if (tag === 'pre') {
        const plain = decodeEntities(inner.replace(/<[^>]+>/g, ''));
        children.push(
          new Paragraph({
            children: [new TextRun({ text: plain, font: 'Courier New', size: 20 })],
            spacing: { before: 120, after: 120 },
          })
        );
      } else {
        // <p>
        const stripped = inner.replace(/<[^>]+>/g, '').trim();
        if (stripped.length > 0) {
          children.push(
            new Paragraph({
              children: parseInlineRuns(inner),
              spacing: { after: 120 },
            })
          );
        }
      }
    } else if (match[3]) {
      const listTag = match[3].toLowerCase();
      const listAttrs = (match[4] ?? '').toLowerCase();
      const listInner = match[5];
      const isTaskList = listAttrs.includes('tasklist');

      const liRegex = /<li\b([^>]*)>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      let index = 1;
      while ((liMatch = liRegex.exec(listInner)) !== null) {
        const liAttrs = (liMatch[1] ?? '').toLowerCase();
        const liInner = liMatch[2].replace(/<\/?p\b[^>]*>/gi, '');

        if (isTaskList) {
          const checked = liAttrs.includes('data-checked="true"');
          const prefix = checked ? '[x] ' : '[ ] ';
          children.push(
            new Paragraph({
              children: [new TextRun({ text: prefix }), ...parseInlineRuns(liInner)],
              indent: { left: 360 },
              spacing: { after: 80 },
            })
          );
        } else if (listTag === 'ol') {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: `${index}. ` }), ...parseInlineRuns(liInner)],
              indent: { left: 360 },
              spacing: { after: 80 },
            })
          );
          index++;
        } else {
          children.push(
            new Paragraph({
              children: parseInlineRuns(liInner),
              bullet: { level: 0 },
              spacing: { after: 80 },
            })
          );
        }
      }
    }
  }

  return new DocxDocument({
    sections: [{ children }],
  });
}

export async function generateDocxBlob(title: string, html: string): Promise<Blob> {
  const doc = buildDocxDocument(title, html);
  return Packer.toBlob(doc);
}

export async function generateDocxBuffer(title: string, html: string): Promise<Buffer> {
  const doc = buildDocxDocument(title, html);
  return Packer.toBuffer(doc);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
