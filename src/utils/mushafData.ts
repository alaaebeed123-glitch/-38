import type { MushafLineItem, MushafLetterUnit } from '../components/MushafLineRow';

export const TOTAL_MUSHAF_PAGES = 604;

export const DIACRITIC_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640]/;
export const MUSHAF_SYMBOLS = new Set(['\u06DE', '\u06E9']);
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(n: number | string): string {
  return String(n)
    .split('')
    .map((c) => (/[0-9]/.test(c) ? ARABIC_DIGITS[+c] : c))
    .join('');
}

export type MushafPracticeTargetMode = 'letters' | 'noon_meem_shaddah' | 'qalqalah';

const QALQALAH_CHAR_SET = new Set(['ق', 'ط', 'ب', 'ج', 'د']);

export interface TokenizeMushafOptions {
  allowTrailingWaqf?: boolean;
}

export function tokenizeMushafText(
  text: string,
  targetLetters: string[] = [],
  targetMode: MushafPracticeTargetMode = 'letters',
  options?: TokenizeMushafOptions
): MushafLetterUnit[] {
  const units: MushafLetterUnit[] = [];
  for (const ch of text) {
    if (ch === ' ' || ch === '\u00A0' || ch === '\n') {
      units.push({ type: 'space', base: ch === '\n' ? '\n' : ' ', extra: '', isTarget: false });
      continue;
    }
    if (MUSHAF_SYMBOLS.has(ch)) {
      units.push({ type: 'symbol', base: ch, extra: '', isTarget: false });
      continue;
    }
    if (DIACRITIC_RE.test(ch) && units.length && units[units.length - 1].type === 'letter') {
      units[units.length - 1].extra += ch;
      continue;
    }
    units.push({
      type: 'letter',
      base: ch,
      extra: '',
      isTarget:
        targetMode === 'letters'
          ? targetLetters.length > 0 && targetLetters.includes(ch)
          : false,
    });
  }
  if (targetMode === 'noon_meem_shaddah') {
    for (const unit of units) {
      if (unit.type === 'letter') {
        const isNoonOrMeem = unit.base === 'ن' || unit.base === 'م';
        const hasShaddah = unit.extra.includes('\u0651') || unit.base.includes('ّ');
        unit.isTarget = isNoonOrMeem && hasShaddah;
      }
    }
  } else if (targetMode === 'qalqalah') {
    const allowWaqf = options?.allowTrailingWaqf === true;
    const waqfLetterIndices = new Set<number>();

    if (allowWaqf) {
      let lastLetterInSegment = -1;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.type === 'letter') {
          if (u.base === '﴿' || u.base === '﴾') {
            if (lastLetterInSegment !== -1) {
              waqfLetterIndices.add(lastLetterInSegment);
              lastLetterInSegment = -1;
            }
          } else {
            lastLetterInSegment = i;
          }
        } else if (u.type === 'space' && u.base === '\n') {
          if (lastLetterInSegment !== -1) {
            waqfLetterIndices.add(lastLetterInSegment);
            lastLetterInSegment = -1;
          }
        }
      }
      if (lastLetterInSegment !== -1) {
        waqfLetterIndices.add(lastLetterInSegment);
      }
    }

    units.forEach((unit, idx) => {
      if (unit.type !== 'letter') return;
      if (!QALQALAH_CHAR_SET.has(unit.base)) return;
      const hasSukun = unit.extra.includes('\u06E1') || unit.extra.includes('\u0652');
      const isWaqfEnd = allowWaqf && waqfLetterIndices.has(idx);
      unit.isTarget = hasSukun || isWaqfEnd;
    });
  }
  return units;
}

export interface MushafSurahMeta {
  id: number;
  name: string;
  rev: 'مَكِّيَّةٌ' | 'مَدَنِيَّةٌ';
  startPage: number;
  totalAyat: number;
}

export interface MushafTextRun {
  s: number;
  a: number;
  t: string;
  e?: 1;
}

export interface MushafRawRow {
  l: number;
  k: 'b' | 'm' | 't';
  s?: number;
  r?: MushafTextRun[];
}

export interface MushafRawPage {
  j: number;
  rows: MushafRawRow[];
}

export interface MushafDataset {
  surahs: MushafSurahMeta[];
  pages: MushafRawPage[];
}

