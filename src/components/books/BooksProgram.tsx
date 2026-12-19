import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Columns2,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  GalleryVertical,
  Image as ImageIcon,
  Languages,
  ListTree,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  MoveHorizontal,
  MoveVertical,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAnnotation } from '../annotation';
import { addWhiteboardAttachment } from '../reports/reportStore';
import { toArabicDigits } from '../../utils/mushafData';
import {
  formatPdfFileSize,
  getPdfCategoryLabel,
  inferPdfBookCategory,
  inferPdfBookDirection,
  PDF_CATEGORY_OPTIONS,
  type PdfBookCategory,
  type PdfBookCategoryFilter,
  type PdfBookDirection,
  type PdfBookMeta,
  type PdfOutlineItem,
  type PdfPaperTheme,
  type PdfRotation,
  type PdfSearchMatch,
  type PdfViewMode,
} from './booksTypes';
import {
  createPdfBookId,
  deletePdfBook,
  getPdfBookMeta,
  listPdfBooks,
  loadPdfBookBuffer,
  saveNewPdfBook,
  updatePdfBookMeta,
  validatePdfFile,
} from './booksStorage';
import {
  captureAnnotatedPdfPageDataUrl,
  destroyPdfDocument,
  exportAnnotatedPdfPagePng,
  exportAnnotatedPdfPages,
  extractPdfOutline,
  inspectPdfBuffer,
  isPasswordRequiredError,
  isRenderingCancelledError,
  loadPdfDocument,
  renderThumbnailFromPage,
  searchPdfDocument,
} from './pdfEngine';
import { PdfPageCanvas } from './PdfPageCanvas';

export interface BookNavigationTarget {
  bookId: string;
  pageNum?: number;
  seq: number;
}

export interface BooksProgramProps {
  isActive?: boolean;
  initialTarget?: BookNavigationTarget | null;
  onOpenReports?: () => void;
  onPlayChime?: (success?: boolean) => void;
}

interface PdfThumbnailTileProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  isActive: boolean;
  isBookmarked: boolean;
  onSelect: (pageNumber: number) => void;
}

const PdfThumbnailTile: React.FC<PdfThumbnailTileProps> = React.memo(
  ({ doc, pageNumber, isActive, isBookmarked, onSelect }) => {
    const tileRef = useRef<HTMLButtonElement>(null);
    const [thumbUrl, setThumbUrl] = useState<string | null>(null);
    const [visible, setVisible] = useState(false);

    useEffect(() => {
      const node = tileRef.current;
      if (!node) return;
      if (typeof IntersectionObserver === 'undefined') {
        setVisible(true);
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setVisible(true);
            observer.disconnect();
          }
        },
        { rootMargin: '180px' }
      );
      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    useEffect(() => {
      if (!visible || thumbUrl) return;
      let cancelled = false;

      void doc
        .getPage(pageNumber)
        .then(async (page) => {
          if (cancelled) {
            page.cleanup();
            return;
          }
          const url = await renderThumbnailFromPage(page, 160);
          page.cleanup();
          if (!cancelled && url) {
            setThumbUrl(url);
          }
        })
        .catch((err) => {
          if (!isRenderingCancelledError(err)) {
            // Ignore non-fatal thumbnail error
          }
        });

      return () => {
        cancelled = true;
      };
    }, [doc, pageNumber, thumbUrl, visible]);

    return (
      <button
        ref={tileRef}
        type="button"
        className={`pdf-thumb-tile ${isActive ? 'is-active' : ''}`}
        onClick={() => onSelect(pageNumber)}
        aria-current={isActive ? 'page' : undefined}
      >
        <div className="pdf-thumb-frame">
          {thumbUrl ? (
            <img src={thumbUrl} alt={`صفحة ${pageNumber}`} loading="lazy" />
          ) : (
            <div className="pdf-thumb-placeholder">
              <FileText className="w-5 h-5 opacity-45" aria-hidden="true" />
            </div>
          )}
          {isBookmarked && (
            <span className="pdf-thumb-bookmark-dot" aria-label="صفحة معلمة">
              <Bookmark className="w-3 h-3" fill="currentColor" aria-hidden="true" />
            </span>
          )}
        </div>
        <span className="pdf-thumb-num">{toArabicDigits(pageNumber)}</span>
      </button>
    );
  }
);

PdfThumbnailTile.displayName = 'PdfThumbnailTile';

interface PdfContinuousPageSlotProps {
  doc: PDFDocumentProxy;
  bookId: string;
  pageNumber: number;
  targetWidth: number;
  defaultAspectRatio: number;
  scrollRoot: HTMLElement | null;
  forceMount: boolean;
  extraRotation: PdfRotation;
  paperTheme: PdfPaperTheme;
  isBookmarked: boolean;
  highlightQuery: string;
  isActive?: boolean;
  onToggleBookmark: (pageNumber: number) => void;
  onPageFocused: (pageNumber: number) => void;
  onPageRatioResolved: (pageNumber: number, aspectRatio: number) => void;
}

const PdfContinuousPageSlot: React.FC<PdfContinuousPageSlotProps> = React.memo(
  ({
    doc,
    bookId,
    pageNumber,
    targetWidth,
    defaultAspectRatio,
    scrollRoot,
    forceMount,
    extraRotation,
    paperTheme,
    isBookmarked,
    highlightQuery,
    isActive = true,
    onToggleBookmark,
    onPageFocused,
    onPageRatioResolved,
  }) => {
    const slotRef = useRef<HTMLDivElement>(null);
    const [isNearViewport, setIsNearViewport] = useState(forceMount);
    const [slotAspectRatio, setSlotAspectRatio] = useState<number | null>(null);

    useEffect(() => {
      const node = slotRef.current;
      if (!node || typeof IntersectionObserver === 'undefined') {
        setIsNearViewport(true);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          const intersecting = entries.some((e) => e.isIntersecting);
          setIsNearViewport(intersecting);
        },
        {
          root: scrollRoot,
          rootMargin: '800px 0px',
        }
      );

      observer.observe(node);
      return () => observer.disconnect();
    }, [scrollRoot]);

    const effectiveRatio = slotAspectRatio ?? defaultAspectRatio;
    const estimatedHeight = Math.max(
      200,
      Math.round(targetWidth / Math.max(0.25, effectiveRatio))
    );
    const shouldRenderCanvas = forceMount || isNearViewport;

    return (
      <div
        ref={slotRef}
        data-page-number={pageNumber}
        className="pdf-continuous-slot"
        style={{
          width: `${targetWidth}px`,
          minHeight: `${estimatedHeight}px`,
        }}
      >
        {shouldRenderCanvas ? (
          <PdfPageCanvas
            doc={doc}
            bookId={bookId}
            pageNumber={pageNumber}
            targetWidth={targetWidth}
            extraRotation={extraRotation}
            paperTheme={paperTheme}
            isBookmarked={isBookmarked}
            highlightQuery={highlightQuery}
            isActive={isActive}
            onToggleBookmark={onToggleBookmark}
            onPageFocused={onPageFocused}
            onPageRatioResolved={(ratio) => {
              setSlotAspectRatio((prev) =>
                prev !== null && Math.abs(prev - ratio) <= 0.01 ? prev : ratio
              );
              onPageRatioResolved(pageNumber, ratio);
            }}
          />
        ) : (
          <div
            className={`pdf-slot-placeholder is-theme-${paperTheme}`}
            style={{
              width: `${targetWidth}px`,
              height: `${estimatedHeight}px`,
            }}
            aria-label={`صفحة ${toArabicDigits(pageNumber)}`}
          >
            <span>صفحة {toArabicDigits(pageNumber)}</span>
          </div>
        )}
      </div>
    );
  }
);

