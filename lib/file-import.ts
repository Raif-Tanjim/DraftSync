import { marked } from 'marked';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { createWorker } from 'tesseract.js';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMPORT_EXTENSIONS = [
  '.txt',
  '.md',
  '.docx',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
] as const;

export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'] as const;

export type AllowedExtension = (typeof ALLOWED_IMPORT_EXTENSIONS)[number];

export class ImportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportValidationError';
  }
}

export function getFileExtension(fileName: string): string {
  const trimmed = fileName.trim().toLowerCase();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot === -1) return '';
  return trimmed.slice(lastDot);
}

export function isImageExtension(ext: string): boolean {
  return IMAGE_EXTENSIONS.includes(ext as (typeof IMAGE_EXTENSIONS)[number]);
}

export function validateImportFile(
  fileName: string,
  byteLength: number
): { ok: true; ext: AllowedExtension } | { ok: false; error: string } {
  const ext = getFileExtension(fileName);
  if (!ALLOWED_IMPORT_EXTENSIONS.includes(ext as AllowedExtension)) {
    return {
      ok: false,
      error: `Unsupported file type "${ext || 'unknown'}". Supports .txt, .md, .docx, .pdf & images with text (OCR) up to 5 MB.`,
    };
  }

  if (byteLength <= 0) {
    return {
      ok: false,
      error: 'Uploaded file is empty.',
    };
  }

  if (byteLength > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      error: `File exceeds maximum allowed size of 5 MB (${(byteLength / (1024 * 1024)).toFixed(2)} MB uploaded).`,
    };
  }

  return { ok: true, ext: ext as AllowedExtension };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes raw <script> tags and strips unsafe inline event handlers / javascript: URIs.
 */
export function sanitizeHtml(html: string): string {
  return html
    .replace(/<\s*script\b[^>]*>([\s\S]*?)<\s*\/\s*script\s*>/gi, (_match, inner) => {
      return `&lt;script&gt;${escapeHtml(inner)}&lt;/script&gt;`;
    })
    .replace(/<\s*\/?\s*script\b[^>]*>/gi, (match) => escapeHtml(match))
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

export function convertFileToHtml(fileName: string, rawText: string): string {
  const ext = getFileExtension(fileName);

  if (ext === '.md') {
    const rendered = marked.parse(rawText, { async: false, gfm: true, breaks: false });
    return sanitizeHtml(typeof rendered === 'string' ? rendered : String(rendered));
  }

  // Plain .txt: wrap each line in <p> tags
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  return lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n');
}

function formatPlainTextToParagraphs(text: string, detectHeadings = false): string {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) return '';

  return lines
    .map((line) => {
      if (
        detectHeadings &&
        line.length >= 3 &&
        line.length <= 60 &&
        !/[.!?]$/.test(line) &&
        (line === line.toUpperCase() || /^[A-Z][A-Za-z0-9\s\-:&]+$/.test(line))
      ) {
        return `<h2>${escapeHtml(line)}</h2>`;
      }
      return `<p>${escapeHtml(line)}</p>`;
    })
    .join('\n');
}

export async function extractImportedFile(
  fileName: string,
  buffer: ArrayBuffer | Buffer
): Promise<{ html: string; icon: string }> {
  const ext = getFileExtension(fileName);
  const nodeBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  if (ext === '.txt' || ext === '.md') {
    const rawText = nodeBuffer.toString('utf-8');
    return {
      html: convertFileToHtml(fileName, rawText),
      icon: ext === '.md' ? '📝' : '📄',
    };
  }

  if (ext === '.docx') {
    const result = await mammoth.convertToHtml({ buffer: nodeBuffer });
    const cleanHtml = sanitizeHtml(result.value || '<p></p>');
    return {
      html: cleanHtml,
      icon: '📘',
    };
  }

  if (ext === '.pdf') {
    const { text } = await extractText(new Uint8Array(nodeBuffer), { mergePages: true });
    const trimmed = (text ?? '').trim();
    if (!trimmed) {
      throw new ImportValidationError(
        'This PDF contains no embedded text. Try uploading a screenshot or image (.png, .jpg) for OCR instead.'
      );
    }
    return {
      html: formatPlainTextToParagraphs(trimmed, true),
      icon: '📕',
    };
  }

  if (isImageExtension(ext)) {
    const worker = await createWorker('eng');
    try {
      const {
        data: { text },
      } = await worker.recognize(nodeBuffer);
      const trimmed = (text ?? '').trim();
      if (!trimmed) {
        throw new ImportValidationError('No readable text detected in this image.');
      }
      return {
        html: formatPlainTextToParagraphs(trimmed, false),
        icon: '🖼️',
      };
    } finally {
      await worker.terminate();
    }
  }

  throw new ImportValidationError(
    `Unsupported file type "${ext}". Supports .txt, .md, .docx, .pdf & images with text (OCR) up to 5 MB.`
  );
}

export function deriveTitleFromFilename(fileName: string): string {
  const base = fileName.replace(/\.(txt|md|docx|pdf|png|jpg|jpeg|webp)$/i, '').trim();
  return base || 'Imported Document';
}
