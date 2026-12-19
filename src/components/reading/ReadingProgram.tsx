import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useAnnotationActions } from '../annotation';
import {
  getReadingBookPageOption,
  getReadingUnitById,
  resolveActiveReadingTab,
} from '../../data/platformCurriculum';
import { toArabicDigits } from '../../utils/mushafData';
import {
  upsertStudentProfileByName,
  useStudentsDirectory,
} from '../students/studentStore';
import { playTabSwitch } from '../../utils/feedbackEffects';

interface ReadingSubItem {
  id: string;
  label: string;
  active: boolean;
  action: { fn: string; args?: (string | number | boolean)[] };
}

export interface ReadingInitialTarget {
  mainCat: string;
  subTab: string;
  filterType?: string;
  bookCat?: string;
  pageNum?: number;
  itemText?: string;
  itemIndex?: number;
  isSentence?: boolean;
  studentKey?: string;
  seq: number;
}

interface ReadingProgramProps {
  isActive?: boolean;
  onNavigateView: (view: 'home' | 'mushaf' | 'tajweed', tajweedTopic?: string) => void;
  onOpenStudentProfile?: (studentKey: string) => void;
  initialTarget?: ReadingInitialTarget | null;
  onUnitChange?: (unitId: string, subTab?: string, filterType?: string) => void;
}

const ACTIVE_READING_STUDENT_KEY = 'safara_active_reading_student_v1';

const INITIAL_SUB_ITEMS: ReadingSubItem[] = [
  { id: 'fatha-p8', label: 'ص ٨ · التهجي ١', active: true, action: { fn: 'selectBookCategoryAndPage', args: ['fatha_only', 8] } },
  { id: 'fatha-p9', label: 'ص ٩ · التهجي ٢', active: false, action: { fn: 'selectBookCategoryAndPage', args: ['fatha_only', 9] } },
  { id: 'fatha-p10', label: 'ص ١٠ · المقطعية', active: false, action: { fn: 'selectBookCategoryAndPage', args: ['fatha_only', 10] } },
  { id: 'fatha-p11', label: 'ص ١١ · التجميع', active: false, action: { fn: 'selectBookCategoryAndPage', args: ['fatha_only', 11] } },
  { id: 'fatha-p12', label: 'ص ١٢ · الجُمَل', active: false, action: { fn: 'selectBookCategoryAndPage', args: ['fatha_only', 12] } },
];

