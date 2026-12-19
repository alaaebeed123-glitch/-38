import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Download,
  Eraser,
  FileText,
  GripHorizontal,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointer,
  Palette,
  PenTool,
  Plus,
  Redo2,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { AnnotationSurface, useAnnotation } from '../annotation';
import { addWhiteboardAttachment } from '../reports/reportStore';
import { prefetchMushafDataset, toArabicDigits } from '../../utils/mushafData';
import { WhiteboardAyahPickerModal } from './WhiteboardAyahPickerModal';
import {
  cloneCardWithOffset,
  createBlankWhiteboardPage,
  createWhiteboardId,
  hydrateWhiteboardStateFromIndexedDb,
  loadWhiteboardState,
  saveWhiteboardState,
} from './whiteboardStorage';
import {
  WHITEBOARD_BACKGROUNDS,
  WHITEBOARD_QUICK_SYMBOLS,
  WHITEBOARD_TEMPLATES,
  type WhiteboardBackground,
  type WhiteboardCard,
  type WhiteboardCardVariant,
  type WhiteboardPage,
  type WhiteboardPersistedState,
} from './whiteboardTypes';

export interface WhiteboardProgramProps {
  isActive?: boolean;
  onPlayChime?: (success?: boolean) => void;
  onOpenReports?: () => void;
}

const CARD_VARIANT_LABELS: Array<{ id: WhiteboardCardVariant; label: string }> = [
  { id: 'note', label: 'بطاقة' },
  { id: 'ayah', label: 'آية' },
  { id: 'heading', label: 'عنوان' },
  { id: 'transparent', label: 'نص حر' },
];

interface CardHistorySnapshot {
  cards: WhiteboardCard[];
  ts: number;
}

interface PageCardHistory {
  undo: CardHistorySnapshot[];
  redo: CardHistorySnapshot[];
}

const MAX_CARD_HISTORY = 40;

function cloneCardsSnapshot(cards: WhiteboardCard[]): WhiteboardCard[] {
  return cards.map((c) => ({ ...c }));
}

function cardsEqual(a: WhiteboardCard[], b: WhiteboardCard[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ca = a[i];
    const cb = b[i];
    if (
      ca.id !== cb.id ||
      ca.text !== cb.text ||
      ca.xPct !== cb.xPct ||
      ca.yPct !== cb.yPct ||
      ca.widthPct !== cb.widthPct ||
      ca.fontSizePx !== cb.fontSizePx ||
      ca.variant !== cb.variant ||
      ca.align !== cb.align
    ) {
      return false;
    }
  }
  return true;
}

