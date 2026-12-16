import { formatPlainTextToParagraphs } from './file-validation';

const TESSERACT_WORKER_URL =
  'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js';
const TESSERACT_CORE_URL =
  'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/tesseract-core.wasm.js';

export async function extractHtmlFromImageClient(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const Tesseract = await import('tesseract.js');

  const result = await Tesseract.recognize(file, 'eng', {
    workerPath: TESSERACT_WORKER_URL,
    corePath: TESSERACT_CORE_URL,
    logger: (info: { status?: string; progress?: number }) => {
      if (info.status === 'recognizing text' && typeof info.progress === 'number' && onProgress) {
        onProgress(Math.round(info.progress * 100));
      }
    },
  });

  const text = (result?.data?.text ?? '').trim();
  if (!text) {
    throw new Error('No readable text detected in this image.');
  }

  return formatPlainTextToParagraphs(text, false);
}
