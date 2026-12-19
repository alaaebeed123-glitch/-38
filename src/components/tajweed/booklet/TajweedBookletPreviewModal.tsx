import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Download, Loader2, X } from 'lucide-react';
import { ensureTajweedBookletFontsReady } from './bookletFonts';
import {
  BOOKLET_A4_HEIGHT,
  BOOKLET_A4_WIDTH,
  validateTajweedBookletPages,
  type BookletLayoutIssue,
} from './bookletLayoutGuard';
import { LathawiyaBookletPages } from './LathawiyaBookletPages';
import { NoonMeemBookletPages } from './NoonMeemBookletPages';
import type { TajweedBookletScope, TajweedBookletTheme } from './tajweedBookletTypes';
import type { ExportFileFormat } from '../../annotation/AnnotationContext';

interface TajweedBookletPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  topicId?: string;
  topicTitle: string;
  scope: TajweedBookletScope;
  onScopeChange: (scope: TajweedBookletScope) => void;
  theme: TajweedBookletTheme;
  onThemeChange: (theme: TajweedBookletTheme) => void;
  includeAnswers: boolean;
  onIncludeAnswersChange: (includeAnswers: boolean) => void;
  format: ExportFileFormat;
  onFormatChange: (format: ExportFileFormat) => void;
  isExporting: boolean;
  onDownload: () => Promise<void>;
}

const BOOKLET_PAGE_WIDTH = BOOKLET_A4_WIDTH;
const BOOKLET_PAGE_HEIGHT = BOOKLET_A4_HEIGHT;
const BOOKLET_PAGE_GAP = 24;