export const ReadingProgram: React.FC<ReadingProgramProps> = ({
  isActive = true,
  onNavigateView,
  onOpenStudentProfile,
  initialTarget = null,
  onUnitChange,
}) => {
  const { setFallbackSurfaceId } = useAnnotationActions();
  const directory = useStudentsDirectory();

  const [readingIframeHeight, setReadingIframeHeight] = useState(860);
  const [readingClassroomMode, setReadingClassroomMode] = useState(false);
  const [readingReady, setReadingReady] = useState(false);
  const [readingSectionKey, setReadingSectionKey] = useState('fatha:words');
  const [readingMainCat, setReadingMainCat] = useState('fatha');
  const [readingSubTab, setReadingSubTab] = useState('words');
  const [readingBookCat, setReadingBookCat] = useState<string>('fatha_only');
  const [readingPageNum, setReadingPageNum] = useState<number | undefined>(8);
  const [readingSubItems, setReadingSubItems] = useState<ReadingSubItem[]>(INITIAL_SUB_ITEMS);
  const [animateTabPill, setAnimateTabPill] = useState(false);

  const [activeStudentKey, setActiveStudentKey] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(ACTIVE_READING_STUDENT_KEY) || '';
    } catch {
      return '';
    }
  });

  const hostRef = useRef<HTMLDivElement>(null);
  const readingIframeRef = useRef<HTMLIFrameElement>(null);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const syncViewportFnRef = useRef<(() => void) | null>(null);
  const navigateRef = useRef(onNavigateView);
  navigateRef.current = onNavigateView;
  const onOpenStudentProfileRef = useRef(onOpenStudentProfile);
  onOpenStudentProfileRef.current = onOpenStudentProfile;
  const onUnitChangeRef = useRef(onUnitChange);
  onUnitChangeRef.current = onUnitChange;
  const appliedTargetSeqRef = useRef(0);
  const initialTargetRef = useRef(initialTarget);
  initialTargetRef.current = initialTarget;
  const loadFallbackTimerRef = useRef<number | null>(null);

  const [dormantLayout, setDormantLayout] = useState<{ clientWidth: number; top: number }>(() => {
    if (typeof document === 'undefined') {
      return { clientWidth: 1440, top: 72 };
    }
    const headerEl = document.getElementById('main-header');
    const headerBottom = headerEl ? Math.round(headerEl.getBoundingClientRect().bottom + 5) : 72;
    return {
      clientWidth: document.documentElement.clientWidth || window.innerWidth || 1440,
      top: Math.max(56, Math.min(130, headerBottom)),
    };
  });

  const activeStudentEntry = useMemo(
    () => directory.find((entry) => entry.key === activeStudentKey) ?? null,
    [activeStudentKey, directory]
  );
  const activeStudentEntryRef = useRef(activeStudentEntry);
  activeStudentEntryRef.current = activeStudentEntry;

  const readingStateRef = useRef({
    mainCat: readingMainCat,
    subTab: readingSubTab,
    bookCat: readingBookCat,
    pageNum: readingPageNum,
  });
  readingStateRef.current = {
    mainCat: readingMainCat,
    subTab: readingSubTab,
    bookCat: readingBookCat,
    pageNum: readingPageNum,
  };

  useEffect(() => {
    try {
      if (activeStudentKey) {
        window.localStorage.setItem(ACTIVE_READING_STUDENT_KEY, activeStudentKey);
      } else {
        window.localStorage.removeItem(ACTIVE_READING_STUDENT_KEY);
      }
    } catch {
      // Ignore storage issues
    }
  }, [activeStudentKey]);

  // Clear saved student key if deleted from Students directory
  useEffect(() => {
    if (activeStudentKey && directory.length > 0 && !directory.some((e) => e.key === activeStudentKey)) {
      setActiveStudentKey('');
    }
  }, [activeStudentKey, directory]);

  const buildCheckpointPayload = useCallback(
    (entry: typeof activeStudentEntry) => {
      if (!entry) return null;
      const cp = entry.profile.reading;
      return {
        studentName: entry.name,
        mainCat: cp.unitId,
        subTab: cp.subTab,
        bookCat: cp.bookCat,
        pageNum: cp.pageNum,
        itemText: cp.itemText,
        itemIndex: cp.itemIndex,
        isSentence: cp.isSentence,
      };
    },
    []
  );

  // Keep iframe reading bar synced with students directory & active student checkpoint
  useEffect(() => {
    if (!readingReady) return;
    readingIframeRef.current?.contentWindow?.postMessage(
      {
        type: 'safara:setStudentCheckpoint',
        activeStudentKey: activeStudentEntry?.key ?? '',
        studentName: activeStudentEntry?.name ?? '',
        checkpoint: buildCheckpointPayload(activeStudentEntry),
        students: directory.map((entry) => ({
          key: entry.key,
          name: entry.name,
          checkpoint: buildCheckpointPayload(entry),
        })),
      },
      '*'
    );
  }, [activeStudentEntry, buildCheckpointPayload, directory, readingReady]);

  // Sync annotation surface ID to current Reading section only while visible
  useEffect(() => {
    if (!isActive) return;
    setFallbackSurfaceId(`reading:${readingSectionKey}`);
  }, [isActive, readingSectionKey, setFallbackSurfaceId]);

  // Keep body class, inert state, and iframe dormancy synced synchronously before first paint
  useLayoutEffect(() => {
    document.body.classList.toggle('is-reading-classroom', isActive && readingClassroomMode);
    if (hostRef.current) {
      hostRef.current.inert = !isActive;
    }
    try {
      const iframeDocEl = readingIframeRef.current?.contentDocument?.documentElement;
      if (iframeDocEl) {
        iframeDocEl.classList.toggle('safara-dormant', !isActive);
      }
    } catch {
      // Ignore cross-context access issues
    }
    if (!isActive) {
      setAnimateTabPill(false);
    }
    return () => {
      document.body.classList.remove('is-reading-classroom');
    };
  }, [isActive, readingClassroomMode]);

  // Pause reading audio on hide and sync viewport cleanly on return
  useLayoutEffect(() => {
    if (!readingReady) return;
    readingIframeRef.current?.contentWindow?.postMessage(
      { type: 'safara:active', active: isActive },
      '*'
    );
    if (!isActive) {
      setReadingClassroomMode(false);
    } else {
      syncViewportFnRef.current?.();
    }
  }, [isActive, readingReady]);

  // Keep dormant Reading host aligned with exact clientWidth (excluding scrollbar-gutter) and header offset
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncDormantGeometry = () => {
      const nextWidth = document.documentElement.clientWidth || window.innerWidth || 1440;
      const headerEl = document.getElementById('main-header');
      const headerBottom = headerEl ? Math.round(headerEl.getBoundingClientRect().bottom + 5) : 72;
      const nextTop = Math.max(56, Math.min(130, headerBottom));
      setDormantLayout((prev) =>
        prev.clientWidth === nextWidth && Math.abs(prev.top - nextTop) < 2
          ? prev
          : { clientWidth: nextWidth, top: nextTop }
      );
    };
    syncDormantGeometry();
    window.addEventListener('resize', syncDormantGeometry, { passive: true });
    return () => window.removeEventListener('resize', syncDormantGeometry);
  }, [isActive]);

  const saveStudentReadingCheckpoint = useCallback(
    (
      studentName: string,
      payload: {
        mainCat?: string;
        subTab?: string;
        bookCat?: string;
        pageNum?: number;
        pageLabel?: string;
        itemText?: string;
        itemIndex?: number;
        isSentence?: boolean;
      }
    ) => {
      const stateNow = readingStateRef.current;
      const unitId = getReadingUnitById(payload.mainCat || stateNow.mainCat).id;
      const subTab = payload.subTab || stateNow.subTab;
      const pageNum =
        typeof payload.pageNum === 'number' && payload.pageNum > 0
          ? Math.round(payload.pageNum)
          : stateNow.pageNum;
      const bookCat = payload.bookCat || stateNow.bookCat;
      const pageOpt = getReadingBookPageOption(unitId, pageNum);
      const pageLabel =
        payload.pageLabel || pageOpt?.label || (pageNum ? `ص ${toArabicDigits(pageNum)}` : undefined);

      upsertStudentProfileByName(studentName, (cur) => ({
        reading: {
          ...cur.reading,
          unitId,
          subTab,
          bookCat: bookCat || pageOpt?.bookCat,
          pageNum,
          pageLabel,
          itemText: payload.itemText?.trim() ? payload.itemText.trim() : undefined,
          itemIndex:
            typeof payload.itemIndex === 'number' && payload.itemIndex >= 0
              ? payload.itemIndex
              : undefined,
          isSentence: payload.itemText ? Boolean(payload.isSentence) : undefined,
          updatedAt: Date.now(),
        },
      }));
    },
    []
  );

  // Reading program iframe bridge: auto-height, classroom mode, section sync, and cross-program navigation
  useEffect(() => {
    let viewportSyncRaf = 0;
    let vvSyncTimer: number | null = null;
    let lastSentTop = -1;
    let lastSentHeight = -1;

    const flushViewportToIframe = () => {
      viewportSyncRaf = 0;
      if (!isActiveRef.current) return;
      const iframeEl = readingIframeRef.current;
      if (!iframeEl || !iframeEl.contentWindow) return;
      const rect = iframeEl.getBoundingClientRect();
      const vvScale = window.visualViewport?.scale ?? 1;
      const vvHeight = window.visualViewport?.height || window.innerHeight;
      const visibleTop = Math.round(Math.max(0, -rect.top));
      const visibleBottom = Math.min(vvHeight, rect.bottom);
      const visibleHeight = Math.round(Math.max(320, visibleBottom - Math.max(0, rect.top)));
      const minDelta = vvScale > 1.02 ? 32 : 12;
      if (Math.abs(visibleTop - lastSentTop) < minDelta && Math.abs(visibleHeight - lastSentHeight) < minDelta) {
        return;
      }
      lastSentTop = visibleTop;
      lastSentHeight = visibleHeight;
      iframeEl.contentWindow.postMessage(
        {
          type: 'safara:viewport',
          top: visibleTop,
          height: visibleHeight,
        },
        '*'
      );
    };

    const syncViewportToIframe = () => {
      if (!isActiveRef.current) return;
      if (viewportSyncRaf) return;
      viewportSyncRaf = requestAnimationFrame(flushViewportToIframe);
    };
    syncViewportFnRef.current = syncViewportToIframe;

    const scheduleVvViewportSync = () => {
      const vvScale = window.visualViewport?.scale ?? 1;
      if (vvScale > 1.02) {
        if (vvSyncTimer !== null) window.clearTimeout(vvSyncTimer);
        vvSyncTimer = window.setTimeout(() => {
          vvSyncTimer = null;
          syncViewportToIframe();
        }, 180);
      } else {
        syncViewportToIframe();
      }
    };

    const syncSectionMetadata = (data: Record<string, unknown>) => {
      const mainCat = typeof data.mainCat === 'string' && data.mainCat ? data.mainCat : 'fatha';
      const subTab = typeof data.subTab === 'string' && data.subTab ? data.subTab : 'words';
      const filterType = typeof data.filterType === 'string' ? data.filterType : '';
      const unitId = getReadingUnitById(mainCat).id;
      const nextBookCat = typeof data.bookCat === 'string' ? data.bookCat : '';
      const nextPageNum =
        typeof data.pageNum === 'number' && Number.isFinite(data.pageNum) && data.pageNum > 0
          ? Math.round(data.pageNum)
          : undefined;

      setReadingMainCat(mainCat);
      setReadingSubTab(subTab);
      setReadingBookCat(nextBookCat);
      setReadingPageNum(nextPageNum);
      if (isActiveRef.current) {
        onUnitChangeRef.current?.(unitId, subTab, filterType);
      }

      if (typeof data.sectionKey === 'string' && data.sectionKey) {
        setReadingSectionKey(data.sectionKey);
      } else {
        setReadingSectionKey(`${mainCat}:${subTab}`);
      }
      if (Array.isArray(data.subItems)) {
        const nextItems = data.subItems as ReadingSubItem[];
        setReadingSubItems((prev) => {
          if (
            prev.length === nextItems.length &&
            prev.every(
              (item, idx) =>
                item.id === nextItems[idx].id &&
                item.label === nextItems[idx].label &&
                item.active === nextItems[idx].active
            )
          ) {
            return prev;
          }
          return nextItems;
        });
      }
    };

    const handleReadingMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;

      if (data.type === 'safara:ready') {
        if (loadFallbackTimerRef.current !== null) {
          window.clearTimeout(loadFallbackTimerRef.current);
          loadFallbackTimerRef.current = null;
        }
        setReadingReady(true);
        const pendingTarget = initialTargetRef.current;
        if (pendingTarget && appliedTargetSeqRef.current !== pendingTarget.seq) {
          appliedTargetSeqRef.current = pendingTarget.seq;
          if (pendingTarget.studentKey) {
            setActiveStudentKey(pendingTarget.studentKey);
          }
          setReadingMainCat(pendingTarget.mainCat);
          setReadingSubTab(pendingTarget.subTab);
          if (pendingTarget.bookCat) setReadingBookCat(pendingTarget.bookCat);
          if (pendingTarget.pageNum) setReadingPageNum(pendingTarget.pageNum);
          setReadingSectionKey(`${pendingTarget.mainCat}:${pendingTarget.subTab}`);
          onUnitChangeRef.current?.(
            getReadingUnitById(pendingTarget.mainCat).id,
            pendingTarget.subTab,
            pendingTarget.filterType || ''
          );
          readingIframeRef.current?.contentWindow?.postMessage(
            {
              type: 'safara:selectLesson',
              mainCat: pendingTarget.mainCat,
              subTab: pendingTarget.subTab,
              filterType: pendingTarget.filterType,
              bookCat: pendingTarget.bookCat,
              pageNum: pendingTarget.pageNum,
              studentKey: pendingTarget.studentKey || activeStudentEntryRef.current?.key || '',
              studentName: pendingTarget.studentKey || activeStudentEntryRef.current?.name || '',
              studentCheckpoint: pendingTarget.itemText
                ? {
                    studentName:
                      pendingTarget.studentKey || activeStudentEntryRef.current?.name || '',
                    mainCat: pendingTarget.mainCat,
                    subTab: pendingTarget.subTab,
                    bookCat: pendingTarget.bookCat,
                    pageNum: pendingTarget.pageNum,
                    itemText: pendingTarget.itemText,
                    itemIndex: pendingTarget.itemIndex,
                    isSentence: pendingTarget.isSentence,
                  }
                : null,
              scrollToCheckpoint: true,
            },
            '*'
          );
        } else {
          syncSectionMetadata(data);
        }
        syncViewportToIframe();
        readingIframeRef.current?.contentWindow?.postMessage(
          { type: 'safara:vvState', zoomed: (window.visualViewport?.scale ?? 1) > 1.02 },
          '*'
        );
      } else if (data.type === 'safara:readingHeight' && typeof data.height === 'number') {
        const nextHeight = Math.max(580, Math.ceil(data.height));
        setReadingIframeHeight((prev) => (Math.abs(prev - nextHeight) >= 2 ? nextHeight : prev));
        syncViewportToIframe();
      } else if (data.type === 'safara:classroomMode') {
        setReadingClassroomMode(Boolean(data.active));
      } else if (data.type === 'safara:readingSection') {
        if (initialTargetRef.current && appliedTargetSeqRef.current !== initialTargetRef.current.seq) {
          return;
        }
        syncSectionMetadata(data);
      } else if (data.type === 'safara:selectStudent') {
        setActiveStudentKey(typeof data.studentKey === 'string' ? data.studentKey : '');
      } else if (data.type === 'safara:openStudentProfile') {
        const key =
          typeof data.studentKey === 'string'
            ? data.studentKey
            : activeStudentEntryRef.current?.key || '';
        onOpenStudentProfileRef.current?.(key);
      } else if (data.type === 'safara:jumpToStudentCheckpoint') {
        const entry = activeStudentEntryRef.current;
        if (entry) {
          const cp = entry.profile.reading;
          playTabSwitch();
          setReadingMainCat(cp.unitId);
          setReadingSubTab(cp.subTab);
          if (cp.bookCat) setReadingBookCat(cp.bookCat);
          if (cp.pageNum) setReadingPageNum(cp.pageNum);
          setReadingSectionKey(`${cp.unitId}:${cp.subTab}`);
          onUnitChangeRef.current?.(getReadingUnitById(cp.unitId).id);
        }
      } else if (data.type === 'safara:readingPinRequest') {
        const targetStudent = activeStudentEntryRef.current?.name;
        if (!targetStudent) return;
        const itemText = typeof data.itemText === 'string' ? data.itemText.trim() : '';
        const nextPageNum =
          typeof data.pageNum === 'number' && data.pageNum > 0
            ? Math.round(data.pageNum)
            : undefined;
        const nextBookCat = typeof data.bookCat === 'string' ? data.bookCat : undefined;
        const nextPageLabel = typeof data.pageLabel === 'string' ? data.pageLabel : undefined;
        const nextItemIndex =
          typeof data.itemIndex === 'number' && data.itemIndex >= 0
            ? Math.round(data.itemIndex)
            : undefined;
        const nextIsSentence = Boolean(data.isSentence);

        saveStudentReadingCheckpoint(targetStudent, {
          mainCat: typeof data.mainCat === 'string' ? data.mainCat : undefined,
          subTab: typeof data.subTab === 'string' ? data.subTab : undefined,
          bookCat: nextBookCat,
          pageNum: nextPageNum,
          pageLabel: nextPageLabel,
          itemText: itemText || undefined,
          itemIndex: itemText ? nextItemIndex : undefined,
          isSentence: itemText ? nextIsSentence : undefined,
        });
      } else if (
        data.type === 'safara:scrollCardIntoView' &&
        typeof data.offsetTopInIframe === 'number'
      ) {
        if (!isActiveRef.current) return;
        const iframeEl = readingIframeRef.current;
        if (!iframeEl) return;
        const rect = iframeEl.getBoundingClientRect();
        const targetY = Math.max(0, window.scrollY + rect.top + data.offsetTopInIframe - 130);
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      } else if (data.type === 'safara:navigate') {
        if (!isActiveRef.current) return;
        if (data.view === 'home') {
          navigateRef.current('home');
        } else if (data.view === 'mushaf') {
          navigateRef.current('mushaf');
        } else if (data.view === 'tajweed') {
          const topic = typeof data.topic === 'string' && data.topic ? data.topic : undefined;
          navigateRef.current('tajweed', topic);
        }
      }
    };

    const handleVvState = (evt: Event) => {
      const zoomed = Boolean((evt as CustomEvent<{ zoomed?: boolean }>).detail?.zoomed);
      readingIframeRef.current?.contentWindow?.postMessage(
        { type: 'safara:vvState', zoomed },
        '*'
      );
    };

    window.addEventListener('message', handleReadingMessage);
    window.addEventListener('safara:vv-state', handleVvState);
    window.addEventListener('scroll', syncViewportToIframe, { passive: true });
    window.addEventListener('resize', syncViewportToIframe, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleVvViewportSync, { passive: true });
    window.visualViewport?.addEventListener('scroll', scheduleVvViewportSync, { passive: true });
    syncViewportToIframe();

    return () => {
      syncViewportFnRef.current = null;
      if (viewportSyncRaf) cancelAnimationFrame(viewportSyncRaf);
      if (vvSyncTimer !== null) {
        window.clearTimeout(vvSyncTimer);
        vvSyncTimer = null;
      }
      if (loadFallbackTimerRef.current !== null) {
        window.clearTimeout(loadFallbackTimerRef.current);
        loadFallbackTimerRef.current = null;
      }
      window.removeEventListener('message', handleReadingMessage);
      window.removeEventListener('safara:vv-state', handleVvState);
      window.removeEventListener('scroll', syncViewportToIframe);
      window.removeEventListener('resize', syncViewportToIframe);
      window.visualViewport?.removeEventListener('resize', scheduleVvViewportSync);
      window.visualViewport?.removeEventListener('scroll', scheduleVvViewportSync);
    };
  }, [saveStudentReadingCheckpoint]);

  const selectReadingUnitTab = (mainCat: string, subTab: string) => {
    setAnimateTabPill(true);
    setReadingMainCat(mainCat);
    setReadingSubTab(subTab);
    setReadingSectionKey(`${mainCat}:${subTab}`);
    playTabSwitch();
    readingIframeRef.current?.contentWindow?.postMessage(
      { type: 'safara:selectLesson', mainCat, subTab },
      '*'
    );
  };

  useEffect(() => {
    if (!readingReady || !initialTarget) return;
    if (appliedTargetSeqRef.current === initialTarget.seq) return;
    appliedTargetSeqRef.current = initialTarget.seq;
    if (initialTarget.studentKey) {
      setActiveStudentKey(initialTarget.studentKey);
    }
    setReadingMainCat(initialTarget.mainCat);
    setReadingSubTab(initialTarget.subTab);
    if (initialTarget.bookCat) setReadingBookCat(initialTarget.bookCat);
    if (initialTarget.pageNum) setReadingPageNum(initialTarget.pageNum);
    setReadingSectionKey(`${initialTarget.mainCat}:${initialTarget.subTab}`);
    readingIframeRef.current?.contentWindow?.postMessage(
      {
        type: 'safara:selectLesson',
        mainCat: initialTarget.mainCat,
        subTab: initialTarget.subTab,
        filterType: initialTarget.filterType,
        bookCat: initialTarget.bookCat,
        pageNum: initialTarget.pageNum,
        studentKey: initialTarget.studentKey || activeStudentEntryRef.current?.key || '',
        studentName: initialTarget.studentKey || activeStudentEntryRef.current?.name || '',
        studentCheckpoint: initialTarget.itemText
          ? {
              studentName:
                initialTarget.studentKey || activeStudentEntryRef.current?.name || '',
              mainCat: initialTarget.mainCat,
              subTab: initialTarget.subTab,
              bookCat: initialTarget.bookCat,
              pageNum: initialTarget.pageNum,
              itemText: initialTarget.itemText,
              itemIndex: initialTarget.itemIndex,
              isSentence: initialTarget.isSentence,
            }
          : null,
        scrollToCheckpoint: true,
      },
      '*'
    );
  }, [readingReady, initialTarget]);

  const selectReadingSubItem = (action: { fn: string; args?: (string | number | boolean)[] }) => {
    playTabSwitch();
    readingIframeRef.current?.contentWindow?.postMessage(
      { type: 'safara:selectSubItem', action },
      '*'
    );
  };

  const HERO_UNIT_TITLES: Record<string, string> = {
    drill_sukun: 'تدريبات على السكون',
    drill_qamariyya: 'تدريبات اللام القمرية',
    drill_shamsiyya: 'تدريبات اللام الشمسية',
    drill_tanween: 'تدريبات على التنوين',
    drill_shadda: 'تدريبات على الشدة',
    letters: 'الحروف الهجائية',
    huroof: 'مواضع الحروف والمتشابهات',
    madd_waw: 'المد بالواو ومراجعة المدود',
    sukun: 'السكون واللام القمرية',
    tanween: 'التنوين',
    shadda: 'الشدة واللام الشمسية',
    tajweed: 'أحكام التلاوة ورسم المصحف',
  };

  const HERO_TAB_OVERRIDES: Record<string, string> = {
    'مقاطع اللام القمرية وألف الوصل': 'مقاطع القمرية',
    'تراكيب وطلاقة الوصل': 'تراكيب الوصل',
    'مقاطع اللام الشمسية (١٤ حرفاً)': 'مقاطع الشمسية',
    'كلمات وتراكيب اللام الشمسية': 'كلمات الشمسية',
    'كلمات ثلاثية وسطها ساكن': 'كلمات وسطها ساكن',
    'السكون مع الحركات الثلاث': 'مع الحركات الثلاث',
    'كلمات وتدريبات التنوين': 'كلمات التنوين',
    'المتشابهات كتابةً ونطقاً (ص ٧)': 'المتشابهات (ص ٧)',
    'مراجعة المدود والقصص (ص ٣٦–٣٨)': 'مراجعة المدود (ص ٣٦–٣٨)',
    'رسم المصحف والهمزة (ص ٨٩–٩٣)': 'الرسم والهمزة',
  };

  const HERO_SUBITEM_OVERRIDES: Record<string, string> = {
    'كلمات ثلاثية (وسطها ساكن)': 'كلمات وسطها ساكن',
    'تدريب ١ · المقاطع والكلمات': 'المقاطع والكلمات',
    'تدريب ٢–٣ · كلمات وجُمَل': 'كلمات وجُمَل',
    'تدريب ٤–٥ · القرآن ويوم العيد': 'القرآن ويوم العيد',
    'الحركات الثلاث معاً (ـَ ـِ ـُ)': 'الحركات الثلاث (ـَ ـِ ـُ)',
    '٢. تراكيب وطلاقة الوصل': '٢. تراكيب الوصل',
    '١. مقاطع اللام القمرية': '١. مقاطع القمرية',
    'التنوين الثلاثة (شامل)': 'التنوين الثلاثة',
    'أهم تدريبات السكون': 'أهم التدريبات',
    'تدريبات كلمات التنوين': 'كلمات التنوين',
    'شدة + سكون (ـّـْ)': 'شدة + سكون',
    'شدة + شدة (ـّـّ)': 'شدة + شدة',
  };

  const activeReadingUnit = getReadingUnitById(readingMainCat);
  const activeReadingTabKey = resolveActiveReadingTab(activeReadingUnit, readingSubTab);
  const isDrillUnit = activeReadingUnit.id.startsWith('drill_');
  const subItemCount = readingSubItems.length;
  const subtabCols =
    subItemCount <= 1
      ? 1
      : subItemCount === 2
        ? 2
        : subItemCount === 3 || subItemCount === 6
          ? 3
          : subItemCount === 4 || subItemCount === 7 || subItemCount === 8
            ? 4
            : 5;
  const subtabsCaption = isDrillUnit
    ? (readingSubTab === 'generator' ? 'إعدادات التمرين العشوائي' : 'تصفيات التمرين')
    : 'صفحات كتاب نور البيان';
  const heroUnitTitle = HERO_UNIT_TITLES[activeReadingUnit.id] ?? activeReadingUnit.title;
  const formatHeroTabLabel = (label: string) => {
    if (HERO_TAB_OVERRIDES[label]) return HERO_TAB_OVERRIDES[label];
    if (label.startsWith('كتاب نور البيان')) return 'صفحات الكتاب';
    return label.replace(/\s*\(ص\s*[^)]+\)$/, '').trim();
  };
  const formatSubItemLabel = (label: string) => {
    const cleaned = label.replace(/^[🎯⚡🖐️]+\s*/u, '').replace(/^المصدر:\s*/, '').trim();
    return HERO_SUBITEM_OVERRIDES[cleaned] ?? cleaned;
  };

  const dormantWidthCss = `min(1780px, calc(${dormantLayout.clientWidth}px - 2 * var(--body-wide-pad-inline)))`;

  return (
    <div
      ref={hostRef}
      className={`reading-program-host ${isActive ? 'is-active' : 'is-hidden'}`}
      style={
        isActive
          ? undefined
          : readingReady
            ? {
                position: 'fixed',
                top: `${dormantLayout.top}px`,
                left: 0,
                right: 0,
                marginInline: 'auto',
                width: dormantWidthCss,
                overflow: 'hidden',
                opacity: 0,
                willChange: 'opacity',
                transform: 'translateZ(0)',
                pointerEvents: 'none',
                zIndex: -1,
              }
            : {
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                marginInline: 'auto',
                width: dormantWidthCss,
                height: `${readingIframeHeight}px`,
                overflow: 'hidden',
                visibility: 'hidden',
                opacity: 0,
                pointerEvents: 'none',
                zIndex: -1,
              }
      }
      aria-hidden={!isActive}
    >
      {(isActive || readingReady) && !readingClassroomMode && (
        <div className="unified-hero-pod is-reading-pod" id="reading-hero-pod">
          <section className="lesson-hero-title-area" id="reading-main-heading-area">
            <h1 className="lesson-primary-heading">{heroUnitTitle}</h1>

            <div className="lesson-title-deco-line" aria-hidden="true">
              <span className="deco-line-half"></span>
              <span className="deco-rosette">✦</span>
              <span className="deco-line-half deco-line-r"></span>
            </div>
          </section>

          <nav
            className="tabs"
            id="reading-unit-tabs"
            aria-label={isDrillUnit ? 'مسارات التمرين الحالي' : 'دروس الوحدة الحالية'}
          >
            <div
              className={`reading-tabs-track ${isDrillUnit ? 'is-practice-track' : 'is-book-track'}`}
              role="group"
              aria-label={isDrillUnit ? 'التدريبات التفاعلية' : 'كتاب نور البيان'}
            >
              <span
                className={`reading-track-badge ${isDrillUnit ? 'is-practice-badge' : 'is-book-badge'}`}
                aria-hidden="true"
              >
                {isDrillUnit ? 'التدريبات' : 'نور البيان'}
              </span>
              <div className="reading-track-items">
                {activeReadingUnit.tabs.map((tab) => {
                  const isTabActive = activeReadingTabKey === tab.subTab;
                  return (
                    <button
                      key={`${activeReadingUnit.id}:${tab.subTab}`}
                      type="button"
                      className={`tab-btn ${isDrillUnit ? 'is-practice-tab' : 'is-book-tab'} ${isTabActive ? 'active' : ''}`}
                      onClick={() => selectReadingUnitTab(activeReadingUnit.id, tab.subTab)}
                    >
                      {isTabActive &&
                        (animateTabPill ? (
                          <motion.div
                            layoutId="activeReadingTabPill"
                            className="active-tab-highlight-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          />
                        ) : (
                          <div className="active-tab-highlight-pill" />
                        ))}
                      <span className="tab-label-text">{formatHeroTabLabel(tab.label)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>

          {readingSubItems.length > 0 && (
            <div
              className="reading-unit-subtabs"
              id="reading-unit-subtabs"
              data-cols={String(subtabCols)}
              role="tablist"
              aria-label={subtabsCaption}
            >
              {readingSubItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`reading-subtab-btn ${item.active ? 'active' : ''}`}
                  onClick={() => selectReadingSubItem(item.action)}
                >
                  <span>{formatSubItemLabel(item.label)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <main
        id="reading-program-shell"
        className={`reading-program-shell${readingClassroomMode ? ' is-classroom-mode' : ''}`}
        style={readingClassroomMode ? undefined : { height: `${readingIframeHeight}px` }}
        aria-label="منصة التدريب القرائي المنهجي"
      >
        {!readingReady && (
          <div className="reading-program-loader" role="status" aria-live="polite">
            <div className="reading-loader-card">
              <div className="reading-loader-bar">
                <span className="reading-loader-pill" />
                <span className="reading-loader-label">جاري تجهيز برنامج القراءة...</span>
                <span className="reading-loader-pill is-short" />
              </div>
              <div className="reading-loader-grid">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div key={idx} className="reading-loader-cell" />
                ))}
              </div>
            </div>
          </div>
        )}
        <iframe
          ref={readingIframeRef}
          src="/reading-program.html"
          title="تِلَاوَتِهِ — منصة التدريب القرائي المنهجي"
          className={`reading-program-iframe${readingReady ? ' is-ready' : ''}`}
          scrolling={readingClassroomMode ? 'auto' : 'no'}
          tabIndex={isActive ? undefined : -1}
          allow="fullscreen"
          onLoad={() => {
            try {
              const iframeDocEl = readingIframeRef.current?.contentDocument?.documentElement;
              if (iframeDocEl) {
                iframeDocEl.classList.toggle('safara-dormant', !isActiveRef.current);
              }
            } catch {
              // Ignore cross-context access issues
            }
            if (loadFallbackTimerRef.current !== null) {
              window.clearTimeout(loadFallbackTimerRef.current);
            }
            loadFallbackTimerRef.current = window.setTimeout(() => {
              loadFallbackTimerRef.current = null;
              setReadingReady(true);
            }, 450);
          }}
        />
        <div className="reading-laser-capture-shield" aria-hidden="true" />
      </main>
    </div>
  );
};

export default ReadingProgram;
