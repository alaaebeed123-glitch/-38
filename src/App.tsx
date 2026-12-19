import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Home } from 'lucide-react';
import { SafaraTypographyLogo } from './components/SafaraTypographyLogo';
import { HeaderSectionsDropdown, type PlatformSectionItem } from './components/HeaderSectionsDropdown';
import { SilkWaveBackground } from './components/SilkWaveBackground';
import {
  AnnotationProvider,
  AnnotationToolCursor,
  FloatingAnnotationPalette,
  GlobalAnnotationLayer,
  OpticalLaserLayer,
  useAnnotationActions,
} from './components/annotation';
import { PROGRAM_CATALOG } from './data/programCatalog';
import { ProgramEmblem } from './components/ProgramEmblem';
import { HomeGateway } from './components/home/HomeGateway';
import type { ReadingInitialTarget } from './components/reading/ReadingProgram';
import type { BookNavigationTarget } from './components/books/BooksProgram';
import { ReadingUnitsDropdown } from './components/reading/ReadingUnitsDropdown';
import { getReadingUnitById } from './data/platformCurriculum';
import { prefetchAllProgramsOnIdle, prefetchProgram } from './utils/programPrefetch';
import { TajweedTopicDropdown } from './components/tajweed/TajweedTopicDropdown';
import type { TajweedTabId } from './components/tajweed/tajweedConfig';
import type { StudentNavigationRequest } from './components/students/StudentsProgram';
import { playTabSwitch } from './utils/feedbackEffects';
import { ProgramErrorBoundary } from './components/ProgramErrorBoundary';
import ReadingProgram from './components/reading/ReadingProgram';
import MushafView from './components/mushaf/MushafView';
import TajweedProgram from './components/tajweed/TajweedProgram';
import BooksProgram from './components/books/BooksProgram';
import WhiteboardProgram from './components/whiteboard/WhiteboardProgram';
import ReportsProgram from './components/reports/ReportsProgram';
import StudentsProgram from './components/students/StudentsProgram';
import ScheduleProgram from './components/schedule/ScheduleProgram';
import GamesProgram from './components/games/GamesProgram';

export type AppView =
  | 'home'
  | 'mushaf'
  | 'tajweed'
  | 'reading'
  | 'books'
  | 'whiteboard'
  | 'students'
  | 'schedule'
  | 'reports'
  | 'games';

const VIEW_PATHS: Record<AppView, string> = {
  home: '/',
  mushaf: '/mushaf',
  tajweed: '/tajweed',
  reading: '/reading',
  books: '/books',
  whiteboard: '/whiteboard',
  students: '/students',
  schedule: '/schedule',
  reports: '/reports',
  games: '/games',
};

const PROGRAM_SECTIONS: PlatformSectionItem[] = PROGRAM_CATALOG.map((item) => ({
  id: item.id,
  category: item.category,
  domId: item.navDomId,
  label: item.navLabel,
  keywords: item.keywords,
  icon: item.icon,
}));

function getViewFromPathname(pathname: string): AppView {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/mushaf') return 'mushaf';
  if (normalized === '/tajweed') return 'tajweed';
  if (normalized === '/reading' || normalized === '/noor-bayan') return 'reading';
  if (normalized === '/books') return 'books';
  if (normalized === '/whiteboard') return 'whiteboard';
  if (normalized === '/games') return 'games';
  if (normalized === '/students') return 'students';
  if (normalized === '/schedule') return 'schedule';
  if (normalized === '/reports') return 'reports';
  return 'home';
}

const BACKGROUND_PREMOUNT_ORDER: ReadonlyArray<Exclude<AppView, 'home'>> = [
  'reading',
  'mushaf',
  'tajweed',
  'whiteboard',
  'books',
  'games',
  'students',
  'schedule',
  'reports',
];

