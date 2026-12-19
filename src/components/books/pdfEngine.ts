import * as pdfjsLib from 'pdfjs-dist';
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { jsPDF } from 'jspdf';
import {
  drawAppleHighlighterStroke,
  drawApplePenStroke,
  type RenderTransform,
} from '../annotation/strokeEngine';
import type { AnnotationStroke } from '../annotation/types';
import type { PdfOutlineItem, PdfRotation, PdfSearchMatch } from './booksTypes';

let workerConfigured = false;
export function ensurePdfWorkerConfigured(): void {
  if (workerConfigured) return;
  workerConfigured = true;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
}

export async function loadPdfDocument(
  buffer: ArrayBuffer,
  password?: string
): Promise<PDFDocumentProxy> {
  ensurePdfWorkerConfigured();
  // Always clone buffer into a fresh Uint8Array so pdf.js worker transfer never detaches caller's buffer.
  const dataCopy = new Uint8Array(buffer.slice(0));
  const loadingTask: PDFDocumentLoadingTask = pdfjsLib.getDocument({
    data: dataCopy,
    password,
    useWorkerFetch: false,
  });
  return loadingTask.promise;
}

export async function destroyPdfDocument(doc: PDFDocumentProxy | null | undefined): Promise<void> {
  if (!doc) return;
  try {
    await doc.cleanup().catch(() => undefined);
  } catch {
    // Ignore cleanup errors
  }
  try {
    await doc.loadingTask.destroy();
  } catch {
    // Ignore destroy errors
  }
}

export function isPasswordRequiredError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'PasswordException';
}

export async function renderThumbnailFromPage(
  page: PDFPageProxy,
  targetWidth = 260
): Promise<string | null> {
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    if (baseViewport.width <= 0 || baseViewport.height <= 0) return null;
    const scale = Math.max(0.12, targetWidth / baseViewport.width);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const task = page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    });
    await task.promise;
    return canvas.toDataURL('image/jpeg', 0.84);
  } catch {
    return null;
  }
}

export async function inspectPdfBuffer(buffer: ArrayBuffer): Promise<{
  pageCount: number;
  coverDataUrl: string | null;
  detectedTitle: string | null;
}> {
  let doc: PDFDocumentProxy | null = null;
  try {
    doc = await loadPdfDocument(buffer);
    const pageCount = Math.max(1, doc.numPages);
    let detectedTitle: string | null = null;
    try {
      const meta = await doc.getMetadata();
      const info = meta?.info as { Title?: unknown } | undefined;
      if (info && typeof info.Title === 'string' && info.Title.trim().length >= 2) {
        const cleanTitle = info.Title.trim();
        if (!/^microsoft word|^untitled$/i.test(cleanTitle)) {
          detectedTitle = cleanTitle;
        }
      }
    } catch {
      // Metadata optional
    }

    let coverDataUrl: string | null = null;
    try {
      const firstPage = await doc.getPage(1);
      coverDataUrl = await renderThumbnailFromPage(firstPage, 280);
      firstPage.cleanup();
    } catch {
      coverDataUrl = null;
    }

    return { pageCount, coverDataUrl, detectedTitle };
  } finally {
    if (doc) {
      await destroyPdfDocument(doc);
    }
  }
}

type RawOutlineNode = Awaited<ReturnType<PDFDocumentProxy['getOutline']>> extends Array<infer T> | null
  ? T
  : never;

