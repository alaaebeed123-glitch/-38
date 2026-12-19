import { useSyncExternalStore } from 'react';
import { READING_UNITS } from '../../data/platformCurriculum';
import { TAJWEED_TOPICS } from '../tajweed/tajweedConfig';

export type ReportMistakeCategory = 'memorization' | 'recitation' | 'tajweed';

export type ReportOverallRating = 'excellent' | 'very_good' | 'good' | 'needs_focus';

export type ReportSkillKey = 'hifz' | 'recitation' | 'tajweed' | 'focus';

export type ReportAyahContextMode =
  | 'before_and_after'
  | 'before_only'
  | 'after_only'
  | 'target_only';

export interface CapturedAyahMistake {
  id: string;
  surahId: number;
  surahName: string;
  ayahNum: number;
  pageNum: number;
  ayahText: string;
  contextMode?: ReportAyahContextMode;
  prevAyahNum?: number;
  prevPageNum?: number;
  prevAyahText?: string;
  prevInImage?: boolean;
  prevImageDataUrl?: string;
  nextAyahNum?: number;
  nextPageNum?: number;
  nextAyahText?: string;
  nextInImage?: boolean;
  nextImageDataUrl?: string;
  imageDataUrl: string;
  imageAspectRatio: number;
  category: ReportMistakeCategory;
  note: string;
  capturedAt: number;
}

export interface SurahMistakesGroup {
  surahId: number;
  surahName: string;
  mistakes: CapturedAyahMistake[];
}

export interface WhiteboardReportAttachment {
  id: string;
  title: string;
  imageDataUrl: string;
  imageAspectRatio: number;
  note: string;
  capturedAt: number;
}

export interface SessionReportData {
  id: string;
  studentName: string;
  teacherName: string;
  academyTitle: string;
  sessionDate: string;
  surahSummary: string;
  overallRating: ReportOverallRating;
  skillRatings: Partial<Record<ReportSkillKey, number>>;
  newHifzToday: string;
  reviewToday: string;
  tajweedLesson: string;
  readingLesson: string;
  nextHifz: string;
  nextReview: string;
  teacherNote: string;
  mistakes: CapturedAyahMistake[];
  whiteboardAttachments: WhiteboardReportAttachment[];
  updatedAt: number;
}

export interface PendingMushafJump {
  pageNum: number;
  surahId: number;
  ayahNum: number;
  seq: number;
}

export interface ReportStoreSnapshot {
  draft: SessionReportData;
  history: SessionReportData[];
  pendingMushafJump: PendingMushafJump | null;
  ayahContextMode: ReportAyahContextMode;
}

export const REPORT_AYAH_CONTEXT_ORDER: readonly ReportAyahContextMode[] = [
  'target_only',
  'before_only',
  'after_only',
  'before_and_after',
];

export const REPORT_AYAH_CONTEXT_LABELS: Record<ReportAyahContextMode, string> = {
  target_only: 'الآية فقط',
  before_only: 'مع قبلها',
  after_only: 'مع بعدها',
  before_and_after: 'قبلها وبعدها',
};

export const MISTAKE_CATEGORY_LABELS: Record<ReportMistakeCategory, string> = {
  memorization: 'خطأ حفظ',
  recitation: 'خطأ تلاوة وتشكيل',
  tajweed: 'ملاحظة تجويد',
};

export const RATING_LABELS: Record<ReportOverallRating, string> = {
  excellent: 'ممتاز',
  very_good: 'جيد جداً',
  good: 'جيد',
  needs_focus: 'يحتاج تركيز',
};

export const REPORT_SKILL_ORDER: readonly ReportSkillKey[] = [
  'hifz',
  'recitation',
  'tajweed',
  'focus',
];

export const REPORT_SKILL_LABELS: Record<ReportSkillKey, string> = {
  hifz: 'الحفظ والاستظهار',
  recitation: 'التلاوة والتشكيل',
  tajweed: 'التجويد والأحكام',
  focus: 'الالتزام والتركيز',
};