PdfContinuousPageSlot.displayName = 'PdfContinuousPageSlot';

const OutlineBranch: React.FC<{
  items: PdfOutlineItem[];
  depth?: number;
  currentPage: number;
  onJump: (pageNumber: number) => void;
}> = ({ items, depth = 0, currentPage, onJump }) => {
  return (
    <ul className={`pdf-outline-list ${depth > 0 ? 'is-nested' : ''}`}>
      {items.map((item) => {
        const isCurrent = item.pageNumber === currentPage;
        return (
          <li key={item.id} className="pdf-outline-item">
            <button
              type="button"
              className={`pdf-outline-btn ${isCurrent ? 'is-current' : ''}`}
              disabled={!item.pageNumber}
              onClick={() => {
                if (item.pageNumber) onJump(item.pageNumber);
              }}
            >
              <span className="pdf-outline-title">{item.title}</span>
              {item.pageNumber !== null && (
                <span className="pdf-outline-page">{toArabicDigits(item.pageNumber)}</span>
              )}
            </button>
            {item.items.length > 0 && (
              <OutlineBranch
                items={item.items}
                depth={depth + 1}
                currentPage={currentPage}
                onJump={onJump}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
};

export const BooksProgram: React.FC<BooksProgramProps> = ({
  isActive = true,
  initialTarget = null,
  onOpenReports,
  onPlayChime,
}) => {
  const { setFallbackSurfaceId, getStrokes, emitShortcutFeedback } = useAnnotation();

  const [books, setBooks] = useState<PdfBookMeta[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<PdfBookCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploadingStatus, setUploadingStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [editingBook, setEditingBook] = useState<PdfBookMeta | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<PdfBookCategory>('general');
  const [editDirection, setEditDirection] = useState<PdfBookDirection>('rtl');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Active reader state
  const [activeBook, setActiveBook] = useState<PdfBookMeta | null>(null);
  const [activeBuffer, setActiveBuffer] = useState<ArrayBuffer | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [outline, setOutline] = useState<PdfOutlineItem[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInputValue, setPageInputValue] = useState('1');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'pages' | 'search' | 'outline' | 'bookmarks'>(
    'pages'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [isAttachingReport, setIsAttachingReport] = useState(false);
  const [reportAttachBanner, setReportAttachBanner] = useState<string | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 960,
    height: 700,
  });
  const [pageAspectRatio, setPageAspectRatio] = useState(0.707);
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);

  // In-book full-text search state
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [docSearchResults, setDocSearchResults] = useState<PdfSearchMatch[]>([]);
  const [docSearchScannedPages, setDocSearchScannedPages] = useState(0);
  const [isDocSearching, setIsDocSearching] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const reportBannerTimerRef = useRef<number | null>(null);
  const handledTargetSeqRef = useRef<number>(0);
  const programmaticScrollUntilRef = useRef<number>(0);
  const scrollPersistTimerRef = useRef<number | null>(null);
  const initialContinuousScrollPendingRef = useRef<number | null>(null);

  const setStageNode = useCallback((node: HTMLDivElement | null) => {
    stageRef.current = node;
    setStageEl(node);
  }, []);

  useEffect(() => {
    if (!isActive) return;
    setFallbackSurfaceId(activeBook ? `pdf:${activeBook.id}:page:${currentPage}` : 'view:books');
  }, [isActive, activeBook, currentPage, setFallbackSurfaceId]);

  useEffect(() => {
    if (!isActive) {
      setExportMenuOpen(false);
      setIsFullscreen(false);
    }
  }, [isActive]);

  const refreshLibrary = useCallback(async () => {
    try {
      setLibraryError(null);
      const list = await listPdfBooks();
      setBooks(list);
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'تعذر تحميل المكتبة.');
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  // Measure reader stage width & height dynamically for fit-width / fit-page rendering
  useEffect(() => {
    if (!isActive) return;
    const el = stageRef.current;
    if (!el || !activeBook) return;

    const updateSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setStageSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isActive, activeBook, drawerOpen, isFullscreen]);

  // Clean up PDF document when unmounting or switching books
  const destroyActiveDoc = useCallback(async () => {
    const existing = pdfDocRef.current;
    pdfDocRef.current = null;
    setPdfDoc(null);
    if (existing) {
      await destroyPdfDocument(existing);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (reportBannerTimerRef.current) {
        window.clearTimeout(reportBannerTimerRef.current);
      }
      if (scrollPersistTimerRef.current) {
        window.clearTimeout(scrollPersistTimerRef.current);
      }
      void destroyActiveDoc();
    };
  }, [destroyActiveDoc]);

  const openBookDocument = useCallback(
    async (
      book: PdfBookMeta,
      buffer: ArrayBuffer,
      password?: string,
      overridePage?: number
    ) => {
      setDocLoading(true);
      setDocError(null);
      setNeedsPassword(false);
      await destroyActiveDoc();

      try {
        const doc = await loadPdfDocument(buffer, password);
        pdfDocRef.current = doc;
        setPdfDoc(doc);

        const actualPages = Math.max(1, doc.numPages);
        const targetStartPage = Math.min(
          actualPages,
          Math.max(1, overridePage ?? book.lastPage ?? 1)
        );
        setCurrentPage(targetStartPage);
        setPageInputValue(String(targetStartPage));
        if ((book.viewMode ?? 'continuous') === 'continuous' && targetStartPage > 1) {
          initialContinuousScrollPendingRef.current = targetStartPage;
        } else {
          initialContinuousScrollPendingRef.current = null;
        }

        const updatedMeta = await updatePdfBookMeta(book.id, {
          pageCount: actualPages,
          lastPage: targetStartPage,
          lastOpenedAt: Date.now(),
        });
        if (updatedMeta) {
          setActiveBook(updatedMeta);
          setBooks((prev) => prev.map((b) => (b.id === updatedMeta.id ? updatedMeta : b)));
        }

        const extracted = await extractPdfOutline(doc);
        setOutline(extracted);
      } catch (err) {
        if (isPasswordRequiredError(err)) {
          setNeedsPassword(true);
          if (password) {
            setDocError('كلمة المرور غير صحيحة، حاول مرة أخرى.');
          }
        } else {
          setDocError('تعذر فتح ملف PDF. تأكد من سلامة الملف.');
        }
      } finally {
        setDocLoading(false);
      }
    },
    [destroyActiveDoc]
  );

  const handleOpenBook = useCallback(
    async (book: PdfBookMeta, overridePage?: number) => {
      setActiveBook(book);
      setOutline([]);
      setPasswordInput('');
      setDrawerOpen(false);
      setExportMenuOpen(false);
      setDocSearchQuery('');
      setDocSearchResults([]);
      setDocSearchScannedPages(0);
      setDocLoading(true);
      setDocError(null);

      const buffer = await loadPdfBookBuffer(book.id);
      if (!buffer) {
        setDocLoading(false);
        setDocError('تعذر العثور على بيانات الكتاب المحفوظة محلياً.');
        return;
      }
      setActiveBuffer(buffer);
      await openBookDocument(book, buffer, undefined, overridePage);
    },
    [openBookDocument]
  );

  // Handle deep-link requests from StudentsProfile ("فتح الكتاب عند ص ...")
  useEffect(() => {
    if (!initialTarget || initialTarget.seq === handledTargetSeqRef.current) return;
    handledTargetSeqRef.current = initialTarget.seq;
    void (async () => {
      const targetMeta = await getPdfBookMeta(initialTarget.bookId);
      if (targetMeta) {
        await handleOpenBook(targetMeta, initialTarget.pageNum);
      } else {
        setLibraryError('تعذر العثور على الكتاب المرتبط بملف الطالب.');
      }
    })();
  }, [handleOpenBook, initialTarget]);

  const handleCloseBook = useCallback(async () => {
    setIsFullscreen(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    }
    setExportMenuOpen(false);
    setActiveBook(null);
    setActiveBuffer(null);
    setOutline([]);
    setDocSearchQuery('');
    setDocSearchResults([]);
    setNeedsPassword(false);
    setDocError(null);
    await destroyActiveDoc();
    await refreshLibrary();
  }, [destroyActiveDoc, refreshLibrary]);

  const handleFilesUpload = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setUploadError(null);
      let importedCount = 0;
      let latestBook: PdfBookMeta | null = null;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadingStatus(`جارٍ فحص وتجهيز "${file.name}" (${i + 1}/${files.length})...`);

        const check = await validatePdfFile(file);
        if (!check.valid || !check.buffer) {
          setUploadError(check.reason ?? 'ملف PDF غير صالح.');
          continue;
        }

        try {
          const info = await inspectPdfBuffer(check.buffer);
          const cleanName = file.name.replace(/\.pdf$/i, '').trim();
          const title = info.detectedTitle || cleanName || 'كتاب PDF';
          const now = Date.now() + i;
          const newBook: PdfBookMeta = {
            id: createPdfBookId(),
            title,
            category: inferPdfBookCategory(cleanName + ' ' + title),
            pageCount: info.pageCount,
            lastPage: 1,
            direction: inferPdfBookDirection(title),
            viewMode: 'continuous',
            paperTheme: 'white',
            fitMode: 'width',
            rotation: 0,
            zoom: 1,
            bookmarks: [],
            bookmarkNotes: {},
            coverDataUrl: info.coverDataUrl,
            fileName: file.name,
            fileSize: file.size,
            addedAt: now,
            lastOpenedAt: now,
          };

          await saveNewPdfBook(newBook, check.buffer);
          importedCount += 1;
          latestBook = newBook;
        } catch (err) {
          if (isPasswordRequiredError(err)) {
            const cleanName = file.name.replace(/\.pdf$/i, '').trim() || 'كتاب محمي';
            const now = Date.now() + i;
            const lockedBook: PdfBookMeta = {
              id: createPdfBookId(),
              title: cleanName,
              category: inferPdfBookCategory(cleanName),
              pageCount: 1,
              lastPage: 1,
              direction: inferPdfBookDirection(cleanName),
              viewMode: 'continuous',
              paperTheme: 'white',
              fitMode: 'width',
              rotation: 0,
              zoom: 1,
              bookmarks: [],
              bookmarkNotes: {},
              coverDataUrl: null,
              fileName: file.name,
              fileSize: file.size,
              addedAt: now,
              lastOpenedAt: now,
            };
            await saveNewPdfBook(lockedBook, check.buffer);
            importedCount += 1;
            latestBook = lockedBook;
          } else {
            setUploadError(`تعذر استيراد "${file.name}".`);
          }
        }
      }

      setUploadingStatus(null);
      await refreshLibrary();
      if (files.length === 1 && importedCount === 1 && latestBook) {
        await handleOpenBook(latestBook);
      }
    },
    [handleOpenBook, refreshLibrary]
  );

  // Save changes to active book metadata cleanly
  const patchActiveBook = useCallback(
    async (patch: Partial<PdfBookMeta>) => {
      const targetId = activeBook?.id;
      if (!targetId) return;
      setActiveBook((prev) => (prev && prev.id === targetId ? { ...prev, ...patch } : prev));
      setBooks((prev) =>
        prev.map((b) => (b.id === targetId ? { ...b, ...patch } : b))
      );
      await updatePdfBookMeta(targetId, patch).catch(() => undefined);
    },
    [activeBook?.id]
  );

  const scrollToPageInContinuous = useCallback(
    (targetPage: number, behavior: ScrollBehavior = 'smooth') => {
      const stage = stageRef.current;
      if (!stage) return;
      const slot = stage.querySelector<HTMLElement>(
        `.pdf-continuous-slot[data-page-number="${targetPage}"]`
      );
      if (!slot) return;
      programmaticScrollUntilRef.current = Date.now() + (behavior === 'smooth' ? 520 : 220);
      const topOffset = Math.max(0, slot.offsetTop - 16);
      stage.scrollTo({ top: topOffset, behavior });
    },
    []
  );

  // Scroll to restored page once continuous slots mount on initial open
  useEffect(() => {
    if (!pdfDoc || !activeBook || activeBook.viewMode !== 'continuous') return;
    const pendingPage = initialContinuousScrollPendingRef.current;
    if (!pendingPage || pendingPage <= 1) return;
    initialContinuousScrollPendingRef.current = null;
    const rafId = requestAnimationFrame(() => {
      scrollToPageInContinuous(pendingPage, 'auto');
    });
    return () => cancelAnimationFrame(rafId);
  }, [activeBook, pdfDoc, scrollToPageInContinuous]);

  // Passive scroll-spy updates current page indicator smoothly in continuous vertical mode
  useEffect(() => {
    const stage = stageEl;
    if (!stage || !pdfDoc || !activeBook || activeBook.viewMode !== 'continuous') return;

    let rafId = 0;
    const syncVisiblePage = () => {
      rafId = 0;
      if (Date.now() < programmaticScrollUntilRef.current) return;
      const slots = stage.querySelectorAll<HTMLElement>('.pdf-continuous-slot');
      if (slots.length === 0) return;

      const probeY = stage.scrollTop + stage.clientHeight * 0.28;
      let matchedPage = 1;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const top = slot.offsetTop;
        const bottom = top + slot.offsetHeight;
        if (bottom >= probeY) {
          const parsed = Number.parseInt(slot.dataset.pageNumber || '1', 10);
          if (Number.isFinite(parsed)) matchedPage = parsed;
          break;
        }
        if (i === slots.length - 1) {
          const parsed = Number.parseInt(slot.dataset.pageNumber || '1', 10);
          if (Number.isFinite(parsed)) matchedPage = parsed;
        }
      }

      setCurrentPage((prev) => {
        if (prev === matchedPage) return prev;
        setPageInputValue(String(matchedPage));
        if (scrollPersistTimerRef.current) {
          window.clearTimeout(scrollPersistTimerRef.current);
        }
        scrollPersistTimerRef.current = window.setTimeout(() => {
          void patchActiveBook({ lastPage: matchedPage, lastOpenedAt: Date.now() });
        }, 420);
        return matchedPage;
      });
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(syncVisiblePage);
    };

    stage.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      stage.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [activeBook, patchActiveBook, pdfDoc, stageEl]);

  const goToPage = useCallback(
    (target: number) => {
      if (!activeBook) return;
      const maxPages = Math.max(1, pdfDoc?.numPages ?? activeBook.pageCount);
      const clamped = Math.min(maxPages, Math.max(1, Math.round(target)));
      setCurrentPage(clamped);
      setPageInputValue(String(clamped));
      if (activeBook.viewMode === 'continuous') {
        scrollToPageInContinuous(clamped, 'smooth');
      }
      void patchActiveBook({ lastPage: clamped, lastOpenedAt: Date.now() });
    },
    [activeBook, patchActiveBook, pdfDoc?.numPages, scrollToPageInContinuous]
  );

  const handleChangeViewMode = useCallback(
    (nextMode: PdfViewMode) => {
      if (!activeBook || activeBook.viewMode === nextMode) return;
      if (nextMode === 'continuous') {
        initialContinuousScrollPendingRef.current = currentPage;
      }
      void patchActiveBook({ viewMode: nextMode });
    },
    [activeBook, currentPage, patchActiveBook]
  );

  const visiblePages = useMemo(() => {
    if (!activeBook) return [];
    const maxPages = Math.max(1, pdfDoc?.numPages ?? activeBook.pageCount);
    if (activeBook.viewMode === 'continuous') {
      return [currentPage];
    }
    if (activeBook.viewMode === 'single' || maxPages === 1) {
      return [currentPage];
    }
    const pairStart = currentPage % 2 === 1 ? currentPage : currentPage - 1;
    const second = pairStart + 1;
    return second <= maxPages ? [pairStart, second] : [pairStart];
  }, [activeBook, currentPage, pdfDoc?.numPages]);

  const stepPage = useCallback(
    (deltaSign: 1 | -1) => {
      if (!activeBook) return;
      const step = activeBook.viewMode === 'spread' ? 2 : 1;
      goToPage(currentPage + deltaSign * step);
    },
    [activeBook, currentPage, goToPage]
  );

  // Run cancellable full-text search across the opened PDF
  useEffect(() => {
    if (!pdfDoc || !activeBook || drawerTab !== 'search') return;
    const trimmed = docSearchQuery.trim();
    if (trimmed.length < 2) {
      setDocSearchResults([]);
      setDocSearchScannedPages(0);
      setIsDocSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsDocSearching(true);
    setDocSearchScannedPages(0);

    const timer = window.setTimeout(() => {
      void searchPdfDocument({
        doc: pdfDoc,
        query: trimmed,
        signal: controller.signal,
        onProgress: (matches, scannedPages) => {
          if (!controller.signal.aborted) {
            setDocSearchResults(matches);
            setDocSearchScannedPages(scannedPages);
          }
        },
      }).finally(() => {
        if (!controller.signal.aborted) {
          setIsDocSearching(false);
        }
      });
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeBook, docSearchQuery, drawerTab, pdfDoc]);

  // Prefetch adjacent page gently for snappy turns
  useEffect(() => {
    if (!pdfDoc || !activeBook) return;
    const nextP = currentPage + (activeBook.viewMode === 'spread' ? 2 : 1);
    if (nextP <= pdfDoc.numPages) {
      void pdfDoc.getPage(nextP).catch(() => undefined);
    }
  }, [activeBook, currentPage, pdfDoc]);

  // Keyboard navigation + Ctrl/Cmd+F search + fullscreen Escape + outside-click closing export menu
  useEffect(() => {
    if (!isActive) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && activeBook && pdfDoc) {
        e.preventDefault();
        setDrawerOpen(true);
        setDrawerTab('search');
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
        return;
      }

      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setEditingBook(null);
        setConfirmDeleteId(null);
        if (isFullscreen) {
          setIsFullscreen(false);
          if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => undefined);
          }
        }
        return;
      }
      if (!activeBook || !pdfDoc) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPage(activeBook.direction === 'rtl' ? 1 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepPage(activeBook.direction === 'rtl' ? -1 : 1);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isActive, activeBook, isFullscreen, pdfDoc, stepPage]);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => undefined);
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => undefined);
      }
      return next;
    });
  }, []);

  const toggleBookmark = useCallback(
    (pageNum: number) => {
      if (!activeBook) return;
      const set = new Set(activeBook.bookmarks);
      const nextNotes = { ...(activeBook.bookmarkNotes ?? {}) };
      if (set.has(pageNum)) {
        set.delete(pageNum);
        delete nextNotes[pageNum];
      } else {
        set.add(pageNum);
      }
      const nextBookmarks = Array.from(set).sort((a, b) => a - b);
      void patchActiveBook({ bookmarks: nextBookmarks, bookmarkNotes: nextNotes });
    },
    [activeBook, patchActiveBook]
  );

  const handleBookmarkNoteChange = useCallback(
    (pageNum: number, note: string) => {
      if (!activeBook) return;
      const nextNotes = { ...(activeBook.bookmarkNotes ?? {}), [pageNum]: note };
      void patchActiveBook({ bookmarkNotes: nextNotes });
    },
    [activeBook, patchActiveBook]
  );

  const handleAttachToReport = useCallback(async () => {
    if (!pdfDoc || !activeBook || isAttachingReport) return;
    setIsAttachingReport(true);
    try {
      const rotation: PdfRotation = activeBook.rotation ?? 0;
      const strokes = getStrokes(`pdf:${activeBook.id}:page:${currentPage}`);
      const snap = await captureAnnotatedPdfPageDataUrl({
        doc: pdfDoc,
        pageNumber: currentPage,
        extraRotation: rotation,
        strokes,
      });
      const note = activeBook.bookmarkNotes?.[currentPage]?.trim() || '';
      const { count } = addWhiteboardAttachment({
        title: `${activeBook.title} — ص ${toArabicDigits(currentPage)}`,
        imageDataUrl: snap.imageDataUrl,
        imageAspectRatio: snap.aspectRatio,
        note,
      });
      onPlayChime?.(true);
      emitShortcutFeedback('تم إرفاق الصفحة بالتقرير', 'تقرير');
      setReportAttachBanner(
        `تم إرفاق ص ${toArabicDigits(currentPage)} بالتقرير (${toArabicDigits(count)} مرفقات)`
      );
      if (reportBannerTimerRef.current) {
        window.clearTimeout(reportBannerTimerRef.current);
      }
      reportBannerTimerRef.current = window.setTimeout(() => {
        setReportAttachBanner(null);
      }, 4500);
    } catch {
      emitShortcutFeedback('تعذر إرفاق الصفحة', 'تنبيه');
    } finally {
      setIsAttachingReport(false);
    }
  }, [
    activeBook,
    currentPage,
    emitShortcutFeedback,
    getStrokes,
    isAttachingReport,
    onPlayChime,
    pdfDoc,
  ]);

  const handleExportPages = useCallback(
    async (pagesToExport: number[], includeAnnotations: boolean) => {
      if (!pdfDoc || !activeBook || pagesToExport.length === 0) return;
      setExportMenuOpen(false);
      setExportProgress({ current: 1, total: pagesToExport.length });
      try {
        await exportAnnotatedPdfPages({
          doc: pdfDoc,
          bookTitle: activeBook.title,
          pageNumbers: pagesToExport,
          extraRotation: activeBook.rotation ?? 0,
          includeAnnotations,
          getStrokesForPage: (pageNumber) => getStrokes(`pdf:${activeBook.id}:page:${pageNumber}`),
          onProgress: (current, total) => setExportProgress({ current, total }),
        });
      } finally {
        setExportProgress(null);
      }
    },
    [activeBook, getStrokes, pdfDoc]
  );

  const handleExportCurrentPng = useCallback(async () => {
    if (!pdfDoc || !activeBook) return;
    setExportMenuOpen(false);
    setExportProgress({ current: 1, total: 1 });
    try {
      await exportAnnotatedPdfPagePng({
        doc: pdfDoc,
        bookTitle: activeBook.title,
        pageNumber: currentPage,
        extraRotation: activeBook.rotation ?? 0,
        strokes: getStrokes(`pdf:${activeBook.id}:page:${currentPage}`),
      });
    } finally {
      setExportProgress(null);
    }
  }, [activeBook, currentPage, getStrokes, pdfDoc]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.fileName.toLowerCase().includes(q) ||
        getPdfCategoryLabel(b.category).toLowerCase().includes(q)
      );
    });
  }, [books, categoryFilter, searchQuery]);

  // Compute responsive target CSS width per rendered page sheet (respects fitMode: width | page)
  const pageRenderWidth = useMemo(() => {
    if (!activeBook) return 760;
    const horizontalPadding = activeBook.viewMode === 'spread' ? 56 : 44;
    const availW = Math.max(280, stageSize.width - horizontalPadding);
    const baseSingleW = Math.min(840, availW);
    const baseSpreadEachW = Math.min(560, Math.floor((availW - 16) / 2));
    const widthCap =
      activeBook.viewMode === 'spread' && visiblePages.length === 2
        ? Math.max(260, baseSpreadEachW)
        : Math.max(280, baseSingleW);

    const fitMode = activeBook.fitMode ?? 'width';
    let base = widthCap;
    if (fitMode === 'page') {
      const availH = Math.max(320, stageSize.height - 40);
      const fitHeightWidth = Math.round(availH * pageAspectRatio);
      base = Math.max(240, Math.min(widthCap, fitHeightWidth));
    }

    return Math.round(base * activeBook.zoom);
  }, [activeBook, pageAspectRatio, stageSize.height, stageSize.width, visiblePages.length]);

  const handleSaveBookEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook) return;
    const cleanTitle = editTitle.trim() || editingBook.title;
    await updatePdfBookMeta(editingBook.id, {
      title: cleanTitle,
      category: editCategory,
      direction: editDirection,
    });
    setEditingBook(null);
    await refreshLibrary();
  };

  const handleConfirmDelete = async (id: string) => {
    await deletePdfBook(id);
    setConfirmDeleteId(null);
    await refreshLibrary();
  };

  // =========================================================================
  // RENDER READER STUDIO (WHEN A BOOK IS OPEN)
  // =========================================================================
  if (activeBook) {
    const totalPages = Math.max(1, pdfDoc?.numPages ?? activeBook.pageCount);
    const isCurrentBookmarked = activeBook.bookmarks.includes(currentPage);
    const fitMode = activeBook.fitMode ?? 'width';
    const rotation: PdfRotation = activeBook.rotation ?? 0;

    const handleCyclePaperTheme = () => {
      const order: PdfPaperTheme[] = ['white', 'sepia', 'night'];
      const next = order[(order.indexOf(activeBook.paperTheme) + 1) % order.length];
      void patchActiveBook({ paperTheme: next });
    };

    const handleRotatePage = () => {
      const next = (((rotation + 90) % 360) as PdfRotation);
      void patchActiveBook({ rotation: next });
    };

    const paperThemeLabel =
      activeBook.paperTheme === 'white'
        ? 'أبيض'
        : activeBook.paperTheme === 'sepia'
        ? 'كريمي'
        : 'ليلي';

    return (
      <main
        className={`pdf-reader-shell ${isFullscreen ? 'is-fullscreen' : ''} is-theme-${activeBook.paperTheme}`}
        aria-label="قارئ الكتب التفاعلي"
      >
        <div className="pdf-toolbar" role="toolbar" aria-label="أدوات القراءة والشرح">
          <div className="pdf-toolbar-group">
            <button
              type="button"
              className="wb-action-btn"
              onClick={() => void handleCloseBook()}
              title="العودة إلى المكتبة"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              <span>المكتبة</span>
            </button>

            <button
              type="button"
              className={`wb-icon-btn ${drawerOpen ? 'is-active' : ''}`}
              onClick={() => setDrawerOpen((prev) => !prev)}
              title="لوحة الصفحات والبحث والفهرس"
              aria-pressed={drawerOpen}
              aria-label="لوحة الصفحات والبحث والفهرس"
            >
              {drawerOpen ? (
                <PanelRightClose className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelRightOpen className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className={`wb-icon-btn ${drawerOpen && drawerTab === 'search' ? 'is-active' : ''}`}
              onClick={() => {
                if (drawerOpen && drawerTab === 'search') {
                  setDrawerOpen(false);
                } else {
                  setDrawerOpen(true);
                  setDrawerTab('search');
                  window.setTimeout(() => searchInputRef.current?.focus(), 60);
                }
              }}
              title="البحث داخل الكتاب (Ctrl+F)"
              aria-label="البحث داخل الكتاب"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="pdf-book-title-bar" title={activeBook.title}>
              <span className="pdf-book-title-text">{activeBook.title}</span>
              <span className="pdf-book-meta-inline">
                {toArabicDigits(Math.round((currentPage / totalPages) * 100))}٪
              </span>
            </div>
          </div>

          <div className="pdf-toolbar-group pdf-nav-cluster">
            <div className="wb-page-nav" aria-label="التنقل بين الصفحات">
              <button
                type="button"
                className="wb-icon-btn"
                disabled={currentPage <= 1 || docLoading}
                onClick={() => stepPage(-1)}
                title="الصفحة السابقة"
                aria-label="الصفحة السابقة"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <form
                className="pdf-page-jump-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number.parseInt(pageInputValue, 10);
                  if (Number.isFinite(parsed)) {
                    goToPage(parsed);
                  } else {
                    setPageInputValue(String(currentPage));
                  }
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  className="pdf-page-jump-input"
                  value={pageInputValue}
                  onChange={(e) => setPageInputValue(e.target.value)}
                  onBlur={() => {
                    const parsed = Number.parseInt(pageInputValue, 10);
                    if (Number.isFinite(parsed) && parsed !== currentPage) {
                      goToPage(parsed);
                    } else {
                      setPageInputValue(String(currentPage));
                    }
                  }}
                  aria-label="رقم الصفحة الحالية"
                />
                <span className="pdf-page-total">/ {toArabicDigits(totalPages)}</span>
              </form>

              <button
                type="button"
                className="wb-icon-btn"
                disabled={currentPage >= totalPages || docLoading}
                onClick={() => stepPage(1)}
                title="الصفحة التالية"
                aria-label="الصفحة التالية"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="pdf-toolbar-group">
            <div className="pdf-zoom-control" aria-label="التكبير والتصغير">
              <button
                type="button"
                className="wb-icon-btn"
                disabled={activeBook.zoom <= 0.65}
                onClick={() =>
                  void patchActiveBook({
                    zoom: Math.max(0.65, Number((activeBook.zoom - 0.15).toFixed(2))),
                  })
                }
                title="تصغير"
                aria-label="تصغير"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="pdf-zoom-readout"
                onClick={() => void patchActiveBook({ zoom: 1 })}
                title="إعادة الحجم الافتراضي"
              >
                {toArabicDigits(Math.round(activeBook.zoom * 100))}٪
              </button>
              <button
                type="button"
                className="wb-icon-btn"
                disabled={activeBook.zoom >= 2.15}
                onClick={() =>
                  void patchActiveBook({
                    zoom: Math.min(2.15, Number((activeBook.zoom + 0.15).toFixed(2))),
                  })
                }
                title="تكبير"
                aria-label="تكبير"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className={`wb-action-btn ${fitMode === 'page' ? 'is-primary' : ''}`}
              onClick={() =>
                void patchActiveBook({
                  fitMode: fitMode === 'width' ? 'page' : 'width',
                  zoom: 1,
                })
              }
              title={
                fitMode === 'width'
                  ? 'احتواء الصفحة كاملة بدون تمرير'
                  : 'ملاءمة عرض الصفحة'
              }
            >
              {fitMode === 'page' ? (
                <MoveVertical className="w-4 h-4" aria-hidden="true" />
              ) : (
                <MoveHorizontal className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{fitMode === 'page' ? 'احتواء' : 'عرض'}</span>
            </button>

            <div className="pdf-view-mode-switch" role="group" aria-label="نمط عرض الصفحات">
              <button
                type="button"
                className={`pdf-view-mode-btn ${activeBook.viewMode === 'continuous' ? 'is-active' : ''}`}
                onClick={() => handleChangeViewMode('continuous')}
                title="تمرير رأسي متواصل لجميع الصفحات"
              >
                <GalleryVertical className="w-3.5 h-3.5" aria-hidden="true" />
                <span>متواصل</span>
              </button>
              <button
                type="button"
                className={`pdf-view-mode-btn ${activeBook.viewMode === 'single' ? 'is-active' : ''}`}
                onClick={() => handleChangeViewMode('single')}
                title="عرض صفحة واحدة"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>صفحة</span>
              </button>
              <button
                type="button"
                className={`pdf-view-mode-btn ${activeBook.viewMode === 'spread' ? 'is-active' : ''}`}
                onClick={() => handleChangeViewMode('spread')}
                title="عرض صفحتين متقابلتين بالعرض"
              >
                <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>صفحتين</span>
              </button>
            </div>

            <button
              type="button"
              className={`wb-icon-btn ${rotation !== 0 ? 'is-active' : ''}`}
              onClick={handleRotatePage}
              title={`تدوير الصفحة ٩٠° (الحالي: ${toArabicDigits(rotation)}°)`}
              aria-label="تدوير الصفحة"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              className="wb-action-btn"
              onClick={() =>
                void patchActiveBook({
                  direction: activeBook.direction === 'rtl' ? 'ltr' : 'rtl',
                })
              }
              title="تبديل اتجاه تقليب الكتاب (عربي من اليمين / إنجليزي من اليسار)"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span>{activeBook.direction === 'rtl' ? 'عربي' : 'LTR'}</span>
            </button>

            <button
              type="button"
              className="wb-action-btn"
              onClick={handleCyclePaperTheme}
              title="تغيير لون ورق القراءة لراحة العين"
            >
              {activeBook.paperTheme === 'night' ? (
                <Moon className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{paperThemeLabel}</span>
            </button>

            <button
              type="button"
              className={`wb-icon-btn ${isCurrentBookmarked ? 'is-active' : ''}`}
              onClick={() => toggleBookmark(currentPage)}
              title={isCurrentBookmarked ? 'إزالة العلامة' : 'حفظ علامة لهذه الصفحة'}
              aria-label="علامة مرجعية"
              aria-pressed={isCurrentBookmarked}
            >
              <Bookmark
                className="w-4 h-4"
                fill={isCurrentBookmarked ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              className="wb-action-btn"
              disabled={!pdfDoc || isAttachingReport}
              onClick={() => void handleAttachToReport()}
              title="إرفاق لقطة هذه الصفحة مع الشرح في تقرير الحصة"
            >
              {isAttachingReport ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              )}
              <span>للتقرير</span>
            </button>

            <div className="pdf-export-dropdown" ref={exportMenuRef}>
              <button
                type="button"
                className="wb-action-btn"
                disabled={!pdfDoc || exportProgress !== null}
                onClick={() => setExportMenuOpen((prev) => !prev)}
                title="تصدير الصفحات المشروحة"
              >
                {exportProgress ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {exportProgress
                    ? `${toArabicDigits(exportProgress.current)}/${toArabicDigits(exportProgress.total)}`
                    : 'تصدير'}
                </span>
              </button>

              {exportMenuOpen && (
                <div className="pdf-export-popover" role="menu">
                  <button
                    type="button"
                    className="pdf-export-item"
                    role="menuitem"
                    onClick={() => void handleExportPages(visiblePages, true)}
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {visiblePages.length > 1
                        ? 'تصدير الصفحتين الحاليتين PDF مع الشرح'
                        : 'تصدير الصفحة الحالية PDF مع الشرح'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="pdf-export-item"
                    role="menuitem"
                    onClick={() => void handleExportCurrentPng()}
                  >
                    <ImageIcon className="w-4 h-4" aria-hidden="true" />
                    <span>حفظ الصفحة الحالية كصورة PNG مع الشرح</span>
                  </button>

                  {activeBook.bookmarks.length > 0 && (
                    <button
                      type="button"
                      className="pdf-export-item"
                      role="menuitem"
                      onClick={() => void handleExportPages(activeBook.bookmarks, true)}
                    >
                      <Bookmark className="w-4 h-4" aria-hidden="true" />
                      <span>
                        تصدير الصفحات المعلمة ({toArabicDigits(activeBook.bookmarks.length)}) PDF
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="pdf-export-item"
                    role="menuitem"
                    onClick={() => void handleExportPages(visiblePages, false)}
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>تصدير الصفحة الحالية بدون شرح</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="wb-icon-btn"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'إنهاء العرض الكامل' : 'عرض الحصة بملء الشاشة'}
              aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {reportAttachBanner && (
          <div className="pdf-report-toast" role="status" aria-live="polite">
            <div className="pdf-report-toast-text">
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{reportAttachBanner}</span>
            </div>
            {onOpenReports && (
              <button
                type="button"
                className="pdf-report-toast-btn"
                onClick={() => {
                  setIsFullscreen(false);
                  onOpenReports();
                }}
              >
                فتح التقرير
              </button>
            )}
          </div>
        )}

        <div className="pdf-workspace-body">
          {drawerOpen && pdfDoc && (
            <aside className="pdf-sidebar-drawer" aria-label="مستعرض صفحات وفهرس الكتاب">
              <div className="pdf-drawer-tabs is-four" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === 'pages'}
                  className={`pdf-drawer-tab ${drawerTab === 'pages' ? 'is-active' : ''}`}
                  onClick={() => setDrawerTab('pages')}
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>الصفحات</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === 'search'}
                  className={`pdf-drawer-tab ${drawerTab === 'search' ? 'is-active' : ''}`}
                  onClick={() => {
                    setDrawerTab('search');
                    window.setTimeout(() => searchInputRef.current?.focus(), 40);
                  }}
                >
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>بحث</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === 'outline'}
                  className={`pdf-drawer-tab ${drawerTab === 'outline' ? 'is-active' : ''}`}
                  onClick={() => setDrawerTab('outline')}
                >
                  <ListTree className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>الفهرس</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === 'bookmarks'}
                  className={`pdf-drawer-tab ${drawerTab === 'bookmarks' ? 'is-active' : ''}`}
                  onClick={() => setDrawerTab('bookmarks')}
                >
                  <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{toArabicDigits(activeBook.bookmarks.length)}</span>
                </button>
              </div>

              <div className="pdf-drawer-content">
                {drawerTab === 'pages' && (
                  <div className="pdf-thumbs-grid">
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                      <PdfThumbnailTile
                        key={pageNum}
                        doc={pdfDoc}
                        pageNumber={pageNum}
                        isActive={visiblePages.includes(pageNum)}
                        isBookmarked={activeBook.bookmarks.includes(pageNum)}
                        onSelect={(p) => goToPage(p)}
                      />
                    ))}
                  </div>
                )}

                {drawerTab === 'search' && (
                  <div className="pdf-doc-search-panel">
                    <div className="pdf-doc-search-box">
                      <Search className="w-4 h-4 pdf-doc-search-icon" aria-hidden="true" />
                      <input
                        ref={searchInputRef}
                        type="search"
                        className="pdf-doc-search-input"
                        value={docSearchQuery}
                        onChange={(e) => setDocSearchQuery(e.target.value)}
                        placeholder="ابحث داخل نص الكتاب..."
                        aria-label="كلمة البحث داخل الكتاب"
                      />
                    </div>

                    {isDocSearching && (
                      <div className="pdf-doc-search-status">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>
                          جارٍ الفحص (ص {toArabicDigits(docSearchScannedPages)} /{' '}
                          {toArabicDigits(totalPages)})...
                        </span>
                      </div>
                    )}

                    {docSearchQuery.trim().length < 2 ? (
                      <div className="pdf-drawer-empty">
                        <Search className="w-6 h-6 opacity-40" aria-hidden="true" />
                        <p>اكتب كلمتين أو حرفين على الأقل للبحث في جميع صفحات الكتاب.</p>
                      </div>
                    ) : !isDocSearching && docSearchResults.length === 0 ? (
                      <div className="pdf-drawer-empty">
                        <Search className="w-6 h-6 opacity-40" aria-hidden="true" />
                        <p>لم يتم العثور على نتائج مطابقة في نص هذا الملف.</p>
                      </div>
                    ) : (
                      <div className="pdf-search-results-list">
                        {docSearchResults.map((hit) => (
                          <button
                            key={hit.id}
                            type="button"
                            className={`pdf-search-result-card ${
                              visiblePages.includes(hit.pageNumber) ? 'is-active' : ''
                            }`}
                            onClick={() => goToPage(hit.pageNumber)}
                          >
                            <div className="pdf-search-result-head">
                              <span className="pdf-search-result-page">
                                صفحة {toArabicDigits(hit.pageNumber)}
                              </span>
                              <span className="pdf-search-result-count">
                                {toArabicDigits(hit.matchCount)} تطابق
                              </span>
                            </div>
                            <p className="pdf-search-result-snippet">{hit.snippet}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {drawerTab === 'outline' &&
                  (outline.length > 0 ? (
                    <OutlineBranch
                      items={outline}
                      currentPage={currentPage}
                      onJump={(p) => goToPage(p)}
                    />
                  ) : (
                    <div className="pdf-drawer-empty">
                      <ListTree className="w-6 h-6 opacity-40" aria-hidden="true" />
                      <p>لا يحتوي هذا الملف على فهرس أقسام مضمّن.</p>
                    </div>
                  ))}

                {drawerTab === 'bookmarks' &&
                  (activeBook.bookmarks.length > 0 ? (
                    <div className="pdf-bookmarks-list">
                      {activeBook.bookmarks.map((pageNum) => {
                        const noteVal = activeBook.bookmarkNotes?.[pageNum] ?? '';
                        return (
                          <div key={pageNum} className="pdf-bookmark-card">
                            <div className="pdf-bookmark-row">
                              <button
                                type="button"
                                className={`pdf-bookmark-jump ${
                                  visiblePages.includes(pageNum) ? 'is-active' : ''
                                }`}
                                onClick={() => goToPage(pageNum)}
                              >
                                <Bookmark
                                  className="w-4 h-4"
                                  fill="currentColor"
                                  aria-hidden="true"
                                />
                                <span>صفحة {toArabicDigits(pageNum)}</span>
                              </button>
                              <button
                                type="button"
                                className="pdf-bookmark-remove"
                                onClick={() => toggleBookmark(pageNum)}
                                title="إزالة العلامة"
                                aria-label={`إزالة علامة صفحة ${pageNum}`}
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                            <input
                              type="text"
                              className="pdf-bookmark-note-input"
                              value={noteVal}
                              onChange={(e) => handleBookmarkNoteChange(pageNum, e.target.value)}
                              placeholder="أضف ملاحظة (مثلاً: واجب أو موضع التوقف)..."
                              aria-label={`ملاحظة صفحة ${pageNum}`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="pdf-drawer-empty">
                      <Bookmark className="w-6 h-6 opacity-40" aria-hidden="true" />
                      <p>اضغط على أيقونة العلامة لحفظ الصفحات المهمة وتدوين ملاحظاتك.</p>
                    </div>
                  ))}
              </div>
            </aside>
          )}

          <div
            ref={setStageNode}
            className={`pdf-stage ${
              activeBook.viewMode === 'continuous' ? 'is-continuous-mode' : ''
            }`}
            dir={activeBook.direction}
          >
            {docLoading && (
              <div className="pdf-stage-state">
                <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
                <p>جارٍ فتح الكتاب وتجهيز الصفحات...</p>
              </div>
            )}

            {!docLoading && needsPassword && activeBuffer && (
              <form
                className="pdf-password-card"
                onSubmit={(e) => {
                  e.preventDefault();
                  void openBookDocument(activeBook, activeBuffer, passwordInput);
                }}
              >
                <span className="pdf-password-icon" aria-hidden="true">
                  <Lock className="w-6 h-6" />
                </span>
                <h3>هذا الملف محمي بكلمة مرور</h3>
                <p>أدخل كلمة مرور ملف PDF لفتحه ومتابعة الشرح.</p>
                {docError && <p className="pdf-inline-error">{docError}</p>}
                <div className="pdf-password-row">
                  <input
                    type="password"
                    className="pdf-input"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="كلمة المرور"
                    autoFocus
                  />
                  <button type="submit" className="wb-action-btn is-primary">
                    فتح الكتاب
                  </button>
                </div>
              </form>
            )}

            {!docLoading && !needsPassword && docError && (
              <div className="pdf-stage-state is-error" role="alert">
                <p>{docError}</p>
                <button
                  type="button"
                  className="wb-action-btn is-primary"
                  onClick={() => void handleCloseBook()}
                >
                  العودة إلى المكتبة
                </button>
              </div>
            )}

            {!docLoading && !needsPassword && !docError && pdfDoc && (
              activeBook.viewMode === 'continuous' ? (
                <div className="pdf-continuous-stack" dir="rtl">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNumber) => (
                    <PdfContinuousPageSlot
                      key={`${activeBook.id}:slot:${pageNumber}`}
                      doc={pdfDoc}
                      bookId={activeBook.id}
                      pageNumber={pageNumber}
                      targetWidth={pageRenderWidth}
                      defaultAspectRatio={pageAspectRatio}
                      scrollRoot={stageEl}
                      forceMount={Math.abs(pageNumber - currentPage) <= 1}
                      extraRotation={rotation}
                      paperTheme={activeBook.paperTheme}
                      isBookmarked={activeBook.bookmarks.includes(pageNumber)}
                      highlightQuery={drawerTab === 'search' ? docSearchQuery : ''}
                      isActive={isActive}
                      onToggleBookmark={toggleBookmark}
                      onPageRatioResolved={(pNum, ratio) => {
                        if (pNum === currentPage && Math.abs(ratio - pageAspectRatio) > 0.02) {
                          setPageAspectRatio(ratio);
                        }
                      }}
                      onPageFocused={(p) => {
                        if (p !== currentPage) {
                          setCurrentPage(p);
                          setPageInputValue(String(p));
                        }
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div
                  className={`pdf-pages-spread ${
                    visiblePages.length === 2 ? 'is-double' : 'is-single'
                  }`}
                >
                  {visiblePages.map((pageNumber) => (
                    <PdfPageCanvas
                      key={`${activeBook.id}:${pageNumber}`}
                      doc={pdfDoc}
                      bookId={activeBook.id}
                      pageNumber={pageNumber}
                      targetWidth={pageRenderWidth}
                      extraRotation={rotation}
                      paperTheme={activeBook.paperTheme}
                      isBookmarked={activeBook.bookmarks.includes(pageNumber)}
                      highlightQuery={drawerTab === 'search' ? docSearchQuery : ''}
                      isActive={isActive}
                      onToggleBookmark={toggleBookmark}
                      onPageRatioResolved={(ratio) => {
                        if (Math.abs(ratio - pageAspectRatio) > 0.02) {
                          setPageAspectRatio(ratio);
                        }
                      }}
                      onPageFocused={(p) => {
                        if (p !== currentPage) {
                          setCurrentPage(p);
                          setPageInputValue(String(p));
                        }
                      }}
                    />
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      </main>
    );
  }

  // =========================================================================
  // RENDER LIBRARY VIEW
  // =========================================================================
  return (
    <main
      className={`books-library-shell ${isDraggingOver ? 'is-drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer.files?.length) {
          void handleFilesUpload(e.dataTransfer.files);
        }
      }}
      aria-label="مكتبة الكتب والمذكرات"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleFilesUpload(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <section className="books-library-header">
        <div className="books-library-title-block">
          <h2 className="books-library-heading">مكتبة الكتب والمذكرات</h2>
          <p className="books-library-summary">
            {books.length > 0
              ? `${toArabicDigits(books.length)} كتب محفوظة محلياً · تُفتح فوراً مع البحث والشرح وإرفاق اللقطات بالتقارير`
              : 'ارفع كتب التجويد ونور البيان والمتون بصيغة PDF للشرح المباشر بالسبورة والأقلام'}
          </p>
        </div>

        <button
          type="button"
          className="books-upload-primary-btn"
          disabled={Boolean(uploadingStatus)}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploadingStatus ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{uploadingStatus ? 'جارٍ الإضافة...' : 'إضافة كتاب PDF'}</span>
        </button>
      </section>

      {uploadingStatus && (
        <div className="books-status-banner" role="status" aria-live="polite">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>{uploadingStatus}</span>
        </div>
      )}

      {uploadError && (
        <div className="books-error-banner" role="alert">
          <span>{uploadError}</span>
          <button
            type="button"
            className="books-banner-close"
            onClick={() => setUploadError(null)}
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {libraryError && (
        <div className="books-error-banner" role="alert">
          <span>{libraryError}</span>
        </div>
      )}

      {books.length > 0 && (
        <section className="books-filter-bar" aria-label="تصفية وبحث الكتب">
          <div className="books-category-tabs" role="tablist" aria-label="تصنيف الكتب">
            {PDF_CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={categoryFilter === cat.id}
                className={`books-category-tab ${categoryFilter === cat.id ? 'is-active' : ''}`}
                onClick={() => setCategoryFilter(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="books-search-box">
            <Search className="w-4 h-4 books-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="books-search-input"
              placeholder="ابحث باسم الكتاب..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="بحث في الكتب"
            />
          </div>
        </section>
      )}

      {libraryLoading ? (
        <div className="books-empty-state">
          <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
          <p>جارٍ تحميل المكتبة...</p>
        </div>
      ) : books.length === 0 ? (
        <section className="books-dropzone-empty">
          <div className="books-dropzone-icon" aria-hidden="true">
            <Upload className="w-8 h-8" />
          </div>
          <h3>أضف أول كتاب PDF إلى مكتبتك</h3>
          <p>
            اسحب ملفات PDF وأفلتها هنا أو اخترها من جهازك. تُحفظ الكتب محلياً مع آخر صفحة توقفت
            عندها وكل ما كتبته بالأقلام.
          </p>
          <button
            type="button"
            className="books-upload-primary-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <FolderOpen className="w-4 h-4" aria-hidden="true" />
            <span>اختيار ملف PDF</span>
          </button>
        </section>
      ) : filteredBooks.length === 0 ? (
        <div className="books-empty-state">
          <Search className="w-7 h-7 opacity-40" aria-hidden="true" />
          <p>لا توجد كتب مطابقة لبحثك في هذا التصنيف.</p>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => {
              setCategoryFilter('all');
              setSearchQuery('');
            }}
          >
            عرض كل الكتب
          </button>
        </div>
      ) : (
        <section className="books-grid" aria-label="قائمة الكتب">
          {filteredBooks.map((book) => {
            const isDeleting = confirmDeleteId === book.id;
            const progressPct =
              book.pageCount > 1
                ? Math.min(100, Math.round((book.lastPage / book.pageCount) * 100))
                : 0;
            return (
              <article key={book.id} className="books-card">
                <button
                  type="button"
                  className="books-card-cover-btn"
                  onClick={() => void handleOpenBook(book)}
                  aria-label={`فتح ${book.title}`}
                >
                  {book.coverDataUrl ? (
                    <img
                      src={book.coverDataUrl}
                      alt={`غلاف ${book.title}`}
                      className="books-card-cover-img"
                    />
                  ) : (
                    <div className="books-card-cover-fallback">
                      <BookOpenCheck className="w-10 h-10" aria-hidden="true" />
                      <span>PDF</span>
                    </div>
                  )}
                  {book.lastPage > 1 && progressPct > 0 && (
                    <span className="books-card-progress-track" aria-hidden="true">
                      <span
                        className="books-card-progress-fill"
                        style={{ width: `${progressPct}%` }}
                      />
                    </span>
                  )}
                </button>

                <div className="books-card-body">
                  <h3 className="books-card-title" title={book.title}>
                    {book.title}
                  </h3>

                  <p className="books-card-meta">
                    {getPdfCategoryLabel(book.category)} · {toArabicDigits(book.pageCount)} صفحة ·{' '}
                    {book.lastPage > 1
                      ? `ص ${toArabicDigits(book.lastPage)} (${toArabicDigits(progressPct)}٪)`
                      : formatPdfFileSize(book.fileSize)}
                  </p>

                  <div className="books-card-actions">
                    <button
                      type="button"
                      className="books-card-open-btn"
                      onClick={() => void handleOpenBook(book)}
                    >
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      <span>{book.lastPage > 1 ? 'متابعة الشرح' : 'فتح الكتاب'}</span>
                    </button>

                    {!isDeleting ? (
                      <>
                        <button
                          type="button"
                          className="wb-icon-btn"
                          onClick={() => {
                            setEditingBook(book);
                            setEditTitle(book.title);
                            setEditCategory(book.category);
                            setEditDirection(book.direction);
                          }}
                          title="تعديل بيانات الكتاب"
                          aria-label={`تعديل ${book.title}`}
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="wb-icon-btn"
                          onClick={() => setConfirmDeleteId(book.id)}
                          title="حذف الكتاب"
                          aria-label={`حذف ${book.title}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <div className="books-delete-confirm">
                        <button
                          type="button"
                          className="books-confirm-yes"
                          onClick={() => void handleConfirmDelete(book.id)}
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>حذف</span>
                        </button>
                        <button
                          type="button"
                          className="books-confirm-no"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          إلغاء
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {isDraggingOver && (
        <div className="books-drag-overlay" aria-hidden="true">
          <Upload className="w-10 h-10" />
          <span>أفلت ملفات PDF هنا لإضافتها إلى المكتبة</span>
        </div>
      )}

      {editingBook && (
        <div
          className="books-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="تعديل بيانات الكتاب"
          onClick={() => setEditingBook(null)}
        >
          <form
            className="books-edit-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveBookEdit}
          >
            <div className="books-edit-modal-head">
              <h3>تعديل بيانات الكتاب</h3>
              <button
                type="button"
                className="wb-icon-btn"
                onClick={() => setEditingBook(null)}
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <label className="books-field">
              <span>عنوان الكتاب</span>
              <input
                type="text"
                className="pdf-input"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
              />
            </label>

            <label className="books-field">
              <span>التصنيف</span>
              <select
                className="pdf-input"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as PdfBookCategory)}
              >
                {PDF_CATEGORY_OPTIONS.filter((c) => c.id !== 'all').map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="books-field">
              <span>اتجاه التصفح</span>
              <select
                className="pdf-input"
                value={editDirection}
                onChange={(e) => setEditDirection(e.target.value as PdfBookDirection)}
              >
                <option value="rtl">عربي (من اليمين إلى اليسار)</option>
                <option value="ltr">إنجليزي (من اليسار إلى اليمين)</option>
              </select>
            </label>

            <div className="books-edit-modal-actions">
              <button
                type="button"
                className="wb-action-btn"
                onClick={() => setEditingBook(null)}
              >
                إلغاء
              </button>
              <button type="submit" className="wb-action-btn is-primary">
                حفظ التعديلات
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};

export default BooksProgram;