export const WhiteboardProgram: React.FC<WhiteboardProgramProps> = ({
  isActive = true,
  onPlayChime,
  onOpenReports,
}) => {
  const {
    activeTool,
    setActiveTool,
    isPaletteOpen,
    setPaletteOpen,
    undo,
    redo,
    canUndo,
    canRedo,
    clearSurface,
    registerWhiteboardExportProvider,
    exportCurrentSurface,
    exportWhiteboardPages,
    captureSurfaceDataUrl,
    emitShortcutFeedback,
    isExportingPdf,
    exportProgress,
    activeStrokeCount,
    setFallbackSurfaceId,
  } = useAnnotation();

  const [wbState, setWbState] = useState<WhiteboardPersistedState>(() => loadWhiteboardState());
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [ayahPickerOpen, setAyahPickerOpen] = useState(false);
  const [exportIncludeAnnotations, setExportIncludeAnnotations] = useState(true);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isAttachingReport, setIsAttachingReport] = useState(false);
  const [reportAttachBanner, setReportAttachBanner] = useState<string | null>(null);
  const [, setHistoryTick] = useState(0);

  const reportBannerTimerRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const templatesMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exportPageWaitersRef = useRef<Map<string, Array<() => void>>>(new Map());

  // Unified Undo / Redo tracking across cards and annotation strokes
  const cardHistoryRef = useRef<Map<string, PageCardHistory>>(new Map());
  const strokeTouchTsRef = useRef<Map<string, number>>(new Map());
  const suppressNextStrokeTsRef = useRef(false);
  const prevStrokeTrackingRef = useRef<{ pageId: string; count: number } | null>(null);
  const editingStartCardsRef = useRef<{ pageId: string; cards: WhiteboardCard[] } | null>(null);

  const dragSessionRef = useRef<{
    cardId: string;
    pageId: string;
    startClientX: number;
    startClientY: number;
    origXPct: number;
    origYPct: number;
    cardWidthPct: number;
    boardWidth: number;
    boardHeight: number;
    startCards: WhiteboardCard[];
    moved: boolean;
  } | null>(null);

  const resizeSessionRef = useRef<{
    cardId: string;
    pageId: string;
    startClientX: number;
    origWidthPct: number;
    cardXPct: number;
    boardWidth: number;
    startCards: WhiteboardCard[];
    resized: boolean;
  } | null>(null);

  const activePageIndex = useMemo(() => {
    const idx = wbState.pages.findIndex((p) => p.id === wbState.activePageId);
    return idx >= 0 ? idx : 0;
  }, [wbState.pages, wbState.activePageId]);

  const activePage: WhiteboardPage = wbState.pages[activePageIndex] || wbState.pages[0];
  const activeSurfaceId = `whiteboard:page:${activePage.id}`;
  const isDrawingMode = activeTool !== 'cursor';
  const isDarkBoard = activePage.background === 'chalkboard';

  const hasUserEditedRef = useRef(false);
  const initialHydrationDoneRef = useRef(false);
  const initialWbSnapshotRef = useRef(wbState);

  const getPageCardHistory = useCallback((pageId: string): PageCardHistory => {
    let entry = cardHistoryRef.current.get(pageId);
    if (!entry) {
      entry = { undo: [], redo: [] };
      cardHistoryRef.current.set(pageId, entry);
    }
    return entry;
  }, []);

  const pushCardUndoSnapshot = useCallback(
    (pageId: string, beforeCards: WhiteboardCard[]) => {
      const entry = getPageCardHistory(pageId);
      entry.undo.push({ cards: cloneCardsSnapshot(beforeCards), ts: Date.now() });
      if (entry.undo.length > MAX_CARD_HISTORY) {
        entry.undo.shift();
      }
      entry.redo = [];
      setHistoryTick((t) => t + 1);
    },
    [getPageCardHistory]
  );

  // Track organic stroke additions/erasures to decide Undo/Redo priority cleanly
  useEffect(() => {
    const prev = prevStrokeTrackingRef.current;
    prevStrokeTrackingRef.current = { pageId: activePage.id, count: activeStrokeCount };
    if (!prev || prev.pageId !== activePage.id) {
      return;
    }
    if (prev.count === activeStrokeCount) return;
    if (suppressNextStrokeTsRef.current) {
      suppressNextStrokeTsRef.current = false;
      return;
    }
    strokeTouchTsRef.current.set(activePage.id, Date.now());
  }, [activePage.id, activeStrokeCount]);

  // Hydrate heavy boards from IndexedDB fallback if localStorage was empty or hit quota
  useEffect(() => {
    let cancelled = false;
    void hydrateWhiteboardStateFromIndexedDb(initialWbSnapshotRef.current).then((hydrated) => {
      initialHydrationDoneRef.current = true;
      if (cancelled || hasUserEditedRef.current || !hydrated) return;
      setWbState(hydrated);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist whiteboard pages & cards after initial hydration or user edits
  useEffect(() => {
    if (!hasUserEditedRef.current && !initialHydrationDoneRef.current) return;
    saveWhiteboardState(wbState);
  }, [wbState]);

  const initialToolSyncedRef = useRef(false);

  // Default to Pen tool, prefetch Mushaf dataset for instant Ayah Picker, & open PencilKit dock
  useEffect(() => {
    if (!isActive) return;
    setFallbackSurfaceId('view:whiteboard');
    prefetchMushafDataset();
    if (initialToolSyncedRef.current) return;
    initialToolSyncedRef.current = true;
    setPaletteOpen(true);
    if (activeTool === 'cursor') {
      setActiveTool('pen');
    }
  }, [isActive, activeTool, setActiveTool, setFallbackSurfaceId, setPaletteOpen]);

  // Close menus & handle Escape cleanly (exit card editing first, then fullscreen)
  useEffect(() => {
    if (!isActive) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (templatesMenuRef.current && !templatesMenuRef.current.contains(e.target as Node)) {
        setTemplatesOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (ayahPickerOpen) return;
        setTemplatesOpen(false);
        setExportMenuOpen(false);
        setConfirmClearOpen(false);
        if (editingCardId) {
          setEditingCardId(null);
          return;
        }
        if (selectedCardId) {
          setSelectedCardId(null);
          return;
        }
        if (isFullscreen) {
          setIsFullscreen(false);
        }
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isActive, isFullscreen, editingCardId, selectedCardId, ayahPickerOpen]);

  // Sync body class when whiteboard fullscreen classroom mode is active
  useEffect(() => {
    if (!isActive) {
      setIsFullscreen(false);
      setAyahPickerOpen(false);
      setTemplatesOpen(false);
      setExportMenuOpen(false);
    }
    document.body.classList.toggle('is-whiteboard-fullscreen', isActive && isFullscreen);
    return () => {
      document.body.classList.remove('is-whiteboard-fullscreen');
    };
  }, [isActive, isFullscreen]);

  const activePageIdRef = useRef(activePage.id);
  activePageIdRef.current = activePage.id;

  useEffect(() => {
    const waiters = exportPageWaitersRef.current.get(activePage.id);
    if (!waiters || waiters.length === 0) return;
    let raf1 = 0;
    let raf2 = 0;
    let cancelled = false;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return;
        const pending = exportPageWaitersRef.current.get(activePage.id);
        if (!pending || pending.length === 0) return;
        exportPageWaitersRef.current.delete(activePage.id);
        for (const fn of pending) fn();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [activePage.id]);

  const navigateToPageForExport = useCallback(async (targetPageId: string) => {
    if (activePageIdRef.current === targetPageId) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      return;
    }
    await new Promise<void>((resolve) => {
      let done = false;
      let fallbackTimer = 0;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(fallbackTimer);
        resolve();
      };
      const existing = exportPageWaitersRef.current.get(targetPageId) ?? [];
      existing.push(finish);
      exportPageWaitersRef.current.set(targetPageId, existing);
      setSelectedCardId(null);
      setEditingCardId(null);
      setWbState((prev) => ({ ...prev, activePageId: targetPageId }));
      fallbackTimer = window.setTimeout(finish, 900);
    });
  }, []);

  const restorePageAfterExport = useCallback((originalPageId: string) => {
    setWbState((prev) => ({ ...prev, activePageId: originalPageId }));
  }, []);

  useEffect(() => {
    if (!isActive) {
      registerWhiteboardExportProvider(null);
      return;
    }
    registerWhiteboardExportProvider({
      activePageId: activePage.id,
      activePageTitle: activePage.title || `لوحة ${toArabicDigits(activePageIndex + 1)}`,
      pages: wbState.pages.map((p, idx) => ({
        id: p.id,
        title: p.title || `لوحة ${toArabicDigits(idx + 1)}`,
        index: idx + 1,
      })),
      navigateToPageForExport,
      restorePageAfterExport,
    });
  }, [
    isActive,
    registerWhiteboardExportProvider,
    activePage.id,
    activePage.title,
    activePageIndex,
    wbState.pages,
    navigateToPageForExport,
    restorePageAfterExport,
  ]);

  useEffect(() => {
    return () => {
      registerWhiteboardExportProvider(null);
      if (reportBannerTimerRef.current !== null) {
        window.clearTimeout(reportBannerTimerRef.current);
      }
    };
  }, [registerWhiteboardExportProvider]);

  const handleAttachBoardToReport = useCallback(async () => {
    if (isAttachingReport) return;
    setIsAttachingReport(true);
    setExportMenuOpen(false);
    setSelectedCardId(null);
    setEditingCardId(null);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try {
      const snap = await captureSurfaceDataUrl({
        surfaceId: activeSurfaceId,
        includeAnnotations: exportIncludeAnnotations,
        maxWidth: 1080,
      });
      if (!snap) {
        emitShortcutFeedback('تعذّر التقاط اللوحة', 'تنبيه');
        return;
      }
      const { count } = addWhiteboardAttachment({
        title: activePage.title || `لقطة السبورة (${toArabicDigits(activePageIndex + 1)})`,
        imageDataUrl: snap.imageDataUrl,
        imageAspectRatio: snap.aspectRatio,
      });
      onPlayChime?.(true);
      emitShortcutFeedback('تم إرفاق اللوحة بالتقرير', 'تقرير');
      if (reportBannerTimerRef.current !== null) {
        window.clearTimeout(reportBannerTimerRef.current);
      }
      setReportAttachBanner(
        `تم إرفاق «${activePage.title || `لوحة ${toArabicDigits(activePageIndex + 1)}`}» في تقرير الحصة (${toArabicDigits(count)} مرفق)`
      );
      reportBannerTimerRef.current = window.setTimeout(() => {
        setReportAttachBanner(null);
        reportBannerTimerRef.current = null;
      }, 5000);
    } catch (err) {
      console.error('[WhiteboardProgram] Attach to report failed:', err);
      emitShortcutFeedback('تعذّر إرفاق اللوحة', 'خطأ');
    } finally {
      setIsAttachingReport(false);
    }
  }, [
    activePage.title,
    activePageIndex,
    activeSurfaceId,
    captureSurfaceDataUrl,
    emitShortcutFeedback,
    exportIncludeAnnotations,
    isAttachingReport,
    onPlayChime,
  ]);

  const updateActivePage = useCallback(
    (updater: (page: WhiteboardPage) => WhiteboardPage, recordCardHistory = false) => {
      hasUserEditedRef.current = true;
      setWbState((prev) => {
        const targetPage = prev.pages.find((p) => p.id === prev.activePageId);
        if (!targetPage) return prev;
        const nextPage = updater(targetPage);
        if (recordCardHistory && !cardsEqual(targetPage.cards, nextPage.cards)) {
          pushCardUndoSnapshot(targetPage.id, targetPage.cards);
        }
        return {
          ...prev,
          updatedAt: Date.now(),
          pages: prev.pages.map((p) => (p.id === prev.activePageId ? nextPage : p)),
        };
      });
    },
    [pushCardUndoSnapshot]
  );

  const handleSelectPage = (pageId: string) => {
    hasUserEditedRef.current = true;
    setSelectedCardId(null);
    setEditingCardId(null);
    setConfirmClearOpen(false);
    setWbState((prev) => ({ ...prev, activePageId: pageId, updatedAt: Date.now() }));
    onPlayChime?.(true);
  };

  const handleAddPage = () => {
    hasUserEditedRef.current = true;
    setSelectedCardId(null);
    setEditingCardId(null);
    setConfirmClearOpen(false);
    setWbState((prev) => {
      const nextPage = createBlankWhiteboardPage(prev.pages.length + 1, activePage.background);
      return {
        activePageId: nextPage.id,
        pages: [...prev.pages, nextPage],
        updatedAt: Date.now(),
      };
    });
    onPlayChime?.(true);
  };

  const handleDeleteCurrentPage = () => {
    hasUserEditedRef.current = true;
    suppressNextStrokeTsRef.current = true;
    if (wbState.pages.length <= 1) {
      clearSurface(activeSurfaceId);
      updateActivePage((p) => ({ ...p, cards: [] }), true);
      setConfirmClearOpen(false);
      return;
    }
    const deletedPageId = activePage.id;
    clearSurface(activeSurfaceId);
    cardHistoryRef.current.delete(deletedPageId);
    strokeTouchTsRef.current.delete(deletedPageId);
    setSelectedCardId(null);
    setEditingCardId(null);
    setConfirmClearOpen(false);
    setWbState((prev) => {
      const remaining = prev.pages.filter((p) => p.id !== prev.activePageId);
      const nextIdx = Math.min(activePageIndex, remaining.length - 1);
      return {
        activePageId: remaining[nextIdx].id,
        pages: remaining,
        updatedAt: Date.now(),
      };
    });
  };

  const handleChangeBackground = (bg: WhiteboardBackground) => {
    updateActivePage((p) => ({ ...p, background: bg }));
  };

  const handleAddCard = (
    variant: WhiteboardCardVariant,
    initialText?: string,
    autoEdit = true
  ) => {
    const offset = (activePage.cards.length % 4) * 4;
    const widthPct = variant === 'heading' || variant === 'ayah' ? 58 : 36;
    const xPct = Math.max(4, Math.min(100 - widthPct - 2, 26 - offset));
    const newCard: WhiteboardCard = {
      id: createWhiteboardId('card'),
      text:
        initialText ??
        (variant === 'ayah'
          ? '﴿ وَقُل رَّبِّ زِدْنِي عِلْمًا ﴾'
          : variant === 'heading'
            ? 'عنوان الدرس'
            : variant === 'transparent'
              ? 'اكتب هنا...'
              : 'ملاحظة أو مثال تعليمي'),
      xPct,
      yPct: Math.min(70, 15 + offset * 2),
      widthPct,
      fontSizePx: variant === 'ayah' ? 28 : variant === 'heading' ? 24 : 20,
      variant,
      align: variant === 'ayah' || variant === 'heading' ? 'center' : 'right',
    };

    // Switch to cursor so teacher can immediately move/edit the new card
    setActiveTool('cursor');
    updateActivePage((p) => ({ ...p, cards: [...p.cards, newCard] }), true);
    setSelectedCardId(newCard.id);
    setEditingCardId(autoEdit ? newCard.id : null);
    setTemplatesOpen(false);
    onPlayChime?.(true);
  };

  const handleApplyTemplate = (templateId: string) => {
    const tpl = WHITEBOARD_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const newCards: WhiteboardCard[] = tpl.cards.map((c) => ({
      ...c,
      id: createWhiteboardId('card'),
    }));
    setActiveTool('cursor');
    updateActivePage((p) => ({ ...p, cards: [...p.cards, ...newCards] }), true);
    if (newCards[0]) {
      setSelectedCardId(newCards[0].id);
    }
    setTemplatesOpen(false);
    onPlayChime?.(true);
  };

  const updateCard = useCallback(
    (
      cardId: string,
      updater: (card: WhiteboardCard) => WhiteboardCard,
      recordHistory = true
    ) => {
      updateActivePage(
        (p) => ({
          ...p,
          cards: p.cards.map((c) => (c.id === cardId ? updater(c) : c)),
        }),
        recordHistory
      );
    },
    [updateActivePage]
  );

  const deleteCard = useCallback(
    (cardId: string) => {
      updateActivePage(
        (p) => ({
          ...p,
          cards: p.cards.filter((c) => c.id !== cardId),
        }),
        true
      );
      if (selectedCardId === cardId) setSelectedCardId(null);
      if (editingCardId === cardId) setEditingCardId(null);
    },
    [editingCardId, selectedCardId, updateActivePage]
  );

  const beginCardEditing = useCallback(
    (cardId: string) => {
      editingStartCardsRef.current = {
        pageId: activePage.id,
        cards: cloneCardsSnapshot(activePage.cards),
      };
      setSelectedCardId(cardId);
      setEditingCardId(cardId);
    },
    [activePage.id, activePage.cards]
  );

  const finishCardEditing = useCallback(() => {
    const started = editingStartCardsRef.current;
    editingStartCardsRef.current = null;
    setEditingCardId(null);
    if (started && started.pageId === activePage.id && !cardsEqual(started.cards, activePage.cards)) {
      pushCardUndoSnapshot(activePage.id, started.cards);
    }
  }, [activePage.id, activePage.cards, pushCardUndoSnapshot]);

  const handleCardDragStart = (e: React.PointerEvent, card: WhiteboardCard) => {
    if (isDrawingMode) return;
    e.preventDefault();
    e.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    setSelectedCardId(card.id);
    setEditingCardId(null);
    dragSessionRef.current = {
      cardId: card.id,
      pageId: activePage.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origXPct: card.xPct,
      origYPct: card.yPct,
      cardWidthPct: card.widthPct,
      boardWidth: Math.max(rect.width, 320),
      boardHeight: Math.max(rect.height, 320),
      startCards: cloneCardsSnapshot(activePage.cards),
      moved: false,
    };
  };

  const handleCardResizeStart = (e: React.PointerEvent, card: WhiteboardCard) => {
    if (isDrawingMode) return;
    e.preventDefault();
    e.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    setSelectedCardId(card.id);
    setEditingCardId(null);
    resizeSessionRef.current = {
      cardId: card.id,
      pageId: activePage.id,
      startClientX: e.clientX,
      origWidthPct: card.widthPct,
      cardXPct: card.xPct,
      boardWidth: Math.max(rect.width, 320),
      startCards: cloneCardsSnapshot(activePage.cards),
      resized: false,
    };
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragSessionRef.current;
      if (drag) {
        const dxPct = ((e.clientX - drag.startClientX) / drag.boardWidth) * 100;
        const dyPct = ((e.clientY - drag.startClientY) / drag.boardHeight) * 100;
        const maxX = Math.max(2, 99 - drag.cardWidthPct);
        const nextX = Math.max(1, Math.min(maxX, drag.origXPct + dxPct));
        const nextY = Math.max(1, Math.min(86, drag.origYPct + dyPct));
        if (Math.abs(nextX - drag.origXPct) > 0.2 || Math.abs(nextY - drag.origYPct) > 0.2) {
          drag.moved = true;
        }
        updateCard(drag.cardId, (c) => ({ ...c, xPct: nextX, yPct: nextY }), false);
        return;
      }

      const resize = resizeSessionRef.current;
      if (resize) {
        // Resize handle sits on the left edge (in RTL), dragging left widens the card or dragging right shrinks?
        // Since card is anchored by `left: card.xPct%` and `width: card.widthPct%`,
        // dragging the RIGHT edge adjusts width cleanly without shifting `left`,
        // OR dragging the LEFT edge adjusts `left` + `width`!
        // Let's handle left-edge handle cleanly: width grows when dragging left, shrinks when dragging right (while keeping right edge anchored!).
        const dxPct = ((e.clientX - resize.startClientX) / resize.boardWidth) * 100;
        const rightEdge = resize.cardXPct + resize.origWidthPct;
        const nextWidth = Math.max(18, Math.min(Math.min(92, rightEdge - 1), resize.origWidthPct - dxPct));
        const nextX = Math.max(1, rightEdge - nextWidth);
        if (Math.abs(nextWidth - resize.origWidthPct) > 0.25) {
          resize.resized = true;
        }
        updateCard(resize.cardId, (c) => ({ ...c, xPct: nextX, widthPct: nextWidth }), false);
      }
    };

    const handlePointerUp = () => {
      const drag = dragSessionRef.current;
      if (drag) {
        dragSessionRef.current = null;
        if (drag.moved) {
          pushCardUndoSnapshot(drag.pageId, drag.startCards);
        }
      }
      const resize = resizeSessionRef.current;
      if (resize) {
        resizeSessionRef.current = null;
        if (resize.resized) {
          pushCardUndoSnapshot(resize.pageId, resize.startCards);
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [updateCard, pushCardUndoSnapshot]);

  const handleInsertSymbol = (symbol: string) => {
    if (!selectedCardId) return;
    updateCard(selectedCardId, (c) => ({ ...c, text: `${c.text}${symbol}` }), true);
  };

  const selectedCard = useMemo(
    () => activePage.cards.find((c) => c.id === selectedCardId) ?? null,
    [activePage.cards, selectedCardId]
  );

  const pageHistory = getPageCardHistory(activePage.id);
  const canCardUndo = pageHistory.undo.length > 0;
  const canCardRedo = pageHistory.redo.length > 0;
  const canAnyUndo = canUndo || canCardUndo;
  const canAnyRedo = canRedo || canCardRedo;

  const handleUnifiedUndo = () => {
    const history = getPageCardHistory(activePage.id);
    const latestCardUndo = history.undo[history.undo.length - 1];
    const lastStrokeTs = strokeTouchTsRef.current.get(activePage.id) ?? 0;

    if (latestCardUndo && (!canUndo || latestCardUndo.ts >= lastStrokeTs)) {
      const popped = history.undo.pop()!;
      history.redo.push({ cards: cloneCardsSnapshot(activePage.cards), ts: Date.now() });
      hasUserEditedRef.current = true;
      setSelectedCardId(null);
      setEditingCardId(null);
      setWbState((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        pages: prev.pages.map((p) =>
          p.id === activePage.id ? { ...p, cards: cloneCardsSnapshot(popped.cards) } : p
        ),
      }));
      setHistoryTick((t) => t + 1);
      return;
    }

    if (canUndo) {
      suppressNextStrokeTsRef.current = true;
      undo(activeSurfaceId);
    }
  };

  const handleUnifiedRedo = () => {
    const history = getPageCardHistory(activePage.id);
    const latestCardRedo = history.redo[history.redo.length - 1];

    if (latestCardRedo && (!canRedo || latestCardRedo.ts >= (strokeTouchTsRef.current.get(activePage.id) ?? 0))) {
      const popped = history.redo.pop()!;
      history.undo.push({ cards: cloneCardsSnapshot(activePage.cards), ts: Date.now() });
      hasUserEditedRef.current = true;
      setSelectedCardId(null);
      setEditingCardId(null);
      setWbState((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        pages: prev.pages.map((p) =>
          p.id === activePage.id ? { ...p, cards: cloneCardsSnapshot(popped.cards) } : p
        ),
      }));
      setHistoryTick((t) => t + 1);
      return;
    }

    if (canRedo) {
      suppressNextStrokeTsRef.current = true;
      redo(activeSurfaceId);
    }
  };

  const handleClearBoard = () => {
    suppressNextStrokeTsRef.current = true;
    clearSurface(activeSurfaceId);
    updateActivePage((p) => ({ ...p, cards: [] }), true);
    setSelectedCardId(null);
    setEditingCardId(null);
    setConfirmClearOpen(false);
  };

  return (
    <main id="whiteboard-standalone-shell" aria-label="السبورة التفاعلية">
      <div
        className={`wb-shell ${isFullscreen ? 'is-fullscreen' : ''}`}
        dir="rtl"
        data-board-theme={activePage.background}
      >
        {/* Unified Top Whiteboard Toolbar */}
        <div
          className="wb-toolbar"
          role="toolbar"
          aria-label="أدوات السبورة التفاعلية"
          data-annotation-ui="true"
        >
          {/* Right Zone: Pages & Title */}
          <div className="wb-toolbar-group">
            <div className="wb-page-nav">
              <button
                type="button"
                className="wb-icon-btn"
                onClick={() => {
                  if (activePageIndex > 0) {
                    handleSelectPage(wbState.pages[activePageIndex - 1].id);
                  }
                }}
                disabled={activePageIndex === 0}
                title="اللوحة السابقة"
                aria-label="اللوحة السابقة"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="wb-page-counter tabular-nums" title="رقم اللوحة الحالية">
                {toArabicDigits(activePageIndex + 1)} / {toArabicDigits(wbState.pages.length)}
              </span>
              <button
                type="button"
                className="wb-icon-btn"
                onClick={() => {
                  if (activePageIndex < wbState.pages.length - 1) {
                    handleSelectPage(wbState.pages[activePageIndex + 1].id);
                  }
                }}
                disabled={activePageIndex >= wbState.pages.length - 1}
                title="اللوحة التالية"
                aria-label="اللوحة التالية"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              className="wb-page-title-input"
              value={activePage.title}
              aria-label="عنوان اللوحة"
              onChange={(e) => updateActivePage((p) => ({ ...p, title: e.target.value }))}
              maxLength={40}
            />

            <button
              type="button"
              className="wb-action-btn"
              onClick={handleAddPage}
              title="إضافة لوحة جديدة فارغة"
            >
              <Plus className="w-4 h-4" />
              <span>لوحة جديدة</span>
            </button>

            {wbState.pages.length > 1 && (
              <button
                type="button"
                className="wb-icon-btn is-danger"
                onClick={handleDeleteCurrentPage}
                title="حذف هذه اللوحة"
                aria-label="حذف هذه اللوحة"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Center Zone: Interaction Mode & Insert Controls */}
          <div className="wb-toolbar-group">
            <div className="wb-mode-switch" role="group" aria-label="وضع التفاعل">
              <button
                type="button"
                className={`wb-mode-btn ${isDrawingMode ? 'is-active' : ''}`}
                onClick={() => {
                  setPaletteOpen(true);
                  if (!isDrawingMode) setActiveTool('pen');
                }}
                title="الكتابة والرسم الحر بالقلم"
              >
                <PenTool className="w-4 h-4" />
                <span>قلم السبورة</span>
              </button>
              <button
                type="button"
                className={`wb-mode-btn ${!isDrawingMode ? 'is-active' : ''}`}
                onClick={() => setActiveTool('cursor')}
                title="تحريك وكتابة البطاقات"
              >
                <MousePointer className="w-4 h-4" />
                <span>كتابة وتحريك</span>
              </button>
            </div>

            <button
              type="button"
              className="wb-action-btn"
              onClick={() => handleAddCard('note')}
              title="إضافة بطاقة نص أو مثال"
            >
              <StickyNote className="w-4 h-4" />
              <span>+ بطاقة</span>
            </button>

            <button
              type="button"
              className="wb-action-btn"
              onClick={() => setAyahPickerOpen(true)}
              title="اختيار سورة وآية من المصحف وإدراجها في السبورة"
            >
              <BookOpen className="w-4 h-4" />
              <span>+ آية</span>
            </button>

            <div className="relative" ref={templatesMenuRef}>
              <button
                type="button"
                className={`wb-action-btn ${templatesOpen ? 'is-active-soft' : ''}`}
                onClick={() => setTemplatesOpen((prev) => !prev)}
                aria-expanded={templatesOpen}
                title="قوالب جاهزة للدروس"
              >
                <LayoutTemplate className="w-4 h-4" />
                <span className="hidden lg:inline">قوالب</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 opacity-70 transition-transform ${
                    templatesOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {templatesOpen && (
                <div className="wb-dropdown-menu" role="menu">
                  {WHITEBOARD_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      role="menuitem"
                      className="wb-dropdown-item"
                      onClick={() => handleApplyTemplate(tpl.id)}
                    >
                      <Type className="w-4 h-4 shrink-0" />
                      <span>{tpl.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className={`wb-icon-btn ${isPaletteOpen ? 'is-active-soft' : ''}`}
              onClick={() => setPaletteOpen(!isPaletteOpen)}
              title={isPaletteOpen ? 'إخفاء شريط القلم العائم' : 'إظهار شريط القلم العائم'}
              aria-label="إظهار أو إخفاء شريط القلم العائم"
              aria-pressed={isPaletteOpen}
            >
              <Palette className="w-4 h-4" />
            </button>
          </div>

          {/* Left Zone: Backgrounds, Unified Undo/Redo, Clear, Export, Fullscreen */}
          <div className="wb-toolbar-group">
            <div className="wb-bg-picker" role="group" aria-label="خلفية السبورة">
              {WHITEBOARD_BACKGROUNDS.map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  className={`wb-bg-swatch ${bg.previewClass} ${
                    activePage.background === bg.id ? 'is-selected' : ''
                  }`}
                  onClick={() => handleChangeBackground(bg.id)}
                  title={`خلفية: ${bg.label}`}
                  aria-label={`خلفية ${bg.label}`}
                  aria-pressed={activePage.background === bg.id}
                />
              ))}
            </div>

            <div className="wb-mini-actions">
              <button
                type="button"
                className="wb-icon-btn"
                onClick={handleUnifiedUndo}
                disabled={!canAnyUndo}
                title="تراجع"
                aria-label="تراجع"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                className="wb-icon-btn"
                onClick={handleUnifiedRedo}
                disabled={!canAnyRedo}
                title="إعادة"
                aria-label="إعادة"
              >
                <Redo2 className="w-4 h-4" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  className="wb-icon-btn is-danger"
                  onClick={() => setConfirmClearOpen((p) => !p)}
                  disabled={activeStrokeCount === 0 && activePage.cards.length === 0}
                  title="مسح محتوى اللوحة"
                  aria-label="مسح محتوى اللوحة"
                >
                  <Eraser className="w-4 h-4" />
                </button>
                {confirmClearOpen && (
                  <div className="wb-confirm-popover" role="dialog" aria-label="تأكيد مسح اللوحة">
                    <p className="wb-confirm-text">مسح جميع الرسومات والبطاقات في هذه اللوحة؟</p>
                    <div className="wb-confirm-actions">
                      <button type="button" className="wb-confirm-yes" onClick={handleClearBoard}>
                        نعم، امسح
                      </button>
                      <button
                        type="button"
                        className="wb-confirm-no"
                        onClick={() => setConfirmClearOpen(false)}
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  className={`wb-icon-btn ${exportMenuOpen ? 'is-active' : ''}`}
                  onClick={() => setExportMenuOpen((prev) => !prev)}
                  disabled={isExportingPdf}
                  aria-expanded={exportMenuOpen}
                  aria-haspopup="menu"
                  title={
                    isExportingPdf && exportProgress
                      ? `جارٍ التصدير (${toArabicDigits(exportProgress.current)}/${toArabicDigits(exportProgress.total)})`
                      : 'تصدير وإرسال للتقرير'
                  }
                  aria-label="تصدير وإرسال للتقرير"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </button>
                {exportMenuOpen && (
                  <div
                    className="wb-dropdown-menu wb-export-menu"
                    role="menu"
                    aria-label="خيارات التصدير والتقرير"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className="wb-dropdown-item"
                      onClick={() => {
                        setExportMenuOpen(false);
                        void exportCurrentSurface({
                          surfaceId: activeSurfaceId,
                          format: 'pdf',
                          includeAnnotations: exportIncludeAnnotations,
                        });
                      }}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>اللوحة الحالية (PDF)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="wb-dropdown-item"
                      onClick={() => {
                        setExportMenuOpen(false);
                        void exportCurrentSurface({
                          surfaceId: activeSurfaceId,
                          format: 'png',
                          includeAnnotations: exportIncludeAnnotations,
                        });
                      }}
                    >
                      <ImageIcon className="w-4 h-4 shrink-0" />
                      <span>اللوحة الحالية (صورة PNG)</span>
                    </button>
                    {wbState.pages.length > 1 && (
                      <button
                        type="button"
                        role="menuitem"
                        className="wb-dropdown-item"
                        onClick={() => {
                          setExportMenuOpen(false);
                          void exportWhiteboardPages({
                            pageIds: wbState.pages.map((p) => p.id),
                            format: 'pdf',
                            includeAnnotations: exportIncludeAnnotations,
                          });
                        }}
                      >
                        <Layers className="w-4 h-4 shrink-0" />
                        <span>كل اللوحات ({toArabicDigits(wbState.pages.length)}) في PDF</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      className="wb-dropdown-item is-report-item"
                      disabled={isAttachingReport}
                      onClick={() => void handleAttachBoardToReport()}
                    >
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span>إرفاق اللوحة في التقرير</span>
                    </button>
                    <label className="wb-export-toggle-row">
                      <input
                        type="checkbox"
                        checked={exportIncludeAnnotations}
                        onChange={(e) => setExportIncludeAnnotations(e.target.checked)}
                      />
                      <span>تضمين الكتابة والتظليل</span>
                    </label>
                  </div>
                )}
              </div>

              <button
                type="button"
                className={`wb-action-btn ${isFullscreen ? 'is-primary' : ''}`}
                onClick={() => setIsFullscreen((prev) => !prev)}
                title={isFullscreen ? 'الخروج من ملء الشاشة (Esc)' : 'تكبير السبورة لملء الشاشة'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                <span className="hidden xl:inline">{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
              </button>
            </div>
          </div>
        </div>

        {reportAttachBanner && (
          <div className="wb-report-toast" role="status" aria-live="polite" data-annotation-ui="true">
            <div className="wb-report-toast-text">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{reportAttachBanner}</span>
            </div>
            {onOpenReports && (
              <button type="button" className="wb-report-toast-btn" onClick={onOpenReports}>
                فتح التقرير
              </button>
            )}
          </div>
        )}

        {/* Main Board Stage + Floating Card Inspector + Bounded PencilKit AnnotationSurface */}
        <div
          ref={stageRef}
          className={`wb-stage wb-bg-${activePage.background}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDrawingMode) {
              if (editingCardId) {
                finishCardEditing();
              }
              setSelectedCardId(null);
            }
          }}
        >
          {/* Floating Card Formatting Inspector (zero layout jump) */}
          {selectedCard && !isDrawingMode && (
            <div
              className="wb-card-inspector"
              role="toolbar"
              aria-label="تنسيق البطاقة المحددة"
              data-annotation-ui="true"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="wb-inspector-section">
                {CARD_VARIANT_LABELS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`wb-chip-btn ${selectedCard.variant === v.id ? 'is-active' : ''}`}
                    onClick={() => updateCard(selectedCard.id, (c) => ({ ...c, variant: v.id }))}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <span className="wb-inspector-sep" aria-hidden="true" />

              <div className="wb-inspector-section">
                <button
                  type="button"
                  className="wb-icon-btn"
                  onClick={() =>
                    updateCard(selectedCard.id, (c) => ({
                      ...c,
                      fontSizePx: Math.max(14, c.fontSizePx - 2),
                    }))
                  }
                  title="تصغير الخط"
                  aria-label="تصغير الخط"
                >
                  <span className="text-xs font-extrabold">أ−</span>
                </button>
                <span className="wb-font-readout tabular-nums">
                  {toArabicDigits(selectedCard.fontSizePx)}
                </span>
                <button
                  type="button"
                  className="wb-icon-btn"
                  onClick={() =>
                    updateCard(selectedCard.id, (c) => ({
                      ...c,
                      fontSizePx: Math.min(54, c.fontSizePx + 2),
                    }))
                  }
                  title="تكبير الخط"
                  aria-label="تكبير الخط"
                >
                  <span className="text-xs font-extrabold">أ+</span>
                </button>

                <button
                  type="button"
                  className={`wb-icon-btn ${selectedCard.align === 'right' ? 'is-active' : ''}`}
                  onClick={() => updateCard(selectedCard.id, (c) => ({ ...c, align: 'right' }))}
                  title="محاذاة لليمين"
                  aria-label="محاذاة لليمين"
                >
                  <AlignRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={`wb-icon-btn ${selectedCard.align === 'center' ? 'is-active' : ''}`}
                  onClick={() => updateCard(selectedCard.id, (c) => ({ ...c, align: 'center' }))}
                  title="توسيط"
                  aria-label="توسيط"
                >
                  <AlignCenter className="w-4 h-4" />
                </button>
              </div>

              <span className="wb-inspector-sep" aria-hidden="true" />

              <div className="wb-inspector-section wb-inspector-symbols">
                {WHITEBOARD_QUICK_SYMBOLS.map((sym) => (
                  <button
                    key={sym.label}
                    type="button"
                    className="wb-symbol-btn"
                    onClick={() => handleInsertSymbol(sym.insert)}
                    title={sym.title}
                  >
                    {sym.label}
                  </button>
                ))}
              </div>

              <span className="wb-inspector-sep" aria-hidden="true" />

              <div className="wb-inspector-section">
                <button
                  type="button"
                  className="wb-icon-btn"
                  onClick={() => {
                    const cloned = cloneCardWithOffset(selectedCard);
                    updateActivePage((p) => ({ ...p, cards: [...p.cards, cloned] }), true);
                    setSelectedCardId(cloned.id);
                  }}
                  title="تكرار البطاقة"
                  aria-label="تكرار البطاقة"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className="wb-icon-btn is-danger"
                  onClick={() => deleteCard(selectedCard.id)}
                  title="حذف البطاقة"
                  aria-label="حذف البطاقة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Subtle Empty State Hint */}
          {activePage.cards.length === 0 && activeStrokeCount === 0 && (
            <div className={`wb-empty-hint ${isDarkBoard ? 'is-dark' : ''}`} aria-hidden="true">
              <PenTool className="w-7 h-7 opacity-40" />
              <p className="wb-empty-title">سبورة الشرح التفاعلية جاهزة</p>
              <p className="wb-empty-sub">
                اكتب مباشرة بالقلم، أو أضف بطاقة نص أو آية قرآنية من الأعلى
              </p>
            </div>
          )}

          {/* Draggable, Resizable & Editable Text & Ayah Cards */}
          {activePage.cards.map((card) => {
            const isSelected = selectedCardId === card.id && !isDrawingMode;
            const isEditing = editingCardId === card.id && !isDrawingMode;
            return (
              <div
                key={card.id}
                className={`wb-card is-variant-${card.variant} ${isSelected ? 'is-selected' : ''} ${
                  isEditing ? 'is-editing' : ''
                } ${isDrawingMode ? 'is-draw-passthrough' : ''} ${
                  isDarkBoard ? 'is-on-dark-board' : ''
                }`}
                style={{
                  left: `${card.xPct}%`,
                  top: `${card.yPct}%`,
                  width: `${card.widthPct}%`,
                }}
                onClick={(e) => {
                  if (isDrawingMode) return;
                  e.stopPropagation();
                  if (editingCardId && editingCardId !== card.id) {
                    finishCardEditing();
                  }
                  setSelectedCardId(card.id);
                }}
                onDoubleClick={(e) => {
                  if (isDrawingMode) return;
                  e.stopPropagation();
                  beginCardEditing(card.id);
                }}
              >
                {!isDrawingMode && (
                  <div
                    className="wb-card-drag-bar"
                    onPointerDown={(e) => handleCardDragStart(e, card)}
                    title="اسحب لتحريك البطاقة"
                  >
                    <GripHorizontal className="w-3.5 h-3.5 opacity-75" />
                    <span className="wb-card-drag-label">
                      {isEditing ? 'تعديل النص' : 'اسحب للتحريك · نقرتان للتعديل'}
                    </span>
                  </div>
                )}

                {isEditing ? (
                  <textarea
                    autoFocus
                    className={`wb-card-textarea text-${card.align}`}
                    style={{ '--wb-card-fs-num': String(card.fontSizePx) } as React.CSSProperties}
                    value={card.text}
                    rows={Math.max(2, card.text.split('\n').length)}
                    onChange={(e) =>
                      updateCard(card.id, (c) => ({ ...c, text: e.target.value }), false)
                    }
                    onBlur={finishCardEditing}
                  />
                ) : (
                  <div
                    className={`wb-card-body text-${card.align}`}
                    style={{ '--wb-card-fs-num': String(card.fontSizePx) } as React.CSSProperties}
                  >
                    {card.text}
                  </div>
                )}

                {isSelected && !isEditing && (
                  <div
                    className="wb-card-resize-handle"
                    data-annotation-ui="true"
                    onPointerDown={(e) => handleCardResizeStart(e, card)}
                    title="اسحب لتغيير عرض البطاقة"
                    aria-label="تغيير عرض البطاقة"
                  />
                )}
              </div>
            );
          })}

          {/* Bounded PencilKit High-DPI Drawing Surface */}
          <AnnotationSurface
            surfaceId={activeSurfaceId}
            isActive={isActive}
            ariaLabel={`طبقة الرسم والكتابة على ${activePage.title}`}
          />
        </div>

        {/* Bottom Pages Strip */}
        {wbState.pages.length > 1 && (
          <div
            className="wb-pages-strip"
            role="tablist"
            aria-label="صفحات السبورة"
            data-annotation-ui="true"
          >
            {wbState.pages.map((page, idx) => (
              <button
                key={page.id}
                type="button"
                role="tab"
                aria-selected={page.id === activePage.id}
                className={`wb-page-pill ${page.id === activePage.id ? 'is-active' : ''}`}
                onClick={() => handleSelectPage(page.id)}
              >
                <span>{page.title || `لوحة ${toArabicDigits(idx + 1)}`}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <WhiteboardAyahPickerModal
        isOpen={ayahPickerOpen}
        onClose={() => setAyahPickerOpen(false)}
        onInsertAyahCard={(formattedText) => {
          handleAddCard('ayah', formattedText, false);
        }}
      />
    </main>
  );
};

export default WhiteboardProgram;