async function resolveDestinationPageNumber(
  doc: PDFDocumentProxy,
  dest: string | Array<unknown> | null
): Promise<number | null> {
  if (!dest) return null;
  try {
    const resolved = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(resolved) || resolved.length === 0) return null;
    const ref = resolved[0];
    if (typeof ref === 'number' && Number.isFinite(ref)) {
      return Math.min(doc.numPages, Math.max(1, Math.floor(ref) + 1));
    }
    if (ref && typeof ref === 'object') {
      const pageIdx = await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
      if (Number.isFinite(pageIdx)) {
        return Math.min(doc.numPages, Math.max(1, pageIdx + 1));
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function extractPdfOutline(doc: PDFDocumentProxy): Promise<PdfOutlineItem[]> {
  try {
    const rawOutline = await doc.getOutline();
    if (!rawOutline || rawOutline.length === 0) return [];

    let counter = 0;
    const convertNodes = async (nodes: RawOutlineNode[]): Promise<PdfOutlineItem[]> => {
      const items: PdfOutlineItem[] = [];
      for (const node of nodes) {
        counter += 1;
        const pageNumber = await resolveDestinationPageNumber(
          doc,
          (node.dest as string | Array<unknown> | null) ?? null
        );
        const children =
          Array.isArray(node.items) && node.items.length > 0
            ? await convertNodes(node.items as RawOutlineNode[])
            : [];
        items.push({
          id: `outline_${counter}`,
          title: (node.title || 'قسم بدون عنوان').trim(),
          pageNumber,
          items: children,
        });
      }
      return items;
    };

    return await convertNodes(rawOutline);
  } catch {
    return [];
  }
}

export function isRenderingCancelledError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { name?: string }).name === 'RenderingCancelledException';
}

export interface PdfRenderHandle {
  task: RenderTask;
  promise: Promise<{ cssWidth: number; cssHeight: number }>;
}

export function startPdfPageRender(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  targetCssWidth: number,
  dpr: number,
  extraRotation: PdfRotation = 0
): PdfRenderHandle {
  const effectiveRotation = ((page.rotate || 0) + extraRotation) % 360;
  const baseViewport = page.getViewport({ scale: 1, rotation: effectiveRotation });
  const safeCssWidth = Math.max(220, targetCssWidth);
  const cssScale = safeCssWidth / Math.max(1, baseViewport.width);
  const cssViewport = page.getViewport({ scale: cssScale, rotation: effectiveRotation });
  const safeDpr = Math.max(1, Math.min(2.5, dpr));
  const pixelViewport = page.getViewport({ scale: cssScale * safeDpr, rotation: effectiveRotation });

  const pw = Math.max(1, Math.round(pixelViewport.width));
  const ph = Math.max(1, Math.round(pixelViewport.height));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة سياق الرسم للصفحة.');
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, pw, ph);
  ctx.restore();

  const task = page.render({
    canvas,
    canvasContext: ctx,
    viewport: pixelViewport,
  });

  const promise = task.promise.then(() => ({
    cssWidth: Math.round(cssViewport.width),
    cssHeight: Math.round(cssViewport.height),
  }));

  return { task, promise };
}

export async function renderPdfTextLayer(
  page: PDFPageProxy,
  container: HTMLElement,
  targetCssWidth: number,
  extraRotation: PdfRotation = 0
): Promise<{ cancel: () => void; promise: Promise<void> }> {
  const effectiveRotation = ((page.rotate || 0) + extraRotation) % 360;
  const baseViewport = page.getViewport({ scale: 1, rotation: effectiveRotation });
  const safeCssWidth = Math.max(220, targetCssWidth);
  const cssScale = safeCssWidth / Math.max(1, baseViewport.width);
  const viewport = page.getViewport({ scale: cssScale, rotation: effectiveRotation });

  container.replaceChildren();
  container.style.setProperty('--scale-factor', String(cssScale));

  const textLayer = new pdfjsLib.TextLayer({
    textContentSource: page.streamTextContent(),
    container,
    viewport,
  });

  return {
    cancel: () => {
      try {
        textLayer.cancel();
      } catch {
        // Ignore cancellation
      }
    },
    promise: textLayer.render().then(() => undefined),
  };
}