export type TokenizedMushafRow =
  | {
      kind: 'banner';
      line: number;
      surahMeta: MushafSurahMeta;
    }
  | {
      kind: 'basmalah';
      line: number;
      surahId: number;
    }
  | {
      kind: 'text';
      line: number;
      isCentered: boolean;
      items: MushafLineItem[];
    };

export interface TokenizedMushafPage {
  pageNum: number;
  jozz: number;
  surahNames: string[];
  rows: TokenizedMushafRow[];
}

export const INITIAL_MUSHAF_SURAHS: MushafSurahMeta[] = [
  { id: 1, name: 'الفاتحة', rev: 'مَكِّيَّةٌ', startPage: 1, totalAyat: 7 },
  { id: 94, name: 'الشرح', rev: 'مَكِّيَّةٌ', startPage: 596, totalAyat: 8 },
  { id: 103, name: 'العصر', rev: 'مَكِّيَّةٌ', startPage: 601, totalAyat: 3 },
  { id: 105, name: 'الفيل', rev: 'مَكِّيَّةٌ', startPage: 601, totalAyat: 5 },
  { id: 106, name: 'قريش', rev: 'مَكِّيَّةٌ', startPage: 602, totalAyat: 4 },
  { id: 108, name: 'الكوثر', rev: 'مَكِّيَّةٌ', startPage: 602, totalAyat: 3 },
  { id: 109, name: 'الكافرون', rev: 'مَكِّيَّةٌ', startPage: 603, totalAyat: 6 },
  { id: 110, name: 'النصر', rev: 'مَدَنِيَّةٌ', startPage: 603, totalAyat: 3 },
  { id: 111, name: 'المسد', rev: 'مَكِّيَّةٌ', startPage: 603, totalAyat: 5 },
  { id: 112, name: 'الإخلاص', rev: 'مَكِّيَّةٌ', startPage: 604, totalAyat: 4 },
  { id: 113, name: 'الفلق', rev: 'مَكِّيَّةٌ', startPage: 604, totalAyat: 5 },
  { id: 114, name: 'الناس', rev: 'مَكِّيَّةٌ', startPage: 604, totalAyat: 6 },
];

let sharedCachedMushafDataset: MushafDataset | null = null;
let sharedCachedMushafDatasetPromise: Promise<MushafDataset | null> | null = null;

export function getCachedMushafDataset(): MushafDataset | null {
  return sharedCachedMushafDataset;
}

export function loadMushafDatasetCached(): Promise<MushafDataset | null> {
  if (sharedCachedMushafDataset) return Promise.resolve(sharedCachedMushafDataset);
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!sharedCachedMushafDatasetPromise) {
    sharedCachedMushafDatasetPromise = fetch('/data/mushaf_pages_v18.json')
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error('Failed to load Mushaf dataset'))
      )
      .then((data: MushafDataset) => {
        if (
          data &&
          Array.isArray(data.surahs) &&
          Array.isArray(data.pages) &&
          data.pages.length === TOTAL_MUSHAF_PAGES
        ) {
          sharedCachedMushafDataset = data;
          return data;
        }
        return null;
      })
      .catch(() => {
        sharedCachedMushafDatasetPromise = null;
        return null;
      });
  }
  return sharedCachedMushafDatasetPromise;
}

export function prefetchMushafDataset(): void {
  if (typeof window === 'undefined') return;
  void loadMushafDatasetCached();
}

export interface MushafPageSelectOption {
  pageNum: number;
  label: string;
}

export interface MushafSurahBoundsOption {
  id: number;
  name: string;
  startPage: number;
  endPage: number;
  pageCount: number;
}

export function getRawPageSurahNames(
  rawPage: MushafRawPage | undefined,
  surahMetaMap: ReadonlyMap<number, MushafSurahMeta>
): string[] {
  if (!rawPage) return [];
  const names: string[] = [];
  for (const row of rawPage.rows) {
    if (row.k === 't' && row.r) {
      for (const run of row.r) {
        const meta = surahMetaMap.get(run.s);
        if (meta && !names.includes(meta.name)) {
          names.push(meta.name);
        }
      }
    }
  }
  if (names.length === 0) {
    for (const row of rawPage.rows) {
      if (row.s) {
        const meta = surahMetaMap.get(row.s);
        if (meta && !names.includes(meta.name)) {
          names.push(meta.name);
        }
      }
    }
  }
  return names;
}