export const QUICK_TEACHER_NOTES: readonly string[] = [
  'يرجى سماع المقطع من المصحف المعلم ٥ مرات قبل الحصة القادمة.',
  'التركيز على مواضع التشكيل والملاحظات الملوّنة أثناء المراجعة.',
  'أداء متميز وتلاوة متقنة اليوم، بارك الله فيكم وزادكم توفيقاً.',
  'تخصيص ١٠ دقائق يومياً لمراجعة الماضي القريب مع النظر في المصحف.',
  'الانتباه لإخراج طرف اللسان في الحروف اللثوية وضبط أزمنة الغنة والمدود.',
];

export const QUICK_MISTAKE_NOTES: readonly string[] = [
  'نسيان رأس الآية',
  'خطأ في التشكيل',
  'عدم إشباع الغنة',
  'تقصير المد',
  'تداخل مع آية متشابهة',
  'إهمال القلقلة',
];

const DRAFT_STORAGE_KEY = 'safara_session_report_draft_v1';
const HISTORY_STORAGE_KEY = 'safara_session_report_history_v1';
const CONTEXT_MODE_STORAGE_KEY = 'safara_report_ayah_context_mode_v1';
const MAX_HISTORY_ITEMS = 24;
const MAX_WHITEBOARD_ATTACHMENTS = 4;

function normalizeContextMode(raw: unknown): ReportAyahContextMode {
  if (
    raw === 'before_only' ||
    raw === 'after_only' ||
    raw === 'target_only' ||
    raw === 'before_and_after'
  ) {
    return raw;
  }
  return 'before_and_after';
}