export function normalizeArabicSearchText(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ى]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export async function searchPdfDocument(options: {
  doc: PDFDocumentProxy;
  query: string;
  signal: AbortSignal;
  onProgress: (matches: PdfSearchMatch[], scannedPages: number) => void;
}): Promise<PdfSearchMatch[]> {
  const { doc, query, signal, onProgress } = options;
  const normalizedQuery = normalizeArabicSearchText(query);
  if (normalizedQuery.length < 2) {
    onProgress([], doc.numPages);
    return [];
  }

  const results: PdfSearchMatch[] = [];
  const total = doc.numPages;

  for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
    if (signal.aborted) break;

    let page: PDFPageProxy | null = null;
    try {
      page = await doc.getPage(pageNumber);
      if (signal.aborted) break;

      const textContent = await page.getTextContent();
      const rawText = (textContent.items as Array<{ str?: string }>)
        .map((item) => item.str || '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (rawText) {
        const normPage = normalizeArabicSearchText(rawText);
        let idx = normPage.indexOf(normalizedQuery);
        if (idx !== -1) {
          let matchCount = 0;
          let scanPos = idx;
          while (scanPos !== -1) {
            matchCount += 1;
            scanPos = normPage.indexOf(normalizedQuery, scanPos + normalizedQuery.length);
          }

          // Map approximate normalized index back to raw string window for readable snippet
          const ratio = normPage.length > 0 ? idx / normPage.length : 0;
          const approxCenter = Math.floor(ratio * rawText.length);
          const start = Math.max(0, approxCenter - 28);
          const end = Math.min(rawText.length, approxCenter + 64);
          const prefix = start > 0 ? '...' : '';
          const suffix = end < rawText.length ? '...' : '';
          const snippet = `${prefix}${rawText.slice(start, end).trim()}${suffix}`;

          results.push({
            id: `hit_${pageNumber}`,
            pageNumber,
            snippet,
            matchCount,
          });
        }
      }
    } catch {
      // Ignore individual page extraction errors
    } finally {
      if (page) {
        try {
          page.cleanup();
        } catch {
          // Ignore cleanup
        }
      }
    }

    if (pageNumber % 6 === 0 || pageNumber === total) {
      onProgress([...results], pageNumber);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }

  return results;
}

function drawStrokesOnExportCanvas(
  targetCanvas: HTMLCanvasElement,
  strokes: ReadonlyArray<AnnotationStroke>,
  cssWidth: number,
  cssHeight: number,
  dpr: number
): void {
  if (!strokes || strokes.length === 0) return;

  const pw = targetCanvas.width;
  const ph = targetCanvas.height;
  const tf: RenderTransform = {
    scaleX: cssWidth / 1000,
    scaleY: cssHeight / 1000,
    offsetX: 0,
    offsetY: 0,
    unitScale: Math.max(0.55, Math.min(1.65, cssWidth / 920)),
  };

  const hlStrokes = strokes.filter((s) => s.kind === 'highlighter');
  const penStrokes = strokes.filter((s) => s.kind !== 'highlighter');

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  if (hlStrokes.length > 0) {
    const hlLayer = document.createElement('canvas');
    hlLayer.width = pw;
    hlLayer.height = ph;
    const hlCtx = hlLayer.getContext('2d');
    const scratch = document.createElement('canvas');
    if (hlCtx) {
      for (const stroke of hlStrokes) {
        drawAppleHighlighterStroke(hlCtx, scratch, stroke, tf, dpr, dpr, false);
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(hlLayer, 0, 0);
      ctx.restore();
    }
  }

  if (penStrokes.length > 0) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const stroke of penStrokes) {
      drawApplePenStroke(ctx, stroke, tf, false, undefined, true);
    }
    ctx.restore();
  }
}

async function renderCompositedPdfPageCanvas(options: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  targetWidth: number;
  dpr: number;
  extraRotation?: PdfRotation;
  strokes?: ReadonlyArray<AnnotationStroke>;
}): Promise<{ canvas: HTMLCanvasElement; cssWidth: number; cssHeight: number }> {
  const { doc, pageNumber, targetWidth, dpr, extraRotation = 0, strokes = [] } = options;
  const page = await doc.getPage(pageNumber);
  try {
    const canvas = document.createElement('canvas');
    const { promise } = startPdfPageRender(page, canvas, targetWidth, dpr, extraRotation);
    const { cssWidth, cssHeight } = await promise;
    if (strokes.length > 0) {
      drawStrokesOnExportCanvas(canvas, strokes, cssWidth, cssHeight, dpr);
    }
    return { canvas, cssWidth, cssHeight };
  } finally {
    page.cleanup();
  }
}