const TAJWEED_TOPIC_STORAGE_KEY = 'talakah_tajweed_topic_v2';
const TAJWEED_TAB_STORAGE_KEY = 'talakah_tajweed_tab_v2';
const READING_UNIT_STORAGE_KEY = 'talakah_reading_unit_v2';
const VALID_TAJWEED_TOPICS = new Set(['lathawiya', 'noon_meem', 'qalqalah', 'noon_sakinah']);
const VALID_TAJWEED_TABS = new Set<TajweedTabId>(['explain', 'letters', 'words', 'audio', 'apply']);

function loadSavedString(key: string, fallback: string, validSet?: Set<string>): string {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw && (!validSet || validSet.has(raw))) return raw;
  } catch {
    // Ignore storage issues
  }
  return fallback;
}

function AppContent() {
  const { setPaletteOpen, setActiveTool } = useAnnotationActions();

  const [appView, setAppView] = useState<AppView>(() =>
    typeof window !== 'undefined' ? getViewFromPathname(window.location.pathname) : 'home'
  );
  const [currentTopic, setCurrentTopic] = useState(() =>
    loadSavedString(TAJWEED_TOPIC_STORAGE_KEY, 'lathawiya', VALID_TAJWEED_TOPICS)
  );
  const [tajweedActiveTab, setTajweedActiveTab] = useState<TajweedTabId>(() => {
    const saved = loadSavedString(
      TAJWEED_TAB_STORAGE_KEY,
      'explain',
      VALID_TAJWEED_TABS as Set<string>
    ) as TajweedTabId;
    return currentTopic === 'noon_sakinah' && saved === 'audio' ? 'words' : saved;
  });
  const [currentReadingUnitId, setCurrentReadingUnitId] = useState(() =>
    loadSavedString(READING_UNIT_STORAGE_KEY, 'fatha')
  );
  const [currentReadingSubTab, setCurrentReadingSubTab] = useState('words');
  const [currentReadingFilter, setCurrentReadingFilter] = useState('');
  const [readingDeepLink, setReadingDeepLink] = useState<ReadingInitialTarget | null>(null);
  const [bookDeepLink, setBookDeepLink] = useState<BookNavigationTarget | null>(null);
  const [mushafPresentationMode, setMushafPresentationMode] = useState(false);
  const [homeResetSeq, setHomeResetSeq] = useState(0);
  const [mountedViews, setMountedViews] = useState<Partial<Record<AppView, boolean>>>(() => ({
    [appView]: true,
  }));

  const autoOpenedPaletteRef = useRef(false);
  const readingTargetSeqRef = useRef(1);
  const bookTargetSeqRef = useRef(1);

  const markViewMounted = useCallback((view: AppView) => {
    if (view === 'home') return;
    setMountedViews((prev) => (prev[view] ? prev : { ...prev, [view]: true }));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(TAJWEED_TOPIC_STORAGE_KEY, currentTopic);
    } catch {
      // Ignore storage issues
    }
  }, [currentTopic]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TAJWEED_TAB_STORAGE_KEY, tajweedActiveTab);
    } catch {
      // Ignore storage issues
    }
  }, [tajweedActiveTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem(READING_UNIT_STORAGE_KEY, currentReadingUnitId);
    } catch {
      // Ignore storage issues
    }
  }, [currentReadingUnitId]);

  useEffect(() => {
    if (appView !== 'home') {
      markViewMounted(appView);
    }
  }, [appView, markViewMounted]);

  // Global Pure-GPU Compositing Mode during touchpad pinch-zoom, panning, browser Ctrl+ zoom, or OS DPI scaling
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const docEl = document.documentElement;
    const vv = window.visualViewport;
    let idleTimer: number | null = null;
    let lastScale = vv?.scale ?? 1;
    let lastOx = vv?.offsetLeft ?? 0;
    let lastOy = vv?.offsetTop ?? 0;
    let lastVvW = vv?.width ?? window.innerWidth;
    let lastVvH = vv?.height ?? window.innerHeight;
    let lastWinW = docEl.clientWidth || window.innerWidth;
    let lastWinH = docEl.clientHeight || window.innerHeight;
    let lastDpr = window.devicePixelRatio || 1;
    let lastZoomed = lastScale > 1.02;

    if (lastZoomed) {
      docEl.classList.add('is-vv-zoomed');
    }

    const triggerZoomingMode = () => {
      docEl.classList.add('is-vv-zooming');
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }
      idleTimer = window.setTimeout(() => {
        idleTimer = null;
        docEl.classList.remove('is-vv-zooming');
      }, 220);
    };

    const handleViewportChange = () => {
      const nextScale = vv?.scale ?? 1;
      const nextOx = vv?.offsetLeft ?? 0;
      const nextOy = vv?.offsetTop ?? 0;
      const nextVvW = vv?.width ?? window.innerWidth;
      const nextVvH = vv?.height ?? window.innerHeight;
      const nextWinW = docEl.clientWidth || window.innerWidth;
      const nextWinH = docEl.clientHeight || window.innerHeight;
      const nextDpr = window.devicePixelRatio || 1;
      const nextZoomed = nextScale > 1.02;

      if (nextZoomed !== lastZoomed) {
        lastZoomed = nextZoomed;
        docEl.classList.toggle('is-vv-zoomed', nextZoomed);
        window.dispatchEvent(new CustomEvent('safara:vv-state', { detail: { zoomed: nextZoomed } }));
      }

      const changed =
        Math.abs(nextScale - lastScale) > 0.002 ||
        Math.abs(nextOx - lastOx) > 0.5 ||
        Math.abs(nextOy - lastOy) > 0.5 ||
        Math.abs(nextVvW - lastVvW) > 1 ||
        Math.abs(nextVvH - lastVvH) > 1 ||
        Math.abs(nextWinW - lastWinW) > 1 ||
        Math.abs(nextWinH - lastWinH) > 1 ||
        Math.abs(nextDpr - lastDpr) > 0.01;

      lastScale = nextScale;
      lastOx = nextOx;
      lastOy = nextOy;
      lastVvW = nextVvW;
      lastVvH = nextVvH;
      lastWinW = nextWinW;
      lastWinH = nextWinH;
      lastDpr = nextDpr;

      if (changed) {
        triggerZoomingMode();
      }
    };

    vv?.addEventListener('resize', handleViewportChange, { passive: true });
    vv?.addEventListener('scroll', handleViewportChange, { passive: true });
    window.addEventListener('resize', handleViewportChange, { passive: true });

    return () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }
      docEl.classList.remove('is-vv-zooming', 'is-vv-zoomed');
      vv?.removeEventListener('resize', handleViewportChange);
      vv?.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, []);

  // Idle-prefetch Mushaf dataset & Reading assets progressively once mounted
  useEffect(() => prefetchAllProgramsOnIdle(), []);

  // Pre-mount platform programs sequentially on idle frames so switching to any program is instantaneous
  // while keeping inactive programs hidden via display:none (zero GPU layers or background work during screen share).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let index = 0;
    let timerId: number | null = null;
    let idleId: number | null = null;

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const scheduleNext = (delayMs: number, immediateFirst = false) => {
      if (cancelled || index >= BACKGROUND_PREMOUNT_ORDER.length) return;
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const runStep = () => {
          if (cancelled || index >= BACKGROUND_PREMOUNT_ORDER.length) return;
          const view = BACKGROUND_PREMOUNT_ORDER[index++];
          setMountedViews((prev) => (prev[view] ? prev : { ...prev, [view]: true }));
          if (index < BACKGROUND_PREMOUNT_ORDER.length) {
            scheduleNext(85);
          }
        };
        if (!immediateFirst && typeof w.requestIdleCallback === 'function') {
          idleId = w.requestIdleCallback(runStep, { timeout: 140 });
        } else {
          runStep();
        }
      }, delayMs);
    };

    const rafId = window.requestAnimationFrame(() => {
      scheduleNext(20, true);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleId);
      }
    };
  }, []);

  const navigateView = (
    nextView: AppView,
    tajweedTopic?: string,
    options?: {
      tajweedTab?: TajweedTabId;
      readingTarget?: {
        mainCat: string;
        subTab: string;
        filterType?: string;
        bookCat?: string;
        pageNum?: number;
        itemText?: string;
        itemIndex?: number;
        isSentence?: boolean;
        studentKey?: string;
      };
      bookTarget?: { bookId: string; pageNum?: number };
    }
  ) => {
    if (tajweedTopic) {
      setCurrentTopic(tajweedTopic);
      const nextTab = options?.tajweedTab ?? 'explain';
      setTajweedActiveTab(
        tajweedTopic === 'noon_sakinah' && nextTab === 'audio' ? 'words' : nextTab
      );
    } else if (options?.tajweedTab) {
      setTajweedActiveTab(
        currentTopic === 'noon_sakinah' && options.tajweedTab === 'audio'
          ? 'words'
          : options.tajweedTab
      );
    }
    if (options?.readingTarget) {
      readingTargetSeqRef.current += 1;
      setCurrentReadingUnitId(getReadingUnitById(options.readingTarget.mainCat).id);
      setCurrentReadingSubTab(options.readingTarget.subTab);
      setCurrentReadingFilter(options.readingTarget.filterType || '');
      setReadingDeepLink({
        mainCat: options.readingTarget.mainCat,
        subTab: options.readingTarget.subTab,
        filterType: options.readingTarget.filterType,
        bookCat: options.readingTarget.bookCat,
        pageNum: options.readingTarget.pageNum,
        itemText: options.readingTarget.itemText,
        itemIndex: options.readingTarget.itemIndex,
        isSentence: options.readingTarget.isSentence,
        studentKey: options.readingTarget.studentKey,
        seq: readingTargetSeqRef.current,
      });
    }
    if (options?.bookTarget) {
      bookTargetSeqRef.current += 1;
      setBookDeepLink({
        bookId: options.bookTarget.bookId,
        pageNum: options.bookTarget.pageNum,
        seq: bookTargetSeqRef.current,
      });
    }
    if (nextView === 'home') {
      setHomeResetSeq((prev) => prev + 1);
    }
    if (nextView === appView) return;
    if (nextView !== 'mushaf') {
      setMushafPresentationMode(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    playTabSwitch();
    setAppView(nextView);
    if (typeof window !== 'undefined') {
      const targetPath = VIEW_PATHS[nextView];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ view: nextView }, '', targetPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleNavigateFromStudent = (req: StudentNavigationRequest) => {
    navigateView(req.view, req.tajweedTopic, {
      tajweedTab: req.tajweedTab,
      readingTarget: req.readingTarget,
      bookTarget: req.bookTarget,
    });
  };

  // Handle browser back/forward history
  useEffect(() => {
    function handlePopState() {
      const viewFromUrl = getViewFromPathname(window.location.pathname);
      if (viewFromUrl !== 'mushaf') {
        setMushafPresentationMode(false);
      }
      setAppView(viewFromUrl);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const toggleMushafPresentation = () => {
    setMushafPresentationMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  };

  useEffect(() => {
    if (!mushafPresentationMode) return;
    let enteredNativeFullscreen = !!document.fullscreenElement;
    function onFsChange() {
      if (document.fullscreenElement) {
        enteredNativeFullscreen = true;
      } else if (enteredNativeFullscreen) {
        setMushafPresentationMode(false);
      }
    }
    function onEscPresentation(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMushafPresentationMode(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    }
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onEscPresentation);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onEscPresentation);
    };
  }, [mushafPresentationMode]);

  const isAnnotationSupportedView =
    appView !== 'home' &&
    appView !== 'students' &&
    appView !== 'schedule' &&
    appView !== 'reports' &&
    appView !== 'games';

  // Disable drawing & laser tools on Home/Students/Reports & auto-open pen palette on first supported program entry
  useEffect(() => {
    if (!isAnnotationSupportedView) {
      setActiveTool('cursor');
    } else if (!autoOpenedPaletteRef.current) {
      autoOpenedPaletteRef.current = true;
      setPaletteOpen(true);
    }
  }, [isAnnotationSupportedView, setActiveTool, setPaletteOpen]);

  return (
    <>
      <SilkWaveBackground />
      <div
        className={`app ${appView === 'mushaf' && mushafPresentationMode ? 'is-mushaf-presentation' : ''}`.trim()}
      >
        {/* Global Academy Header */}
        <header id="main-header" className="main-app-header">
          <div className="header-standalone-logo" id="header-brand-logo">
            <button
              type="button"
              className="header-logo-home-btn"
              onClick={() => navigateView('home')}
              aria-label="العودة إلى الشاشة الرئيسية"
            >
              <SafaraTypographyLogo size="md" showTagline={false} />
            </button>
          </div>

          {(() => {
            const centerHeaderTitles: Partial<
              Record<
                typeof appView,
                { podId: string; areaId: string; title: string; extraClass: string }
              >
            > = {
              mushaf: {
                podId: 'mushaf-hero-pod',
                areaId: 'mushaf-main-heading-area',
                title: 'المصحف الشريف',
                extraClass: 'is-mushaf-pod',
              },
              books: {
                podId: 'books-hero-pod',
                areaId: 'books-main-heading-area',
                title: 'المكتبة والكتب',
                extraClass: 'is-books-pod',
              },
              whiteboard: {
                podId: 'whiteboard-hero-pod',
                areaId: 'whiteboard-main-heading-area',
                title: 'السبورة التفاعلية',
                extraClass: '',
              },
              students: {
                podId: 'students-hero-pod',
                areaId: 'students-main-heading-area',
                title: 'ملفات الطلاب',
                extraClass: 'is-students-pod',
              },
              schedule: {
                podId: 'schedule-hero-pod',
                areaId: 'schedule-main-heading-area',
                title: 'الجدول الأسبوعي',
                extraClass: 'is-schedule-pod',
              },
              reports: {
                podId: 'reports-hero-pod',
                areaId: 'reports-main-heading-area',
                title: 'تقارير المتابعة',
                extraClass: 'is-reports-pod',
              },
              games: {
                podId: 'games-hero-pod',
                areaId: 'games-main-heading-area',
                title: 'الألعاب التعليمية',
                extraClass: 'is-games-pod',
              },
            };
            const headerMeta = centerHeaderTitles[appView];
            if (!headerMeta) return null;
            return (
              <div
                className={`unified-hero-pod is-header-center-title ${headerMeta.extraClass}`.trim()}
                id={headerMeta.podId}
              >
                <section className="lesson-hero-title-area" id={headerMeta.areaId}>
                  <div className="header-center-heading-row">
                    {appView !== 'home' && (
                      <ProgramEmblem
                        programId={appView}
                        size={30}
                        className="header-center-program-emblem"
                      />
                    )}
                    <h1 className="lesson-primary-heading">{headerMeta.title}</h1>
                  </div>

                  <div className="lesson-title-deco-line" aria-hidden="true">
                    <span className="deco-line-half"></span>
                    <span className="deco-rosette">✦</span>
                    <span className="deco-line-half deco-line-r"></span>
                  </div>
                </section>
              </div>
            );
          })()}

          {appView !== 'home' && (
            <div className="header-topic-slot" id="header-topic-menu">
              {appView === 'tajweed' && (
                <>
                  <TajweedTopicDropdown
                    currentTopic={currentTopic}
                    onSelectTopic={(topicId) => {
                      setCurrentTopic(topicId);
                      setTajweedActiveTab('explain');
                    }}
                  />
                  <span className="header-slot-divider" aria-hidden="true" />
                </>
              )}

              {appView === 'reading' && (
                <>
                  <ReadingUnitsDropdown
                    currentUnitId={currentReadingUnitId}
                    currentSubTab={currentReadingSubTab}
                    currentFilterType={currentReadingFilter}
                    onSelectUnit={(unitId, defaultSubTab, filterType) => {
                      readingTargetSeqRef.current += 1;
                      setCurrentReadingUnitId(unitId);
                      setCurrentReadingSubTab(defaultSubTab);
                      setCurrentReadingFilter(filterType || '');
                      setReadingDeepLink({
                        mainCat: unitId,
                        subTab: defaultSubTab,
                        filterType,
                        seq: readingTargetSeqRef.current,
                      });
                    }}
                  />
                  <span className="header-slot-divider" aria-hidden="true" />
                </>
              )}

              <nav className="header-nav-actions is-compact" aria-label="التنقل السريع">
                <button
                  type="button"
                  id="nav-home-btn"
                  className="header-nav-btn"
                  onMouseEnter={() => prefetchProgram('home')}
                  onFocus={() => prefetchProgram('home')}
                  onClick={() => navigateView('home')}
                >
                  <Home className="header-nav-icon w-4 h-4" strokeWidth={2.1} aria-hidden="true" />
                  <span className="header-nav-label">الرئيسية</span>
                </button>

                <span className="header-sections-divider" aria-hidden="true" />

                <HeaderSectionsDropdown
                  currentView={appView}
                  sections={PROGRAM_SECTIONS}
                  onSelectView={(view) => navigateView(view)}
                  onPrewarmView={markViewMounted}
                />
              </nav>
            </div>
          )}
        </header>

        {/* Active Academy Program Router (kept alive in display:none after mount for instant zero-flicker switching) */}
        {appView === 'home' && (
          <ProgramErrorBoundary programName="البوابة الرئيسية" resetKey={appView}>
            <HomeGateway
              onNavigate={(view) => navigateView(view)}
              onPrewarmView={markViewMounted}
              resetSignal={homeResetSeq}
            />
          </ProgramErrorBoundary>
        )}

        {mountedViews.mushaf && (
          <div
            className={`app-view-host ${appView === 'mushaf' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'mushaf' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'mushaf'}
          >
            <ProgramErrorBoundary
              programName="المصحف الشريف"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <MushafView
                isActive={appView === 'mushaf'}
                isPresentationMode={mushafPresentationMode}
                onTogglePresentationMode={toggleMushafPresentation}
                onOpenReports={() => navigateView('reports')}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.tajweed && (
          <div
            className={`app-view-host ${appView === 'tajweed' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'tajweed' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'tajweed'}
          >
            <ProgramErrorBoundary
              programName="برنامج التجويد"
              resetKey={`${appView}:${currentTopic}:${tajweedActiveTab}`}
              onGoHome={() => navigateView('home')}
            >
              <TajweedProgram
                isActive={appView === 'tajweed'}
                currentTopic={currentTopic}
                activeTab={tajweedActiveTab}
                onTabChange={setTajweedActiveTab}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.reading && (
          <ProgramErrorBoundary
            programName="التدريب القرائي"
            resetKey={appView}
            onGoHome={() => navigateView('home')}
          >
            <ReadingProgram
              isActive={appView === 'reading'}
              onNavigateView={navigateView}
              onOpenStudentProfile={(studentKey) => {
                try {
                  const raw = window.localStorage.getItem('talakah_students_last_state_v1');
                  const parsed = raw ? JSON.parse(raw) : {};
                  window.localStorage.setItem(
                    'talakah_students_last_state_v1',
                    JSON.stringify({
                      ...parsed,
                      selectedStudentKey: studentKey,
                    })
                  );
                } catch {
                  // Ignore storage issues
                }
                navigateView('students');
              }}
              initialTarget={readingDeepLink}
              onUnitChange={(unitId, subTab, filterType) => {
                setCurrentReadingUnitId(unitId);
                if (subTab) setCurrentReadingSubTab(subTab);
                if (typeof filterType === 'string') setCurrentReadingFilter(filterType);
              }}
            />
          </ProgramErrorBoundary>
        )}

        {mountedViews.books && (
          <div
            className={`app-view-host ${appView === 'books' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'books' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'books'}
          >
            <ProgramErrorBoundary
              programName="المكتبة والكتب"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <BooksProgram
                isActive={appView === 'books'}
                initialTarget={bookDeepLink}
                onOpenReports={() => navigateView('reports')}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.whiteboard && (
          <div
            className={`app-view-host ${appView === 'whiteboard' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'whiteboard' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'whiteboard'}
          >
            <ProgramErrorBoundary
              programName="السبورة التفاعلية"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <WhiteboardProgram
                isActive={appView === 'whiteboard'}
                onOpenReports={() => navigateView('reports')}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.students && (
          <div
            className={`app-view-host ${appView === 'students' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'students' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'students'}
          >
            <ProgramErrorBoundary
              programName="ملفات الطلاب"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <StudentsProgram
                isActive={appView === 'students'}
                onNavigateProgram={handleNavigateFromStudent}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.schedule && (
          <div
            className={`app-view-host ${appView === 'schedule' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'schedule' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'schedule'}
          >
            <ProgramErrorBoundary
              programName="الجدول الأسبوعي"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <ScheduleProgram isActive={appView === 'schedule'} />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.reports && (
          <div
            className={`app-view-host ${appView === 'reports' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'reports' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'reports'}
          >
            <ProgramErrorBoundary
              programName="تقارير الحصص"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <ReportsProgram
                isActive={appView === 'reports'}
                onOpenMushaf={() => navigateView('mushaf')}
                onOpenWhiteboard={() => navigateView('whiteboard')}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.games && (
          <div
            className={`app-view-host ${appView === 'games' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'games' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'games'}
          >
            <ProgramErrorBoundary
              programName="الألعاب التعليمية"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <GamesProgram isActive={appView === 'games'} />
            </ProgramErrorBoundary>
          </div>
        )}

        {/* Global Footer */}
        <footer id="main-footer">
          <div className="footer-content">
            <span>منصة تِلَاوَتِهِ — يَتْلُونَهُ حَقَّ تِلَاوَتِهِ · تعليم قراءة العربية والقرآن والتجويد</span>
            {(appView === 'tajweed' || appView === 'mushaf' || appView === 'books') && (
              <div
                className="footer-keys-hint"
                title={
                  appView === 'mushaf'
                    ? 'يمكنك تقليب صفحات المصحف بالأسهم'
                    : appView === 'books'
                    ? 'يمكنك تقليب صفحات الكتاب بالأسهم'
                    : 'يمكنك التنقل بين المراحل بالأسهم'
                }
              >
                <span className="key-badge">←</span>
                <span className="key-badge">→</span>
                <span>
                  {appView === 'mushaf' || appView === 'books'
                    ? 'للتقليب السريع بين الصفحات'
                    : 'للتنقل السريع بين المراحل'}
                </span>
              </div>
            )}
          </div>
        </footer>

        {isAnnotationSupportedView && (
          <ProgramErrorBoundary programName="طبقة الكتابة" silent resetKey={appView}>
            <GlobalAnnotationLayer />
          </ProgramErrorBoundary>
        )}
      </div>

      {isAnnotationSupportedView && (
        <ProgramErrorBoundary programName="أدوات الشرح" silent resetKey={appView}>
          <OpticalLaserLayer />
          <AnnotationToolCursor />
          <FloatingAnnotationPalette />
        </ProgramErrorBoundary>
      )}
    </>
  );
}

export default function App() {
  return (
    <ProgramErrorBoundary programName="منصة تِلَاوَتِهِ">
      <AnnotationProvider defaultOpen={false}>
        <AppContent />
      </AnnotationProvider>
    </ProgramErrorBoundary>
  );
}