export function groupMistakesBySurah(
  mistakes: ReadonlyArray<CapturedAyahMistake>
): SurahMistakesGroup[] {
  const groupsMap = new Map<number, SurahMistakesGroup>();
  const orderedGroups: SurahMistakesGroup[] = [];

  for (const m of mistakes) {
    let grp = groupsMap.get(m.surahId);
    if (!grp) {
      grp = {
        surahId: m.surahId,
        surahName: m.surahName,
        mistakes: [],
      };
      groupsMap.set(m.surahId, grp);
      orderedGroups.push(grp);
    } else if (!grp.surahName && m.surahName) {
      grp.surahName = m.surahName;
    }
    grp.mistakes.push(m);
  }

  for (const grp of orderedGroups) {
    grp.mistakes.sort((a, b) => a.ayahNum - b.ayahNum);
  }

  return orderedGroups;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeReportId(): string {
  return `rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeStudentNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function createEmptySessionReport(preserveDefaultsFrom?: Partial<SessionReportData>): SessionReportData {
  return {
    id: makeReportId(),
    studentName: '',
    teacherName: preserveDefaultsFrom?.teacherName ?? '',
    academyTitle: preserveDefaultsFrom?.academyTitle ?? 'منصة تِلَاوَتِهِ',
    sessionDate: getTodayIsoDate(),
    surahSummary: '',
    overallRating: 'very_good',
    skillRatings: {},
    newHifzToday: '',
    reviewToday: '',
    tajweedLesson: '',
    readingLesson: '',
    nextHifz: '',
    nextReview: '',
    teacherNote: '',
    mistakes: [],
    whiteboardAttachments: [],
    updatedAt: Date.now(),
  };
}

function normalizeSkillRatings(raw: unknown): Partial<Record<ReportSkillKey, number>> {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const out: Partial<Record<ReportSkillKey, number>> = {};
  for (const key of REPORT_SKILL_ORDER) {
    const val = src[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const clamped = Math.min(5, Math.max(1, Math.round(val)));
      out[key] = clamped;
    }
  }
  return out;
}

function normalizeDraft(raw: unknown): SessionReportData {
  const base = createEmptySessionReport();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SessionReportData>;
  const validRating: ReportOverallRating =
    r.overallRating === 'excellent' ||
    r.overallRating === 'very_good' ||
    r.overallRating === 'good' ||
    r.overallRating === 'needs_focus'
      ? r.overallRating
      : 'very_good';

  const mistakes: CapturedAyahMistake[] = Array.isArray(r.mistakes)
    ? r.mistakes
        .filter(
          (m): m is CapturedAyahMistake =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof m.surahId === 'number' &&
            typeof m.ayahNum === 'number' &&
            typeof m.imageDataUrl === 'string' &&
            m.imageDataUrl.length > 0
        )
        .map((m) => ({
          id: typeof m.id === 'string' && m.id ? m.id : `err_${m.surahId}_${m.ayahNum}_${Date.now()}`,
          surahId: m.surahId,
          surahName: typeof m.surahName === 'string' ? m.surahName : '',
          ayahNum: m.ayahNum,
          pageNum: typeof m.pageNum === 'number' ? m.pageNum : 1,
          ayahText: typeof m.ayahText === 'string' ? m.ayahText : '',
          contextMode: m.contextMode ? normalizeContextMode(m.contextMode) : undefined,
          prevAyahNum: typeof m.prevAyahNum === 'number' ? m.prevAyahNum : undefined,
          prevPageNum: typeof m.prevPageNum === 'number' ? m.prevPageNum : undefined,
          prevAyahText: typeof m.prevAyahText === 'string' ? m.prevAyahText : undefined,
          prevInImage: typeof m.prevInImage === 'boolean' ? m.prevInImage : undefined,
          prevImageDataUrl:
            typeof m.prevImageDataUrl === 'string' && m.prevImageDataUrl.length > 0
              ? m.prevImageDataUrl
              : undefined,
          nextAyahNum: typeof m.nextAyahNum === 'number' ? m.nextAyahNum : undefined,
          nextPageNum: typeof m.nextPageNum === 'number' ? m.nextPageNum : undefined,
          nextAyahText: typeof m.nextAyahText === 'string' ? m.nextAyahText : undefined,
          nextInImage: typeof m.nextInImage === 'boolean' ? m.nextInImage : undefined,
          nextImageDataUrl:
            typeof m.nextImageDataUrl === 'string' && m.nextImageDataUrl.length > 0
              ? m.nextImageDataUrl
              : undefined,
          imageDataUrl: m.imageDataUrl,
          imageAspectRatio:
            typeof m.imageAspectRatio === 'number' && m.imageAspectRatio > 0 ? m.imageAspectRatio : 4,
          category:
            m.category === 'memorization' || m.category === 'recitation' || m.category === 'tajweed'
              ? m.category
              : 'recitation',
          note: typeof m.note === 'string' ? m.note : '',
          capturedAt: typeof m.capturedAt === 'number' ? m.capturedAt : Date.now(),
        }))
    : [];

  const whiteboardAttachments: WhiteboardReportAttachment[] = Array.isArray(r.whiteboardAttachments)
    ? r.whiteboardAttachments
        .filter(
          (w): w is WhiteboardReportAttachment =>
            Boolean(w) &&
            typeof w === 'object' &&
            typeof w.imageDataUrl === 'string' &&
            w.imageDataUrl.length > 0
        )
        .slice(0, MAX_WHITEBOARD_ATTACHMENTS)
        .map((w, idx) => ({
          id: typeof w.id === 'string' && w.id ? w.id : `wb_${Date.now()}_${idx}`,
          title: typeof w.title === 'string' && w.title.trim() ? w.title : 'لقطة شرح من السبورة',
          imageDataUrl: w.imageDataUrl,
          imageAspectRatio:
            typeof w.imageAspectRatio === 'number' && w.imageAspectRatio > 0 ? w.imageAspectRatio : 1.6,
          note: typeof w.note === 'string' ? w.note : '',
          capturedAt: typeof w.capturedAt === 'number' ? w.capturedAt : Date.now(),
        }))
    : [];

  return {
    id: typeof r.id === 'string' && r.id ? r.id : base.id,
    studentName: typeof r.studentName === 'string' ? r.studentName : '',
    teacherName: typeof r.teacherName === 'string' ? r.teacherName : '',
    academyTitle: 'منصة تِلَاوَتِهِ',
    sessionDate: typeof r.sessionDate === 'string' && r.sessionDate ? r.sessionDate : base.sessionDate,
    surahSummary: typeof r.surahSummary === 'string' ? r.surahSummary : '',
    overallRating: validRating,
    skillRatings: normalizeSkillRatings(r.skillRatings),
    newHifzToday: typeof r.newHifzToday === 'string' ? r.newHifzToday : '',
    reviewToday: typeof r.reviewToday === 'string' ? r.reviewToday : '',
    tajweedLesson: typeof r.tajweedLesson === 'string' ? r.tajweedLesson : '',
    readingLesson: typeof r.readingLesson === 'string' ? r.readingLesson : '',
    nextHifz: typeof r.nextHifz === 'string' ? r.nextHifz : '',
    nextReview: typeof r.nextReview === 'string' ? r.nextReview : '',
    teacherNote: typeof r.teacherNote === 'string' ? r.teacherNote : '',
    mistakes,
    whiteboardAttachments,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
  };
}

function loadInitialSnapshot(): ReportStoreSnapshot {
  if (typeof window === 'undefined') {
    return {
      draft: createEmptySessionReport(),
      history: [],
      pendingMushafJump: null,
      ayahContextMode: 'before_and_after',
    };
  }
  let draft = createEmptySessionReport();
  let history: SessionReportData[] = [];
  let ayahContextMode: ReportAyahContextMode = 'before_and_after';
  try {
    const rawDraft = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (rawDraft) {
      draft = normalizeDraft(JSON.parse(rawDraft));
    }
  } catch {
    // ignore storage errors
  }
  try {
    const rawHist = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (rawHist) {
      const parsed = JSON.parse(rawHist);
      if (Array.isArray(parsed)) {
        history = parsed.map((item) => normalizeDraft(item)).slice(0, MAX_HISTORY_ITEMS);
      }
    }
  } catch {
    // ignore storage errors
  }
  try {
    const rawMode = window.localStorage.getItem(CONTEXT_MODE_STORAGE_KEY);
    if (rawMode) {
      ayahContextMode = normalizeContextMode(rawMode);
    }
  } catch {
    // ignore storage errors
  }
  return {
    draft,
    history,
    pendingMushafJump: null,
    ayahContextMode,
  };
}

let storeSnapshot: ReportStoreSnapshot = loadInitialSnapshot();
const listeners = new Set<() => void>();
let jumpSeqCounter = 1;

function persistDraftAndHistory(nextDraft: SessionReportData, nextHistory: SessionReportData[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(nextDraft));
  } catch {
    // If quota exceeded (e.g. many large images in history), trim oldest history items and retry
    try {
      const trimmedHistory = nextHistory.slice(0, 6);
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmedHistory));
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(nextDraft));
    } catch {
      // ignore if still full
    }
  }
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
  } catch {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextHistory.slice(0, 6)));
    } catch {
      // ignore history quota overflow
    }
  }
}

function commitSnapshot(next: ReportStoreSnapshot): void {
  storeSnapshot = next;
  persistDraftAndHistory(next.draft, next.history);
  listeners.forEach((cb) => cb());
}

export function subscribeReportStore(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getReportSnapshot(): ReportStoreSnapshot {
  return storeSnapshot;
}

export function useSessionReport(): ReportStoreSnapshot {
  return useSyncExternalStore(subscribeReportStore, getReportSnapshot, getReportSnapshot);
}

export function setReportAyahContextMode(mode: ReportAyahContextMode): void {
  const normalized = normalizeContextMode(mode);
  if (storeSnapshot.ayahContextMode === normalized) return;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONTEXT_MODE_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
  }
  storeSnapshot = {
    ...storeSnapshot,
    ayahContextMode: normalized,
  };
  listeners.forEach((cb) => cb());
}

export function updateReportDraft(
  patch: Partial<Omit<SessionReportData, 'id' | 'updatedAt'>>
): void {
  const nextDraft: SessionReportData = {
    ...storeSnapshot.draft,
    ...patch,
    updatedAt: Date.now(),
  };
  commitSnapshot({
    ...storeSnapshot,
    draft: nextDraft,
  });
}

export function setReportSkillRating(skill: ReportSkillKey, score: number | undefined): void {
  const current = storeSnapshot.draft;
  const nextRatings = { ...current.skillRatings };
  if (score === undefined || nextRatings[skill] === score) {
    delete nextRatings[skill];
  } else {
    nextRatings[skill] = Math.min(5, Math.max(1, Math.round(score)));
  }
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      skillRatings: nextRatings,
      updatedAt: Date.now(),
    },
  });
}

export function addWhiteboardAttachment(input: {
  title: string;
  imageDataUrl: string;
  imageAspectRatio: number;
  note?: string;
}): { count: number } {
  const current = storeSnapshot.draft;
  const nextItem: WhiteboardReportAttachment = {
    id: `wb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim() || 'لقطة شرح من السبورة',
    imageDataUrl: input.imageDataUrl,
    imageAspectRatio: input.imageAspectRatio > 0 ? input.imageAspectRatio : 1.6,
    note: input.note?.trim() ?? '',
    capturedAt: Date.now(),
  };
  const nextList = [...current.whiteboardAttachments, nextItem].slice(-MAX_WHITEBOARD_ATTACHMENTS);
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      whiteboardAttachments: nextList,
      updatedAt: Date.now(),
    },
  });
  return { count: nextList.length };
}