export async function captureAnnotatedPdfPageDataUrl(options: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  extraRotation?: PdfRotation;
  strokes: ReadonlyArray<AnnotationStroke>;
  maxWidth?: number;
}): Promise<{ imageDataUrl: string; aspectRatio: number }> {
  const { doc, pageNumber, extraRotation = 0, strokes, maxWidth = 1040 } = options;
  const { canvas } = await renderCompositedPdfPageCanvas({
    doc,
    pageNumber,
    targetWidth: maxWidth,
    dpr: 1.25,
    extraRotation,
    strokes,
  });
  const aspectRatio = canvas.height > 0 ? canvas.width / canvas.height : 0.707;
  const imageDataUrl = canvas.toDataURL('image/jpeg', 0.86);
  return { imageDataUrl, aspectRatio };
}

export async function exportAnnotatedPdfPagePng(options: {
  doc: PDFDocumentProxy;
  bookTitle: string;
  pageNumber: number;
  extraRotation?: PdfRotation;
  strokes: ReadonlyArray<AnnotationStroke>;
}): Promise<void> {
  const { doc, bookTitle, pageNumber, extraRotation = 0, strokes } = options;
  const { canvas } = await renderCompositedPdfPageCanvas({
    doc,
    pageNumber,
    targetWidth: 1360,
    dpr: 1.5,
    extraRotation,
    strokes,
  });
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeName = (bookTitle || 'كتاب').replace(/[\\/:*?"<>|]/g, '_').trim();
  link.href = dataUrl;
  link.download = `${safeName}_ص_${pageNumber}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportAnnotatedPdfPages(options: {
  doc: PDFDocumentProxy;
  bookTitle: string;
  pageNumbers: number[];
  extraRotation?: PdfRotation;
  getStrokesForPage: (pageNumber: number) => ReadonlyArray<AnnotationStroke>;
  includeAnnotations?: boolean;
  onProgress?: (current: number, total: number) => void;
}): Promise<void> {
  const {
    doc,
    bookTitle,
    pageNumbers,
    extraRotation = 0,
    getStrokesForPage,
    includeAnnotations = true,
    onProgress,
  } = options;
  if (pageNumbers.length === 0) return;

  let pdf: jsPDF | null = null;
  const exportWidth = 1240;
  const exportDpr = 1.5;

  for (let i = 0; i < pageNumbers.length; i++) {
    const pageNumber = pageNumbers[i];
    onProgress?.(i + 1, pageNumbers.length);

    const strokes = includeAnnotations ? getStrokesForPage(pageNumber) : [];
    const { canvas } = await renderCompositedPdfPageCanvas({
      doc,
      pageNumber,
      targetWidth: exportWidth,
      dpr: exportDpr,
      extraRotation,
      strokes,
    });

    const orientation = canvas.width >= canvas.height ? 'l' : 'p';
    const ptWidth = Math.round((canvas.width / exportDpr) * 0.75);
    const ptHeight = Math.round((canvas.height / exportDpr) * 0.75);

    if (!pdf) {
      pdf = new jsPDF({
        orientation,
        unit: 'pt',
        format: [ptWidth, ptHeight],
        compress: true,
      });
    } else {
      pdf.addPage([ptWidth, ptHeight], orientation);
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, ptWidth, ptHeight, undefined, 'FAST');
  }

  if (pdf) {
    const safeName = (bookTitle || 'كتاب').replace(/[\\/:*?"<>|]/g, '_').trim();
    pdf.save(`${safeName}_مشروح.pdf`);
  }
}
