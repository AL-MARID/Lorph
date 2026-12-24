import Tesseract from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import readXlsxFile from 'read-excel-file/browser';
import type { ImageAttachmentPayload } from '../types';

// --- Safe Module Resolution ---
// Helpers to handle imports in browser environments (ESM/CommonJS interop)
// This prevents the "Cannot set properties of undefined" error.
const getModule = (mod: any) => mod?.default || mod;

import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Define Worker URL to match the installed library version
const PDF_WORKER_URL = pdfWorkerUrl;

// Safe PDF Worker Initialization
const initPdfWorker = () => {
  try {
    const lib = getModule(pdfjsLib);
    // Check if lib exists and GlobalWorkerOptions is available before setting
    if (lib && lib.GlobalWorkerOptions) {
      lib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
    }
  } catch (e) {
    console.warn('PDF.js worker init warning (safe to ignore if not using PDFs):', e);
  }
};

// Initialize immediately but safely
initPdfWorker();

export const processFile = async (file: File): Promise<string> => {
  const fileType = file.type;
  const fileName = file.name;

  // Requested Format: ------- Full Filename -------
  const header = `------- ${fileName} -------`;
  let content = "";

  console.log(`[FileProcessor] Processing: ${fileName} (${fileType})`);

  try {
    // A. Images (OCR)
    if (fileType.startsWith('image/')) {
      content = await processImage(file);
    }
    
    // B. PDF
    else if (fileType === 'application/pdf') {
      content = await processPdf(file);
    }

    // C. Word (.docx)
    else if (
        fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || 
        fileName.endsWith('.docx')
    ) {
      content = await processWord(file);
    }

    // D. Excel (.xlsx)
    else if (
        fileType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
        fileName.endsWith('.xlsx')
    ) {
      content = await processExcel(file);
    }

    // E. Plain Text / Code / JSON / Markdown
    else if (
        fileType.startsWith('text/') || 
        fileName.endsWith('.txt') || 
        fileName.endsWith('.md') || 
        fileName.endsWith('.json') ||
        fileName.endsWith('.js') ||
        fileName.endsWith('.ts') ||
        fileName.endsWith('.tsx') ||
        fileName.endsWith('.jsx') ||
        fileName.endsWith('.py') ||
        fileName.endsWith('.csv')
    ) {
      content = await file.text();
    } 
    else {
      content = "[System: File type not supported for text extraction, but file is attached.]";
    }

    // Return structured content
    return `${header}\n${content.trim()}\n---------------------------`;

  } catch (error) {
    console.error(`[FileProcessor] Error processing ${fileName}:`, error);
    return `${header}\n[Error extracting text: ${(error as Error).message}]\n---------------------------`;
  }
};

// --- Parsers ---

const CLIENT_VISION_MODEL_RE =
  /(?:gemini-(?:1\.5|2(?:\.\d+)?|3(?:\.\d+)?|flash|pro)|gemma-4|gpt-4o|gpt-4\.1|gpt-4-turbo|gpt-5|o3(?:-|$)|o4(?:-|$)|claude-(?:3|4|sonnet|opus|haiku)|llama-3\.2-\d+b-vision|llama-4|qwen[\w.-]*vl|pixtral|command-a-vision|aya-vision|llava|minicpm-v|mistral-small-3\.[12]|internvl|phi-3\.5-vision|phi-4-multimodal)/i;

const MAX_VISION_IMAGE_BYTES = 5 * 1024 * 1024;

export function modelSupportsVisionClient(modelId: string, explicitVision?: boolean): boolean {
  if (typeof explicitVision === 'boolean') return explicitVision;
  const id = String(modelId || '').toLowerCase();
  if (!id || /(?:text-only|embedding|whisper|tts|rerank|moderation|code-only|codex)/i.test(id)) {
    return false;
  }
  return CLIENT_VISION_MODEL_RE.test(id);
}

export function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read image data URL'));
    reader.readAsDataURL(file);
  });
}