export function updateWhiteboardAttachment(
  attachmentId: string,
  patch: Partial<Pick<WhiteboardReportAttachment, 'title' | 'note'>>
): void {
  const current = storeSnapshot.draft;
  const idx = current.whiteboardAttachments.findIndex((w) => w.id === attachmentId);
  if (idx === -1) return;
  const nextList = current.whiteboardAttachments.slice();
  nextList[idx] = { ...nextList[idx], ...patch };
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      whiteboardAttachments: nextList,
      updatedAt: Date.now(),
    },
  });
}

export function removeWhiteboardAttachment(attachmentId: string): void {
  const current = storeSnapshot.draft;
  const nextList = current.whiteboardAttachments.filter((w) => w.id !== attachmentId);
  if (nextList.length === current.whiteboardAttachments.length) return;
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      whiteboardAttachments: nextList,
      updatedAt: Date.now(),
    },
  });
}

export function upsertCapturedAyahMistake(input: {
  surahId: number;
  surahName: string;
  ayahNum: number;
  pageNum: number;
  ayahText: string;
  contextMode?: ReportAyahContextMode;
  prevAyahNum?: number;
  prevPageNum?: number;
  prevAyahText?: string;
  prevInImage?: boolean;
  prevImageDataUrl?: string;
  nextAyahNum?: number;
  nextPageNum?: number;
  nextAyahText?: string;
  nextInImage?: boolean;
  nextImageDataUrl?: string;
  imageDataUrl: string;
  imageAspectRatio: number;
  category?: ReportMistakeCategory;
  note?: string;
}): { action: 'added' | 'updated'; totalCount: number } {
  const current = storeSnapshot.draft;
  const existingIdx = current.mistakes.findIndex(
    (m) => m.surahId === input.surahId && m.ayahNum === input.ayahNum
  );

  let nextMistakes: CapturedAyahMistake[];
  let action: 'added' | 'updated';

  if (existingIdx >= 0) {
    action = 'updated';
    const existing = current.mistakes[existingIdx];
    nextMistakes = current.mistakes.slice();
    nextMistakes[existingIdx] = {
      ...existing,
      surahName: input.surahName || existing.surahName,
      pageNum: input.pageNum,
      ayahText: input.ayahText || existing.ayahText,
      contextMode: input.contextMode,
      prevAyahNum: input.prevAyahNum,
      prevPageNum: input.prevPageNum,
      prevAyahText: input.prevAyahText,
      prevInImage: input.prevInImage,
      prevImageDataUrl: input.prevImageDataUrl,
      nextAyahNum: input.nextAyahNum,
      nextPageNum: input.nextPageNum,
      nextAyahText: input.nextAyahText,
      nextInImage: input.nextInImage,
      nextImageDataUrl: input.nextImageDataUrl,
      imageDataUrl: input.imageDataUrl,
      imageAspectRatio: input.imageAspectRatio,
      capturedAt: Date.now(),
    };
  } else {
    action = 'added';
    const newEntry: CapturedAyahMistake = {
      id: `err_${input.surahId}_${input.ayahNum}_${Date.now().toString(36)}`,
      surahId: input.surahId,
      surahName: input.surahName,
      ayahNum: input.ayahNum,
      pageNum: input.pageNum,
      ayahText: input.ayahText,
      contextMode: input.contextMode,
      prevAyahNum: input.prevAyahNum,
      prevPageNum: input.prevPageNum,
      prevAyahText: input.prevAyahText,
      prevInImage: input.prevInImage,
      prevImageDataUrl: input.prevImageDataUrl,
      nextAyahNum: input.nextAyahNum,
      nextPageNum: input.nextPageNum,
      nextAyahText: input.nextAyahText,
      nextInImage: input.nextInImage,
      nextImageDataUrl: input.nextImageDataUrl,
      imageDataUrl: input.imageDataUrl,
      imageAspectRatio: input.imageAspectRatio,
      category: input.category ?? 'recitation',
      note: input.note ?? '',
      capturedAt: Date.now(),
    };
    nextMistakes = [...current.mistakes, newEntry];
  }

  const groupedMistakes = groupMistakesBySurah(nextMistakes).flatMap((g) => g.mistakes);

  // Keep surahSummary gracefully synced if still empty
  let nextSurahSummary = current.surahSummary;
  if (!nextSurahSummary.trim() && input.surahName) {
    nextSurahSummary = `سورة ${input.surahName}`;
  } else if (
    action === 'added' &&
    input.surahName &&
    nextSurahSummary.startsWith('سورة ') &&
    !nextSurahSummary.includes(input.surahName)
  ) {
    nextSurahSummary = `${nextSurahSummary} · سورة ${input.surahName}`;
  }

  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      surahSummary: nextSurahSummary,
      mistakes: groupedMistakes,
      updatedAt: Date.now(),
    },
  });

  return { action, totalCount: groupedMistakes.length };
}