const fallbackPageSelectOptions: MushafPageSelectOption[] = Array.from(
  { length: TOTAL_MUSHAF_PAGES },
  (_, idx) => ({
    pageNum: idx + 1,
    label: `صفحة ${toArabicDigits(idx + 1)}`,
  })
);

const pageSelectOptionsCache = new WeakMap<MushafDataset, MushafPageSelectOption[]>();
const surahExportDataCache = new WeakMap<
  MushafDataset,
  { options: MushafSurahBoundsOption[]; byId: Map<number, MushafSurahBoundsOption> }
>();
const surahMetaMapCache = new WeakMap<MushafDataset, Map<number, MushafSurahMeta>>();

export function getCachedSurahMetaMap(dataset: MushafDataset): Map<number, MushafSurahMeta> {
  const cached = surahMetaMapCache.get(dataset);
  if (cached) return cached;
  const map = new Map<number, MushafSurahMeta>();
  for (const s of dataset.surahs) {
    map.set(s.id, s);
  }
  surahMetaMapCache.set(dataset, map);
  return map;
}

export function getCachedPageSelectOptions(
  dataset: MushafDataset | null
): MushafPageSelectOption[] {
  if (!dataset) return fallbackPageSelectOptions;
  const cached = pageSelectOptionsCache.get(dataset);
  if (cached) return cached;

  const surahMetaMap = getCachedSurahMetaMap(dataset);
  const opts: MushafPageSelectOption[] = new Array(TOTAL_MUSHAF_PAGES);
  for (let idx = 0; idx < TOTAL_MUSHAF_PAGES; idx++) {
    const pNum = idx + 1;
    const pSurah = getRawPageSurahNames(dataset.pages[idx], surahMetaMap)[0];
    opts[idx] = {
      pageNum: pNum,
      label: `صفحة ${toArabicDigits(pNum)}${pSurah ? ` (${pSurah})` : ''}`,
    };
  }
  pageSelectOptionsCache.set(dataset, opts);
  return opts;
}

export function getCachedSurahExportData(
  dataset: MushafDataset | null,
  fallbackSurahs: MushafSurahMeta[] = INITIAL_MUSHAF_SURAHS
): { options: MushafSurahBoundsOption[]; byId: Map<number, MushafSurahBoundsOption> } {
  if (dataset) {
    const cached = surahExportDataCache.get(dataset);
    if (cached) return cached;

    const bounds = new Map<number, { min: number; max: number }>();
    dataset.pages.forEach((rawPage, idx) => {
      const pageNum = idx + 1;
      for (const row of rawPage.rows) {
        if (row.s) {
          const existing = bounds.get(row.s);
          if (!existing) {
            bounds.set(row.s, { min: pageNum, max: pageNum });
          } else {
            if (pageNum < existing.min) existing.min = pageNum;
            if (pageNum > existing.max) existing.max = pageNum;
          }
        }
        if (row.r) {
          for (const run of row.r) {
            const existing = bounds.get(run.s);
            if (!existing) {
              bounds.set(run.s, { min: pageNum, max: pageNum });
            } else {
              if (pageNum < existing.min) existing.min = pageNum;
              if (pageNum > existing.max) existing.max = pageNum;
            }
          }
        }
      }
    });

    const options = dataset.surahs.map((s) => {
      const b = bounds.get(s.id);
      const startPage = b ? b.min : s.startPage;
      const endPage = b ? b.max : s.startPage;
      return {
        id: s.id,
        name: s.name,
        startPage,
        endPage,
        pageCount: Math.max(1, endPage - startPage + 1),
      };
    });
    const byId = new Map<number, MushafSurahBoundsOption>();
    for (const opt of options) {
      byId.set(opt.id, opt);
    }
    const result = { options, byId };
    surahExportDataCache.set(dataset, result);
    return result;
  }

  const options = fallbackSurahs.map((s) => ({
    id: s.id,
    name: s.name,
    startPage: s.startPage,
    endPage: s.startPage,
    pageCount: 1,
  }));
  const byId = new Map<number, MushafSurahBoundsOption>();
  for (const opt of options) {
    byId.set(opt.id, opt);
  }
  return { options, byId };
}