export async function processAttachment(
  file: File,
  options: { supportsVision?: boolean } = {}
): Promise<{ text: string; imageAttachment?: ImageAttachmentPayload }> {
  const fileType = file.type || '';
  const fileName = file.name;
  const isImage = fileType.startsWith('image/') || /\.(?:png|jpe?g|webp|gif|bmp)$/i.test(fileName);

  if (!isImage) {
    return { text: await processFile(file) };
  }

  const header = `------- ${fileName} -------`;
  const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (options.supportsVision) {
    if (file.size <= MAX_VISION_IMAGE_BYTES) {
      try {
        const dataUrl = await readImageAsDataUrl(file);
        return {
          text: `${header}\n[Image attached for multimodal Vision analysis: ${fileName} (${Math.round(file.size / 1024)} KB)]\n---------------------------`,
          imageAttachment: {
            id,
            name: fileName,
            mimeType: fileType || 'image/png',
            sizeBytes: file.size,
            dataUrl,
            processingMode: 'vision',
            note: 'Sent directly to multimodal vision model',
          },
        };
      } catch {
        // Fall through to OCR fallback if reading dataUrl fails
      }
    } else {
      const ocrText = await runBilingualOcr(file);
      return {
        text: `${header}\n[Image exceeded 5 MB Vision limit; extracted visible text via OCR (eng+ara) only — full visual content was not sent.]\n${ocrText}\n---------------------------`,
        imageAttachment: {
          id,
          name: fileName,
          mimeType: fileType || 'image/png',
          sizeBytes: file.size,
          processingMode: 'ocr',
          ocrText,
          note: 'Image too large for Vision payload (>5 MB); OCR (eng+ara) text extracted instead',
        },
      };
    }
  }

  // Non-vision model: run bilingual eng+ara OCR and disclose honestly that OCR only extracts visible text
  try {
    const ocrText = await runBilingualOcr(file);
    return {
      text: `${header}\n[OCR (eng+ara) text extracted — selected model does NOT support full visual image understanding.]\n${ocrText}\n---------------------------`,
      imageAttachment: {
        id,
        name: fileName,
        mimeType: fileType || 'image/png',
        sizeBytes: file.size,
        processingMode: 'ocr',
        ocrText,
        note: 'OCR (eng+ara) only: visible text extracted because selected model does not support Vision',
      },
    };
  } catch (err: any) {
    return {
      text: `${header}\n[Unsupported: selected model does not support Vision and OCR failed (${err?.message || 'error'}).]\n---------------------------`,
      imageAttachment: {
        id,
        name: fileName,
        mimeType: fileType || 'image/png',
        sizeBytes: file.size,
        processingMode: 'unsupported',
        note: 'Model lacks Vision and OCR extraction failed',
      },
    };
  }
}

export const runBilingualOcr = async (file: File): Promise<string> => {
  const tesseract = getModule(Tesseract);
  const result = await tesseract.recognize(file, 'eng+ara');
  return String(result?.data?.text || '').trim() || '[No readable text found in image (OCR eng+ara)]';
};

const processImage = async (file: File): Promise<string> => {
  return runBilingualOcr(file);
};

const processPdf = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  const lib = getModule(pdfjsLib);
  
  // Double check worker before loading
  if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
      lib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  }

  const loadingTask = lib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  
  let fullText = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(' ');
    fullText.push(`[Page ${i}]: ${pageText}`);
  }
  
  return fullText.join('\n\n');
};

const processWord = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  const mammothLib = getModule(mammoth);
  const result = await mammothLib.extractRawText({ arrayBuffer });
  return result.value || "[Empty Word Document]";
};

const processExcel = async (file: File): Promise<string> => {
  const reader = getModule(readXlsxFile);
  const rows = await reader(file);
  
  if (!rows || rows.length === 0) return "[Empty Excel Sheet]";

  // Simple CSV-like formatting
  return rows.map((row: any[]) => {
    return row.map((cell: any) => {
      if (cell === null || cell === undefined) return '';
      return String(cell).replace(/\n/g, ' ');
    }).join(' | ');
  }).join('\n');
};