export const TajweedBookletPreviewModal: React.FC<TajweedBookletPreviewModalProps> = ({
  isOpen,
  onClose,
  topicId = 'lathawiya',
  topicTitle,
  scope,
  onScopeChange,
  theme,
  onThemeChange,
  includeAnswers,
  onIncludeAnswersChange,
  format,
  onFormatChange,
  isExporting,
  onDownload,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const previewPagesHostRef = useRef<HTMLDivElement | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [scale, setScale] = useState(0.86);
  const [renderedPageCount, setRenderedPageCount] = useState(scope === 'homework' ? 1 : 2);
  const [layoutIssues, setLayoutIssues] = useState<BookletLayoutIssue[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setFontsReady(false);
    ensureTajweedBookletFontsReady()
      .then(() => {
        if (!cancelled) {
          setFontsReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFontsReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const el = bodyRef.current;
    if (!el) return;

    const updateScale = () => {
      const availW = Math.max(240, el.clientWidth - 36);
      const nextScale = Math.min(0.95, Math.max(0.32, availW / BOOKLET_PAGE_WIDTH));
      setScale(nextScale);
    };

    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [isOpen, fontsReady]);

  useEffect(() => {
    if (!isOpen || !fontsReady) {
      setLayoutIssues([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      requestAnimationFrame(() => {
        if (cancelled) return;
        const host = previewPagesHostRef.current;
        if (!host) return;
        const pages = Array.from(host.querySelectorAll<HTMLElement>('[data-booklet-page]'));
        if (pages.length === 0) return;
        const result = validateTajweedBookletPages(pages);
        if (!cancelled) {
          setLayoutIssues(result.issues);
        }
      });
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, fontsReady, topicId, scope, theme, includeAnswers, scale, renderedPageCount]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isHomeworkOnly = scope === 'homework';
  const pageCount = Math.max(1, renderedPageCount);
  const effectiveFormat: ExportFileFormat = pageCount === 1 ? format : 'pdf';
  const hasLayoutIssues = layoutIssues.length > 0;
  const totalHeight =
    BOOKLET_PAGE_HEIGHT * pageCount + BOOKLET_PAGE_GAP * Math.max(0, pageCount - 1);

  const scaledW = Math.round(BOOKLET_PAGE_WIDTH * scale);
  const scaledH = Math.round(totalHeight * scale);

  return createPortal(
    <div
      className="tajweed-bk-preview-backdrop"
      data-annotation-ui="true"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tajweed-bk-preview-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isExporting) {
          onClose();
        }
      }}
    >
      <div className="tajweed-bk-preview-dialog">
        <div className="tajweed-bk-preview-header">
          <div className="tajweed-bk-preview-title-wrap">
            <h2 id="tajweed-bk-preview-heading" className="tajweed-bk-preview-title">
              معاينة {isHomeworkOnly ? 'ورقة الواجب' : 'مذكرة الدرس'} · {topicTitle}
            </h2>
            <span className="tajweed-bk-preview-meta">
              {pageCount === 1
                ? 'صفحة A4 واحدة'
                : pageCount === 2 && isHomeworkOnly
                  ? 'صفحتان A4 (مقسّمة تلقائياً لمنع القصّ)'
                  : pageCount === 2
                    ? 'صفحتان A4 (الشرح + التدريبات)'
                    : '٣ صفحات A4 (الشرح + الواجب مقسّماً)'}
              {' · '}
              {includeAnswers ? 'نسخة المعلم (محلولة)' : 'نسخة الطالب'}
              {' · '}
              {theme === 'royal' ? 'أزرق المنصة' : 'فاتح للطباعة'}
            </span>
          </div>
          <button
            type="button"
            className="tajweed-bk-preview-close"
            onClick={onClose}
            disabled={isExporting}
            aria-label="إغلاق المعاينة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="tajweed-bk-preview-toolbar">
          <div className="tajweed-bk-preview-controls">
            <div className="tajweed-bk-preview-seg" role="group" aria-label="نطاق المذكرة">
              <button
                type="button"
                className={`tajweed-bk-preview-seg-btn ${isHomeworkOnly ? 'is-active' : ''}`}
                onClick={() => onScopeChange('homework')}
              >
                الواجب فقط
              </button>
              <button
                type="button"
                className={`tajweed-bk-preview-seg-btn ${!isHomeworkOnly ? 'is-active' : ''}`}
                onClick={() => onScopeChange('full')}
              >
                المذكرة كاملة
              </button>
            </div>

            <div className="tajweed-bk-preview-seg" role="group" aria-label="المظهر">
              <button
                type="button"
                className={`tajweed-bk-preview-seg-btn ${theme === 'light' ? 'is-active' : ''}`}
                onClick={() => onThemeChange('light')}
              >
                فاتح للطباعة
              </button>
              <button
                type="button"
                className={`tajweed-bk-preview-seg-btn ${theme === 'royal' ? 'is-active' : ''}`}
                onClick={() => onThemeChange('royal')}
              >
                أزرق المنصة
              </button>
            </div>

            <div className="tajweed-bk-preview-seg" role="group" aria-label="الإجابات">
              <button
                type="button"
                className={`tajweed-bk-preview-seg-btn ${!includeAnswers ? 'is-active' : ''}`}
                onClick={() => onIncludeAnswersChange(false)}
              >
                نسخة الطالب
              </button>
              <button
                type="button"
                className={`tajweed-bk-preview-seg-btn ${includeAnswers ? 'is-active' : ''}`}
                onClick={() => onIncludeAnswersChange(true)}
              >
                بالحل النموذجي
              </button>
            </div>

            <div className="tajweed-bk-preview-seg" role="group" aria-label="صيغة الملف">
              <button
                type="button"
                className={`tajweed-bk-preview-seg-btn ${effectiveFormat === 'pdf' ? 'is-active' : ''}`}
                onClick={() => onFormatChange('pdf')}
              >
                PDF
              </button>
              <button
                type="button"
                disabled={pageCount > 1}
                title={pageCount === 1 ? 'تنزيل صورة PNG' : 'الملفات متعددة الصفحات تُحفظ كـ PDF'}
                className={`tajweed-bk-preview-seg-btn ${effectiveFormat === 'png' ? 'is-active' : ''}`}
                onClick={() => onFormatChange('png')}
              >
                PNG
              </button>
            </div>
          </div>

          <button
            type="button"
            className="tajweed-bk-preview-download-btn"
            disabled={isExporting || !fontsReady || hasLayoutIssues}
            onClick={() => void onDownload()}
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>جارٍ التصدير...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {effectiveFormat === 'png' ? 'تنزيل صورة PNG' : 'تنزيل ملف PDF'}
                </span>
              </>
            )}
          </button>
        </div>

        <div ref={bodyRef} className="tajweed-bk-preview-body">
          {hasLayoutIssues && (
            <div className="tajweed-bk-preview-overflow-alert" role="alert">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{layoutIssues[0]?.message}</span>
            </div>
          )}

          {!fontsReady ? (
            <div className="tajweed-bk-preview-loading">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>جارٍ تجهيز الخطوط والمعاينة...</span>
            </div>
          ) : (
            <div
              className="tajweed-bk-preview-scaler-outer"
              style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
            >
              <div
                ref={previewPagesHostRef}
                className="tajweed-bk-preview-scaler-inner"
                style={{ transform: `scale(${scale})` }}
              >
                {topicId === 'noon_meem' ? (
                  <NoonMeemBookletPages
                    previewScale={scale}
                    onPageCountChange={setRenderedPageCount}
                    options={{
                      theme,
                      includeAnswers,
                      scope,
                      format: effectiveFormat,
                    }}
                  />
                ) : (
                  <LathawiyaBookletPages
                    previewScale={scale}
                    onPageCountChange={setRenderedPageCount}
                    options={{
                      theme,
                      includeAnswers,
                      scope,
                      format: effectiveFormat,
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