export function updateCapturedMistake(
  mistakeId: string,
  patch: Partial<Pick<CapturedAyahMistake, 'category' | 'note'>>
): void {
  const current = storeSnapshot.draft;
  const idx = current.mistakes.findIndex((m) => m.id === mistakeId);
  if (idx === -1) return;
  const nextMistakes = current.mistakes.slice();
  nextMistakes[idx] = { ...nextMistakes[idx], ...patch };
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      mistakes: nextMistakes,
      updatedAt: Date.now(),
    },
  });
}

export function removeCapturedMistake(mistakeId: string): void {
  const current = storeSnapshot.draft;
  const nextMistakes = current.mistakes.filter((m) => m.id !== mistakeId);
  if (nextMistakes.length === current.mistakes.length) return;
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      mistakes: nextMistakes,
      updatedAt: Date.now(),
    },
  });
}

export function moveCapturedMistake(mistakeId: string, direction: -1 | 1): void {
  const current = storeSnapshot.draft;
  const idx = current.mistakes.findIndex((m) => m.id === mistakeId);
  if (idx === -1) return;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= current.mistakes.length) return;
  const nextMistakes = current.mistakes.slice();
  const [item] = nextMistakes.splice(idx, 1);
  nextMistakes.splice(targetIdx, 0, item);
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      mistakes: nextMistakes,
      updatedAt: Date.now(),
    },
  });
}

