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

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatPlainTextToParagraphs(text: string, detectHeadings = false): string {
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

export function deriveTitleFromFilename(fileName: string): string {
  const base = fileName.replace(/\.(txt|md|docx|pdf|png|jpg|jpeg|webp)$/i, '').trim();
  return base || 'Imported Document';
}
