import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { Bookmark, Loader2 } from 'lucide-react';
import { AnnotationSurface, useAnnotation } from '../annotation';
import { toArabicDigits } from '../../utils/mushafData';
import type { PdfPaperTheme, PdfRotation } from './booksTypes';
import {
  isRenderingCancelledError,
  normalizeArabicSearchText,
  renderPdfTextLayer,
  startPdfPageRender,
} from './pdfEngine';

interface PdfPageCanvasProps {
  doc: PDFDocumentProxy;
  bookId: string;
  pageNumber: number;
  targetWidth: number;
  extraRotation: PdfRotation;
  paperTheme: PdfPaperTheme;
  isBookmarked: boolean;
  highlightQuery?: string;
  onToggleBookmark: (pageNumber: number) => void;
  onPageFocused?: (pageNumber: number) => void;
  onPageRatioResolved?: (aspectRatio: number) => void;
  isActive?: boolean;
}

function applySearchHighlightToTextLayer(container: HTMLElement | null, query: string): void {
  if (!container) return;
  const spans = container.querySelectorAll('span');
  const normQuery = normalizeArabicSearchText(query);
  if (normQuery.length < 2) {
    spans.forEach((span) => span.classList.remove('is-search-hit'));
    return;
  }

  const tokens = normQuery.split(' ').filter((t) => t.length >= 2);
  spans.forEach((span) => {
    const text = normalizeArabicSearchText(span.textContent || '');
    if (!text) {
      span.classList.remove('is-search-hit');
      return;
    }
    const isHit =
      text.includes(normQuery) ||
      (tokens.length > 0 && tokens.some((tok) => text.includes(tok) && tok.length >= 3));
    if (isHit) {
      span.classList.add('is-search-hit');
    } else {
      span.classList.remove('is-search-hit');
    }
  });
}

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  doc,
  bookId,
  pageNumber,
  targetWidth,
  extraRotation,
  paperTheme,
  isBookmarked,
  highlightQuery = '',
  onToggleBookmark,
  onPageFocused,
  onPageRatioResolved,
  isActive = true,
}) => {
  const { activeTool } = useAnnotation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<{ w: number; h: number }>(() => ({
    w: Math.round(targetWidth),
    h: Math.round(targetWidth * 1.414),
  }));
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    let activeRenderTask: RenderTask | null = null;
    let cancelTextLayer: (() => void) | null = null;
    let pageProxyRef: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;

    setStatus('loading');

    const runRender = async () => {
      try {
        const page = await doc.getPage(pageNumber);
        pageProxyRef = page;
        if (cancelled) {
          page.cleanup();
          return;
        }

        const effectiveRotation = ((page.rotate || 0) + extraRotation) % 360;
        const baseViewport = page.getViewport({ scale: 1, rotation: effectiveRotation });
        const ratio =
          baseViewport.width > 0 ? baseViewport.height / baseViewport.width : 1.414;
        if (baseViewport.width > 0 && baseViewport.height > 0 && !cancelled) {
          onPageRatioResolved?.(baseViewport.width / baseViewport.height);
        }
        if (!cancelled) {
          setDimensions({
            w: Math.round(targetWidth),
            h: Math.max(160, Math.round(targetWidth * ratio)),
          });
        }

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2.2);
        const { task, promise } = startPdfPageRender(
          page,
          canvas,
          targetWidth,
          dpr,
          extraRotation
        );
        activeRenderTask = task;

        const rendered = await promise;
        if (cancelled) return;

        setDimensions({ w: rendered.cssWidth, h: rendered.cssHeight });
        setStatus('ready');

        // Render selectable text layer seamlessly underneath annotation surface
        const textContainer = textLayerRef.current;
        if (textContainer && !cancelled) {
          const tl = await renderPdfTextLayer(page, textContainer, targetWidth, extraRotation);
          cancelTextLayer = tl.cancel;
          await tl.promise.catch(() => undefined);
          if (!cancelled) {
            applySearchHighlightToTextLayer(textContainer, highlightQuery);
          }
        }
      } catch (err) {
        if (cancelled || isRenderingCancelledError(err)) return;
        setStatus('error');
      } finally {
        if (cancelled && pageProxyRef) {
          try {
            pageProxyRef.cleanup();
          } catch {
            // Ignore cleanup failure
          }
        }
      }
    };

    void runRender();

    return () => {
      cancelled = true;
      if (activeRenderTask) {
        try {
          activeRenderTask.cancel();
        } catch {
          // Ignore cancellation error
        }
      }
      if (cancelTextLayer) {
        cancelTextLayer();
      }
      if (pageProxyRef) {
        try {
          pageProxyRef.cleanup();
        } catch {
          // Ignore cleanup
        }
      }
    };
  }, [doc, extraRotation, onPageRatioResolved, pageNumber, targetWidth]);

  // Re-apply search highlights immediately when query changes without re-rendering PDF canvas
  useEffect(() => {
    applySearchHighlightToTextLayer(textLayerRef.current, highlightQuery);
  }, [highlightQuery, status]);

  const isCursorMode = activeTool === 'cursor';

  return (
    <div
      className={`pdf-page-sheet is-theme-${paperTheme}`}
      style={{
        width: `${dimensions.w}px`,
        height: `${dimensions.h}px`,
      }}
      onPointerDown={() => onPageFocused?.(pageNumber)}
    >
      <div className="pdf-page-canvas-wrap">
        <canvas ref={canvasRef} className="pdf-page-canvas" />
        <div
          ref={textLayerRef}
          className={`pdf-text-layer ${isCursorMode ? 'is-selectable' : ''}`}
          aria-hidden={!isCursorMode && !highlightQuery}
        />
      </div>

      <AnnotationSurface
        surfaceId={`pdf:${bookId}:page:${pageNumber}`}
        isActive={isActive}
        ariaLabel={`طبقة الشرح على الصفحة ${toArabicDigits(pageNumber)}`}
        className="pdf-page-annotation-surface"
      />

      <div className={`pdf-page-chrome ${isCursorMode ? 'is-interactive' : ''}`}>
        <span className="pdf-page-badge" aria-label={`صفحة ${pageNumber}`}>
          {toArabicDigits(pageNumber)}
        </span>
        <button
          type="button"
          className={`pdf-page-bookmark-btn ${isBookmarked ? 'is-bookmarked' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(pageNumber);
          }}
          title={isBookmarked ? 'إزالة العلامة عن الصفحة' : 'حفظ علامة لهذه الصفحة'}
          aria-label={isBookmarked ? 'إزالة علامة الصفحة' : 'إضافة علامة للصفحة'}
          aria-pressed={isBookmarked}
        >
          <Bookmark
            className="w-3.5 h-3.5"
            fill={isBookmarked ? 'currentColor' : 'none'}
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </button>
      </div>

      {status === 'loading' && (
        <div className="pdf-page-loading-veil" aria-live="polite">
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
          <span>جارٍ تجهيز الصفحة {toArabicDigits(pageNumber)}...</span>
        </div>
      )}

      {status === 'error' && (
        <div className="pdf-page-error-veil" role="alert">
          <span>تعذر عرض الصفحة {toArabicDigits(pageNumber)}</span>
        </div>
      )}
    </div>
  );
};