export function moveSurahMistakesGroup(surahId: number, direction: -1 | 1): void {
  const current = storeSnapshot.draft;
  const groups = groupMistakesBySurah(current.mistakes);
  const idx = groups.findIndex((g) => g.surahId === surahId);
  if (idx === -1) return;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= groups.length) return;
  const [moved] = groups.splice(idx, 1);
  groups.splice(targetIdx, 0, moved);
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      mistakes: groups.flatMap((g) => g.mistakes),
      updatedAt: Date.now(),
    },
  });
}

export function removeSurahMistakesGroup(surahId: number): void {
  const current = storeSnapshot.draft;
  const nextMistakes = current.mistakes.filter((m) => m.surahId !== surahId);
  if (nextMistakes.length === current.mistakes.length) return;
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      mistakes: nextMistakes,
      updatedAt: Date.now(),
    },
  });
}

export function clearReportMistakes(): void {
  const current = storeSnapshot.draft;
  if (current.mistakes.length === 0) return;
  commitSnapshot({
    ...storeSnapshot,
    draft: {
      ...current,
      mistakes: [],
      updatedAt: Date.now(),
    },
  });
}

export interface StudentCheckpointSeed {
  tajweedTopicId?: string;
  readingUnitId?: string;
  whiteboardNextAssignment?: string;
  goal?: string;
}

