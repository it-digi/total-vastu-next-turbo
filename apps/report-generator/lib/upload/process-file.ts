import { ensureBrowserPolyfills } from '../polyfills';

export interface ProcessedPlanImage {
  dataUrl: string;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  sourceType: 'approved_map' | 'sketch';
  pageCount?: number;
  selectedPage?: number;
  pdfPage?: any;
}

/**
 * Renders a specific page of a PDF file to an HTMLCanvasElement at 2x scale (TP §6.1).
 */
export async function renderPdfPage(
  fileOrBuffer: File | ArrayBuffer,
  pageNumber: number = 1
): Promise<{ canvas: HTMLCanvasElement; pageCount: number; dataUrl: string; page: any }> {
  ensureBrowserPolyfills();
  const pdfjsLib = await import('pdfjs-dist');

  // Configure worker
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
  }

  const sourceBuffer =
    fileOrBuffer instanceof ArrayBuffer ? fileOrBuffer : await fileOrBuffer.arrayBuffer();

  // Clone a copy so PDF.js worker transfer never detaches the caller's ArrayBuffer
  const clonedData = new Uint8Array(sourceBuffer.slice(0));

  const loadingTask = pdfjsLib.getDocument({ data: clonedData });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  const validPageNum = Math.min(Math.max(1, pageNumber), pageCount);
  const page = await pdf.getPage(validPageNum);

  // Render at 2x scale for crisp architectural lines
  const viewport = page.getViewport({ scale: 2.0 });

  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create 2D canvas context for PDF rendering');

  const renderContext = {
    canvasContext: context,
    viewport,
  };

  await (page.render as any)(renderContext).promise;

  return {
    canvas,
    pageCount,
    dataUrl: canvas.toDataURL('image/png'),
    page,
  };
}


const MAX_IMAGE_SIDE = 4096;

/** Draws a raster plan (photo / scan) onto a canvas, scaled down if it is very large. */
export async function renderImage(
  buffer: ArrayBuffer,
  mime: string,
): Promise<{ canvas: HTMLCanvasElement; pageCount: number; dataUrl: string }> {
  const bitmap = await createImageBitmap(new Blob([buffer], { type: mime }));
  const k = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create 2D canvas context for the plan image');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { canvas, pageCount: 1, dataUrl: canvas.toDataURL('image/png') };
}

/** Whatever the customer uploaded as a floor plan (PDF or image) -> a canvas the editor can use. */
export async function loadPlanImage(buffer: ArrayBuffer, mime: string, page: number): Promise<ProcessedPlanImage> {
  const r = mime === 'application/pdf' ? await renderPdfPage(buffer, page) : await renderImage(buffer, mime);
  return {
    dataUrl: r.dataUrl,
    width: r.canvas.width,
    height: r.canvas.height,
    canvas: r.canvas,
    sourceType: 'approved_map',
    pageCount: r.pageCount,
    selectedPage: mime === 'application/pdf' ? Math.min(Math.max(1, page), r.pageCount) : 1,
  };
}
