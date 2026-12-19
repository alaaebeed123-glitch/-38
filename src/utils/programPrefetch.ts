import { prefetchReadingProgram } from '../components/reading/readingPrefetch';
import { loadMushafDatasetCached, prefetchMushafDataset } from './mushafData';

export type PrefetchableAppView =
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

const prefetchedViews = new Set<PrefetchableAppView>();
const prefetchedTajweedTopics = new Set<string>();
let idleQueueStarted = false;

const ARABIC_PREFETCH_SAMPLE = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
let fontsPreloaded = false;

export function preloadAppFonts(): void {
  if (fontsPreloaded || typeof document === 'undefined' || !document.fonts?.load) return;
  fontsPreloaded = true;
  const fontSpecs = [
    '16px "UthmanicHafs"',
    '400 18px "Amiri"',
    '700 18px "Amiri"',
    '400 18px "Amiri Quran"',
    '400 16px "Scheherazade New"',
    '700 16px "Lemonada"',
    '400 16px "IBM Plex Sans Arabic"',
    '700 16px "IBM Plex Sans Arabic"',
    '700 16px "Reem Kufi"',
    '700 16px "Kufam"',
    '700 16px "Tajawal"',
    '700 16px "Baloo Bhaijaan 2"',
    '400 16px "Cairo"',
    '500 16px "Cairo"',
    '600 16px "Cairo"',
  ];
  for (const spec of fontSpecs) {
    void document.fonts.load(spec, ARABIC_PREFETCH_SAMPLE).catch(() => undefined);
  }
}

export function prefetchProgram(view: PrefetchableAppView): void {
  if (typeof window === 'undefined' || view === 'home') return;
  if (prefetchedViews.has(view)) return;
  prefetchedViews.add(view);
  preloadAppFonts();

  switch (view) {
    case 'mushaf':
    case 'tajweed':
    case 'whiteboard':
      void loadMushafDatasetCached();
      prefetchMushafDataset();
      break;
    case 'reading':
      prefetchReadingProgram();
      break;
    default:
      break;
  }
}

export function prefetchTajweedTopic(topicId: string): void {
  if (typeof window === 'undefined') return;
  if (prefetchedTajweedTopics.has(topicId)) return;
  prefetchedTajweedTopics.add(topicId);
  preloadAppFonts();
  if (topicId === 'lathawiya') {
    void loadMushafDatasetCached();
    prefetchMushafDataset();
  }
}

export function prefetchAllProgramsOnIdle(): () => void {
  if (typeof window === 'undefined' || idleQueueStarted) {
    return () => {};
  }
  idleQueueStarted = true;
  preloadAppFonts();

  const primaryViews: PrefetchableAppView[] = ['mushaf', 'reading', 'tajweed'];
  const secondaryViews: PrefetchableAppView[] = [
    'books',
    'whiteboard',
    'students',
    'schedule',
    'reports',
    'games',
  ];

  let cancelled = false;
  let rafId = 0;
  let timerId: number | null = null;
  let idleId: number | null = null;

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  const runSecondary = () => {
    if (cancelled) return;
    for (const view of secondaryViews) {
      prefetchProgram(view);
    }
  };

  rafId = window.requestAnimationFrame(() => {
    if (cancelled) return;
    for (const view of primaryViews) {
      prefetchProgram(view);
    }
    if (typeof w.requestIdleCallback === 'function') {
      idleId = w.requestIdleCallback(runSecondary, { timeout: 220 });
    } else {
      timerId = window.setTimeout(runSecondary, 50);
    }
  });

  return () => {
    cancelled = true;
    idleQueueStarted = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    if (timerId !== null) window.clearTimeout(timerId);
    if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
      w.cancelIdleCallback(idleId);
    }
  };
}