export function applyStudentContextToReport(
  studentName: string,
  options?: { overwriteFilled?: boolean; seed?: StudentCheckpointSeed }
): { applied: boolean; message: string } {
  const key = normalizeStudentNameKey(studentName);
  if (!key) {
    return { applied: false, message: 'اكتب اسم الطالب أولاً لسحب خطته السابقة.' };
  }

  const current = storeSnapshot.draft;
  const overwrite = options?.overwriteFilled ?? false;

  const studentReports = storeSnapshot.history
    .filter((item) => normalizeStudentNameKey(item.studentName) === key)
    .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate) || b.updatedAt - a.updatedAt);

  const latestReport = studentReports[0];
  const seed = options?.seed;

  const patch: Partial<SessionReportData> = {
    studentName: key,
  };

  let filledCount = 0;

  const setIfReady = (field: keyof SessionReportData, value: string | undefined) => {
    const cleanVal = value?.trim() ?? '';
    if (!cleanVal) return;
    const curVal = String(current[field] ?? '').trim();
    if (overwrite || !curVal) {
      (patch as Record<string, unknown>)[field] = cleanVal;
      filledCount += 1;
    }
  };

  if (latestReport) {
    setIfReady('teacherName', latestReport.teacherName);
    setIfReady('surahSummary', latestReport.surahSummary);
    setIfReady('newHifzToday', latestReport.nextHifz);
    setIfReady('reviewToday', latestReport.nextReview);
    setIfReady('tajweedLesson', latestReport.tajweedLesson);
    setIfReady('readingLesson', latestReport.readingLesson);
  }

  if (seed?.tajweedTopicId) {
    const topicTitle = TAJWEED_TOPICS.find((t) => t.id === seed.tajweedTopicId)?.title;
    if (topicTitle && !patch.tajweedLesson) {
      setIfReady('tajweedLesson', topicTitle);
    }
  }

  if (seed?.readingUnitId) {
    const unitTitle = READING_UNITS.find((u) => u.id === seed.readingUnitId)?.title;
    if (unitTitle && !patch.readingLesson) {
      setIfReady('readingLesson', unitTitle);
    }
  }

  if (seed?.whiteboardNextAssignment && !patch.nextHifz) {
    setIfReady('nextHifz', seed.whiteboardNextAssignment);
  }

  updateReportDraft(patch);

  if (filledCount === 0 && !latestReport) {
    return {
      applied: false,
      message: `لا يوجد سجل تقارير سابق للطالب «${key}» بعد — يمكنك البدء بملء بيانات حصته الآن.`,
    };
  }

  if (filledCount === 0) {
    return {
      applied: false,
      message: `الحقول ممتلئة بالفعل؛ تم تحديد اسم الطالب «${key}».`,
    };
  }

  return {
    applied: true,
    message: latestReport
      ? `تم سحب خطة آخر حصة للطالب «${key}» وترحيل المطلوب إلى إنجاز اليوم.`
      : `تم تعبئة مسار الطالب «${key}» من ملفه المحفوظ.`,
  };
}

