import { marked } from 'marked';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import {
  escapeHtml,
  formatPlainTextToParagraphs,
  getFileExtension,
  isImageExtension,
} from './file-validation';

export {
  ALLOWED_IMPORT_EXTENSIONS,
  IMAGE_EXTENSIONS,
  MAX_IMPORT_BYTES,
  deriveTitleFromFilename,
  formatPlainTextToParagraphs,
  getFileExtension,
  isImageExtension,
  validateImportFile,
  type AllowedExtension,
} from './file-validation';

export class ImportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportValidationError';
  }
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

  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  return lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n');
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
    throw new ImportValidationError(
      'Image OCR must be processed in the browser before saving.'
    );
  }

  throw new ImportValidationError(
    `Unsupported file type "${ext}". Supports .txt, .md, .docx, .pdf & images with text (OCR) up to 5 MB.`
  );
}