export function hasSubstantiveReportContent(report: SessionReportData): boolean {
  return Boolean(
    report.studentName.trim() ||
      report.surahSummary.trim() ||
      report.newHifzToday.trim() ||
      report.reviewToday.trim() ||
      report.tajweedLesson.trim() ||
      report.readingLesson.trim() ||
      report.nextHifz.trim() ||
      report.nextReview.trim() ||
      report.teacherNote.trim() ||
      report.mistakes.length > 0 ||
      report.whiteboardAttachments.length > 0 ||
      Object.keys(report.skillRatings).length > 0
  );
}

export function saveCurrentReportToHistory(): { saved: boolean; message: string } {
  const current = storeSnapshot.draft;
  if (!hasSubstantiveReportContent(current)) {
    return {
      saved: false,
      message: 'أضف بيانات الحصة أو التقط آية أولاً قبل الحفظ في السجل.',
    };
  }
  const savedCopy: SessionReportData = {
    ...current,
    updatedAt: Date.now(),
  };
  const filtered = storeSnapshot.history.filter((item) => item.id !== current.id);
  const nextHistory = [savedCopy, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  commitSnapshot({
    ...storeSnapshot,
    draft: savedCopy,
    history: nextHistory,
  });
  return {
    saved: true,
    message: 'تم حفظ نسخة من التقرير في السجل بنجاح.',
  };
}

export function archiveAndStartNewReport(): void {
  const current = storeSnapshot.draft;
  let nextHistory = storeSnapshot.history;
  if (hasSubstantiveReportContent(current)) {
    const filtered = nextHistory.filter((item) => item.id !== current.id);
    nextHistory = [current, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  }
  const freshDraft = createEmptySessionReport({
    teacherName: current.teacherName,
    academyTitle: current.academyTitle,
  });
  commitSnapshot({
    ...storeSnapshot,
    draft: freshDraft,
    history: nextHistory,
  });
}

export function loadReportFromHistory(reportId: string): void {
  const target = storeSnapshot.history.find((item) => item.id === reportId);
  if (!target) return;
  const current = storeSnapshot.draft;
  let nextHistory = storeSnapshot.history.filter((item) => item.id !== reportId);
  if (hasSubstantiveReportContent(current) && current.id !== target.id) {
    nextHistory = [current, ...nextHistory.filter((item) => item.id !== current.id)].slice(
      0,
      MAX_HISTORY_ITEMS
    );
  }
  commitSnapshot({
    ...storeSnapshot,
    draft: { ...target, updatedAt: Date.now() },
    history: nextHistory,
  });
}

export function deleteReportFromHistory(reportId: string): void {
  const nextHistory = storeSnapshot.history.filter((item) => item.id !== reportId);
  if (nextHistory.length === storeSnapshot.history.length) return;
  commitSnapshot({
    ...storeSnapshot,
    history: nextHistory,
  });
}

export function requestJumpToMushafAyah(pageNum: number, surahId: number, ayahNum: number): void {
  jumpSeqCounter += 1;
  storeSnapshot = {
    ...storeSnapshot,
    pendingMushafJump: { pageNum, surahId, ayahNum, seq: jumpSeqCounter },
  };
  listeners.forEach((cb) => cb());
}

export function clearPendingMushafJump(): void {
  if (!storeSnapshot.pendingMushafJump) return;
  storeSnapshot = {
    ...storeSnapshot,
    pendingMushafJump: null,
  };
  listeners.forEach((cb) => cb());
}
