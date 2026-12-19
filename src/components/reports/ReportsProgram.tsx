import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  BookmarkCheck,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileImage,
  FilePlus2,
  GraduationCap,
  History,
  ImagePlus,
  Layers,
  Loader2,
  MessageSquareQuote,
  PenTool,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { READING_UNITS } from '../../data/platformCurriculum';
import { toArabicDigits } from '../../utils/mushafData';
import { SafaraTypographyLogo } from '../SafaraTypographyLogo';
import { useAnnotationActions } from '../annotation';
import type { ExportFileFormat } from '../annotation/pdfExport';
import { useStudentsDirectory } from '../students/studentStore';
import { TAJWEED_TOPICS } from '../tajweed/tajweedConfig';
import {
  addWhiteboardAttachment,
  applyStudentContextToReport,
  archiveAndStartNewReport,
  clearReportMistakes,
  deleteReportFromHistory,
  groupMistakesBySurah,
  hasSubstantiveReportContent,
  loadReportFromHistory,
  MISTAKE_CATEGORY_LABELS,
  moveSurahMistakesGroup,
  QUICK_MISTAKE_NOTES,
  QUICK_TEACHER_NOTES,
  RATING_LABELS,
  removeCapturedMistake,
  removeSurahMistakesGroup,
  removeWhiteboardAttachment,
  REPORT_SKILL_LABELS,
  REPORT_SKILL_ORDER,
  requestJumpToMushafAyah,
  saveCurrentReportToHistory,
  updateCapturedMistake,
  updateReportDraft,
  updateWhiteboardAttachment,
  useSessionReport,
  type CapturedAyahMistake,
  type ReportMistakeCategory,
  type ReportOverallRating,
  type ReportSkillKey,
  type SessionReportData,
} from './reportStore';

interface ReportsProgramProps {
  isActive?: boolean;
  onOpenMushaf: () => void;
  onOpenWhiteboard?: () => void;
}

type ReportsWorkspaceMode = 'session' | 'summary';
type SummaryPeriodKey = '7d' | '30d' | 'all';
type ReportEntryTone = 'hifz' | 'review' | 'tajweed' | 'reading';

function renderReportEntryIcon(tone: ReportEntryTone) {
  switch (tone) {
    case 'hifz':
      return <BookmarkCheck className="report-box-icon" strokeWidth={2.2} aria-hidden="true" />;
    case 'review':
      return <Repeat className="report-box-icon" strokeWidth={2.2} aria-hidden="true" />;
    case 'tajweed':
      return <GraduationCap className="report-box-icon" strokeWidth={2.2} aria-hidden="true" />;
    case 'reading':
      return <Layers className="report-box-icon" strokeWidth={2.2} aria-hidden="true" />;
  }
}

const RATING_ORDER: ReportOverallRating[] = ['excellent', 'very_good', 'good', 'needs_focus'];
const CATEGORY_ORDER: ReportMistakeCategory[] = ['memorization', 'recitation', 'tajweed'];

const SUMMARY_PERIOD_LABELS: Record<SummaryPeriodKey, string> = {
  '7d': 'آخر ٧ أيام (أسبوعي)',
  '30d': 'آخر ٣٠ يوماً (شهري)',
  all: 'كل السجل المحفوظ',
};

function normalizeStudentKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

function formatMistakeContextSummary(m: CapturedAyahMistake): string | null {
  if (m.prevAyahNum && m.nextAyahNum) {
    return `مع قبلها وبعدها (${toArabicDigits(m.prevAyahNum)} – ${toArabicDigits(m.nextAyahNum)})`;
  }
  if (m.prevAyahNum) {
    return `مع الآية قبلها (${toArabicDigits(m.prevAyahNum)})`;
  }
  if (m.nextAyahNum) {
    return `مع الآية بعدها (${toArabicDigits(m.nextAyahNum)})`;
  }
  return null;
}

function formatArabicCountLabel(count: number, singular: string, dual: string, plural: string): string {
  if (count === 1) return singular;
  if (count === 2) return dual;
  return `${toArabicDigits(count)} ${plural}`;
}

function formatArabicReportDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return toArabicDigits(isoDate);
  const [y, m, d] = parts;
  return `${toArabicDigits(d)} / ${toArabicDigits(m)} / ${toArabicDigits(y)}`;
}

function buildReportFilename(
  studentName: string,
  sessionDate: string,
  format: ExportFileFormat,
  isSummary = false
): string {
  const cleanStudent = studentName
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]/g, '');
  const cleanDate = (sessionDate || 'session').replace(/[^0-9-]/g, '');
  const prefix = isSummary ? 'safara-summary' : 'safara-report';
  const base = cleanStudent ? `${prefix}-${cleanStudent}-${cleanDate}` : `${prefix}-${cleanDate}`;
  return `${base}.${format}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to execCommand below when iframe permissions restrict Clipboard API
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 1080,
  quality = 0.86
): Promise<{ imageDataUrl: string; aspectRatio: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذّرت قراءة ملف الصورة.'));
      el.src = objectUrl;
    });

    const srcW = Math.max(1, img.naturalWidth || img.width);
    const srcH = Math.max(1, img.naturalHeight || img.height);
    const scale = srcW > maxWidth ? maxWidth / srcW : 1;
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذّرت معالجة الصورة.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, outW, outH);

    const imageDataUrl = canvas.toDataURL('image/jpeg', quality);
    canvas.width = 0;
    canvas.height = 0;
    return {
      imageDataUrl,
      aspectRatio: outW / outH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function buildSessionWhatsAppText(draft: SessionReportData): string {
  const lines: string[] = [];
  lines.push('*تقرير متابعة الحصة — منصة تِلَاوَتِهِ*');
  lines.push(`• *الطالب:* ${draft.studentName.trim() || '—'}`);
  lines.push(`• *التاريخ:* ${formatArabicReportDate(draft.sessionDate)}`);
  if (draft.teacherName.trim()) {
    lines.push(`• *المعلم:* ${draft.teacherName.trim()}`);
  }
  if (draft.surahSummary.trim()) {
    lines.push(`• *المقرر:* ${draft.surahSummary.trim()}`);
  }
  lines.push(`• *التقييم العام:* ${RATING_LABELS[draft.overallRating]}`);

  const activeSkills = REPORT_SKILL_ORDER.filter((k) => typeof draft.skillRatings[k] === 'number');
  if (activeSkills.length > 0) {
    const skillParts = activeSkills.map(
      (k) => `${REPORT_SKILL_LABELS[k]} (${toArabicDigits(draft.skillRatings[k] ?? 0)}/٥)`
    );
    lines.push(`• *المهارات:* ${skillParts.join(' · ')}`);
  }

  const completedLines: string[] = [];
  if (draft.newHifzToday.trim()) completedLines.push(`- الحفظ الجديد: ${draft.newHifzToday.trim()}`);
  if (draft.reviewToday.trim()) completedLines.push(`- المراجعة: ${draft.reviewToday.trim()}`);
  if (draft.tajweedLesson.trim()) completedLines.push(`- التجويد: ${draft.tajweedLesson.trim()}`);
  if (draft.readingLesson.trim()) completedLines.push(`- القراءة: ${draft.readingLesson.trim()}`);
  if (completedLines.length > 0) {
    lines.push('');
    lines.push('*ما تم إنجازه اليوم:*');
    lines.push(...completedLines);
  }

  const nextLines: string[] = [];
  if (draft.nextHifz.trim()) nextLines.push(`- الحفظ القادم: ${draft.nextHifz.trim()}`);
  if (draft.nextReview.trim()) nextLines.push(`- المراجعة القادمة: ${draft.nextReview.trim()}`);
  if (nextLines.length > 0) {
    lines.push('');
    lines.push('*المطلوب للحصة القادمة:*');
    lines.push(...nextLines);
  }

  if (draft.teacherNote.trim()) {
    lines.push('');
    lines.push(`*توجيه المعلم:* ${draft.teacherNote.trim()}`);
  }

  if (draft.mistakes.length > 0) {
    const surahGroups = groupMistakesBySurah(draft.mistakes);
    lines.push('');
    lines.push(
      `*مواضع التركيز (${formatArabicCountLabel(
        draft.mistakes.length,
        'موضع واحد',
        'موضعان',
        'مواضع'
      )}${
        surahGroups.length > 1
          ? ` في ${formatArabicCountLabel(surahGroups.length, 'سورة', 'سورتين', 'سور')}`
          : ''
      }):*`
    );
    surahGroups.forEach((group) => {
      const countText = formatArabicCountLabel(group.mistakes.length, 'موضع واحد', 'موضعان', 'مواضع');
      lines.push(`*• سورة ${group.surahName} (${countText}):*`);
      group.mistakes.forEach((m, idx) => {
        const notePart = m.note.trim() ? ` — ${m.note.trim()}` : '';
        const ctxLabel = formatMistakeContextSummary(m);
        const ctxPart = ctxLabel ? ` · ${ctxLabel}` : '';
        lines.push(
          `  ${toArabicDigits(idx + 1)}. آية ${toArabicDigits(m.ayahNum)}${ctxPart} [${MISTAKE_CATEGORY_LABELS[m.category]}]${notePart}`
        );
      });
    });
  }

  if (draft.whiteboardAttachments.length > 0) {
    lines.push('');
    lines.push(`*لقطات الشرح المرفقة في ملف PDF:* ${toArabicDigits(draft.whiteboardAttachments.length)}`);
  }

  return lines.join('\n');
}

interface AggregatedStudentSummary {
  studentName: string;
  sessions: SessionReportData[];
  totalSessions: number;
  dateRangeLabel: string;
  dominantRating: ReportOverallRating;
  totalMistakes: number;
  mistakeCounts: Record<ReportMistakeCategory, number>;
  topMistakeCategory: ReportMistakeCategory | null;
  skillAverages: Partial<Record<ReportSkillKey, { avg: number; count: number }>>;
  overallSkillAvg: number | null;
  tajweedTopics: string[];
  readingUnits: string[];
  latestNextHifz: string;
  latestNextReview: string;
  latestTeacherName: string;
  latestTeacherNote: string;
}

function parseIsoDayMs(isoDate: string): number {
  if (!isoDate) return 0;
  const parsed = Date.parse(`${isoDate}T12:00:00`);
  return Number.isFinite(parsed) ? parsed : 0;
}

function buildAggregatedStudentSummary(
  studentName: string,
  allReports: SessionReportData[],
  period: SummaryPeriodKey
): AggregatedStudentSummary | null {
  const key = normalizeStudentKey(studentName);
  if (!key) return null;

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const cutoffMs =
    period === '7d'
      ? todayMidnight - 6 * 86_400_000
      : period === '30d'
      ? todayMidnight - 29 * 86_400_000
      : 0;

  const matched = allReports
    .filter((rep) => {
      if (normalizeStudentKey(rep.studentName) !== key) return false;
      if (cutoffMs === 0) return true;
      const dayMs = parseIsoDayMs(rep.sessionDate) || rep.updatedAt;
      return dayMs >= cutoffMs;
    })
    .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate) || b.updatedAt - a.updatedAt);

  if (matched.length === 0) {
    return {
      studentName: key,
      sessions: [],
      totalSessions: 0,
      dateRangeLabel: SUMMARY_PERIOD_LABELS[period],
      dominantRating: 'very_good',
      totalMistakes: 0,
      mistakeCounts: { memorization: 0, recitation: 0, tajweed: 0 },
      topMistakeCategory: null,
      skillAverages: {},
      overallSkillAvg: null,
      tajweedTopics: [],
      readingUnits: [],
      latestNextHifz: '',
      latestNextReview: '',
      latestTeacherName: '',
      latestTeacherNote: '',
    };
  }

  const ratingScore: Record<ReportOverallRating, number> = {
    excellent: 4,
    very_good: 3,
    good: 2,
    needs_focus: 1,
  };
  let ratingSum = 0;
  const mistakeCounts: Record<ReportMistakeCategory, number> = {
    memorization: 0,
    recitation: 0,
    tajweed: 0,
  };
  const skillTotals: Record<ReportSkillKey, { sum: number; count: number }> = {
    hifz: { sum: 0, count: 0 },
    recitation: { sum: 0, count: 0 },
    tajweed: { sum: 0, count: 0 },
    focus: { sum: 0, count: 0 },
  };
  const tajweedSet = new Set<string>();
  const readingSet = new Set<string>();

  for (const rep of matched) {
    ratingSum += ratingScore[rep.overallRating];
    for (const m of rep.mistakes) {
      mistakeCounts[m.category] += 1;
    }
    for (const sk of REPORT_SKILL_ORDER) {
      const val = rep.skillRatings[sk];
      if (typeof val === 'number' && Number.isFinite(val)) {
        skillTotals[sk].sum += val;
        skillTotals[sk].count += 1;
      }
    }
    if (rep.tajweedLesson.trim()) tajweedSet.add(rep.tajweedLesson.trim());
    if (rep.readingLesson.trim()) readingSet.add(rep.readingLesson.trim());
  }

  const avgRatingVal = ratingSum / matched.length;
  const dominantRating: ReportOverallRating =
    avgRatingVal >= 3.5
      ? 'excellent'
      : avgRatingVal >= 2.5
      ? 'very_good'
      : avgRatingVal >= 1.75
      ? 'good'
      : 'needs_focus';

  const totalMistakes =
    mistakeCounts.memorization + mistakeCounts.recitation + mistakeCounts.tajweed;
  let topMistakeCategory: ReportMistakeCategory | null = null;
  let topCount = 0;
  for (const cat of CATEGORY_ORDER) {
    if (mistakeCounts[cat] > topCount) {
      topCount = mistakeCounts[cat];
      topMistakeCategory = cat;
    }
  }

  const skillAverages: Partial<Record<ReportSkillKey, { avg: number; count: number }>> = {};
  let allSkillsSum = 0;
  let allSkillsCount = 0;
  for (const sk of REPORT_SKILL_ORDER) {
    const entry = skillTotals[sk];
    if (entry.count > 0) {
      skillAverages[sk] = {
        avg: Math.round((entry.sum / entry.count) * 10) / 10,
        count: entry.count,
      };
      allSkillsSum += entry.sum;
      allSkillsCount += entry.count;
    }
  }

  const oldest = matched[matched.length - 1];
  const newest = matched[0];
  const dateRangeLabel =
    matched.length === 1
      ? formatArabicReportDate(newest.sessionDate)
      : `${formatArabicReportDate(oldest.sessionDate)} — ${formatArabicReportDate(newest.sessionDate)}`;

  return {
    studentName: key,
    sessions: matched,
    totalSessions: matched.length,
    dateRangeLabel,
    dominantRating,
    totalMistakes,
    mistakeCounts,
    topMistakeCategory,
    skillAverages,
    overallSkillAvg: allSkillsCount > 0 ? Math.round((allSkillsSum / allSkillsCount) * 10) / 10 : null,
    tajweedTopics: Array.from(tajweedSet),
    readingUnits: Array.from(readingSet),
    latestNextHifz: matched.find((s) => s.nextHifz.trim())?.nextHifz.trim() ?? '',
    latestNextReview: matched.find((s) => s.nextReview.trim())?.nextReview.trim() ?? '',
    latestTeacherName: matched.find((s) => s.teacherName.trim())?.teacherName.trim() ?? '',
    latestTeacherNote: matched.find((s) => s.teacherNote.trim())?.teacherNote.trim() ?? '',
  };
}

function buildSummaryWhatsAppText(
  summary: AggregatedStudentSummary,
  period: SummaryPeriodKey,
  customNote: string
): string {
  const lines: string[] = [];
  lines.push(`*التقرير الدوري المجمّع — منصة تِلَاوَتِهِ*`);
  lines.push(`• *الطالب:* ${summary.studentName}`);
  lines.push(`• *الفترة:* ${SUMMARY_PERIOD_LABELS[period]} (${summary.dateRangeLabel})`);
  lines.push(`• *عدد الحصص:* ${toArabicDigits(summary.totalSessions)}`);
  lines.push(`• *المستوى الغالب:* ${RATING_LABELS[summary.dominantRating]}`);
  if (summary.overallSkillAvg !== null) {
    lines.push(`• *متوسط المهارات:* ${toArabicDigits(summary.overallSkillAvg.toFixed(1))} / ٥`);
  }

  if (summary.sessions.length > 0) {
    lines.push('');
    lines.push('*ملخص الحصص خلال الفترة:*');
    summary.sessions.slice(0, 8).forEach((s) => {
      const mainPart =
        s.newHifzToday.trim() || s.surahSummary.trim() || s.tajweedLesson.trim() || 'حصة متابعة';
      lines.push(
        `- ${formatArabicReportDate(s.sessionDate)}: ${mainPart} (${RATING_LABELS[s.overallRating]})`
      );
    });
  }

  if (summary.totalMistakes > 0) {
    lines.push('');
    lines.push(
      `*إجمالي مواضع التركيز:* ${toArabicDigits(summary.totalMistakes)} (حفظ: ${toArabicDigits(
        summary.mistakeCounts.memorization
      )} · تلاوة: ${toArabicDigits(summary.mistakeCounts.recitation)} · تجويد: ${toArabicDigits(
        summary.mistakeCounts.tajweed
      )})`
    );
  }

  if (summary.latestNextHifz || summary.latestNextReview) {
    lines.push('');
    lines.push('*خطة الفترة القادمة:*');
    if (summary.latestNextHifz) lines.push(`- الحفظ المطلوب: ${summary.latestNextHifz}`);
    if (summary.latestNextReview) lines.push(`- المراجعة المطلوبة: ${summary.latestNextReview}`);
  }

  const finalAdvice = customNote.trim() || summary.latestTeacherNote;
  if (finalAdvice) {
    lines.push('');
    lines.push(`*توجيه المعلم:* ${finalAdvice}`);
  }

  return lines.join('\n');
}

const SafaraFooterMark: React.FC = () => (
  <svg
    className="report-sheet-footer-mark"
    viewBox="0 0 96 60"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M 48 11 C 33 3, 17 5, 7 11 C 4.5 12.5, 4 15.2, 4 18.5 L 4 49.5 C 4 52.8, 6.5 55, 9.5 53.5 C 19.5 48.5, 33 47, 48 52 C 63 47, 76.5 48.5, 86.5 53.5 C 89.5 55, 92 52.8, 92 49.5 L 92 18.5 C 92 15.2, 91.5 12.5, 89 11 C 79 5, 63 3, 48 11 Z"
      stroke="#002294"
      strokeWidth="6.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="rgba(0, 50, 196, 0.08)"
    />
    <path d="M 48 11 L 48 52" stroke="#002294" strokeWidth="5.2" strokeLinecap="round" />
  </svg>
);

export const ReportsProgram: React.FC<ReportsProgramProps> = ({
  isActive = true,
  onOpenMushaf,
  onOpenWhiteboard,
}) => {
  const { setFallbackSurfaceId, setActiveTool } = useAnnotationActions();
  const { draft, history } = useSessionReport();
  const studentsDirectory = useStudentsDirectory();

  const reportSheetRef = useRef<HTMLDivElement>(null);
  const uploadBoardInputRef = useRef<HTMLInputElement>(null);
  const studentInputRef = useRef<HTMLInputElement>(null);
  const statusTimerRef = useRef<number | null>(null);
  const emptyExportArmTimerRef = useRef<number | null>(null);

  const [viewMode, setViewMode] = useState<ReportsWorkspaceMode>(() => {
    if (typeof window === 'undefined') return 'session';
    try {
      const raw = window.localStorage.getItem('talakah_reports_ui_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.viewMode === 'session' || parsed?.viewMode === 'summary') {
          return parsed.viewMode;
        }
      }
    } catch {
      // Ignore storage issues
    }
    return 'session';
  });
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isExporting, setIsExporting] = useState<ExportFileFormat | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);
  const [exportStatusTone, setExportStatusTone] = useState<'info' | 'warn'>('info');
  const [emptyStudentExportArmed, setEmptyStudentExportArmed] = useState(false);

  // Summary mode state
  const [summaryStudentName, setSummaryStudentName] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const raw = window.localStorage.getItem('talakah_reports_ui_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.summaryStudentName === 'string') return parsed.summaryStudentName;
      }
    } catch {
      // Ignore storage issues
    }
    return '';
  });
  const [summaryPeriod, setSummaryPeriod] = useState<SummaryPeriodKey>(() => {
    if (typeof window === 'undefined') return '30d';
    try {
      const raw = window.localStorage.getItem('talakah_reports_ui_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.summaryPeriod === '7d' || parsed?.summaryPeriod === '30d' || parsed?.summaryPeriod === 'all') {
          return parsed.summaryPeriod;
        }
      }
    } catch {
      // Ignore storage issues
    }
    return '30d';
  });
  const [summaryIncludeDraft, setSummaryIncludeDraft] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const raw = window.localStorage.getItem('talakah_reports_ui_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.summaryIncludeDraft === 'boolean') return parsed.summaryIncludeDraft;
      }
    } catch {
      // Ignore storage issues
    }
    return true;
  });
  const [summaryTeacherNote, setSummaryTeacherNote] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const raw = window.localStorage.getItem('talakah_reports_ui_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.summaryTeacherNote === 'string') return parsed.summaryTeacherNote;
      }
    } catch {
      // Ignore storage issues
    }
    return '';
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'talakah_reports_ui_state_v1',
        JSON.stringify({
          viewMode,
          summaryStudentName,
          summaryPeriod,
          summaryIncludeDraft,
          summaryTeacherNote,
        })
      );
    } catch {
      // Ignore storage issues
    }
  }, [viewMode, summaryStudentName, summaryPeriod, summaryIncludeDraft, summaryTeacherNote]);

  const showStatus = (msg: string, tone: 'info' | 'warn' = 'info', durationMs = 3600) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setExportStatusTone(tone);
    setExportStatusMsg(msg);
    statusTimerRef.current = window.setTimeout(() => {
      setExportStatusMsg(null);
      setExportStatusTone('info');
      statusTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    if (!isActive) return;
    setFallbackSurfaceId('view:reports');
    setActiveTool('cursor');
  }, [isActive, setFallbackSurfaceId, setActiveTool]);

  useEffect(() => {
    if (draft.studentName.trim() && emptyStudentExportArmed) {
      setEmptyStudentExportArmed(false);
    }
  }, [draft.studentName, emptyStudentExportArmed]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
      if (emptyExportArmTimerRef.current !== null) {
        window.clearTimeout(emptyExportArmTimerRef.current);
      }
    };
  }, []);

  // Unique student list combining directory + report history
  const knownStudentNames = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    const addName = (raw: string) => {
      const clean = normalizeStudentKey(raw);
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      names.push(clean);
    };
    if (draft.studentName) addName(draft.studentName);
    for (const s of studentsDirectory) addName(s.name);
    for (const rep of history) addName(rep.studentName);
    return names;
  }, [draft.studentName, studentsDirectory, history]);

  // Keep summaryStudentName initialized cleanly
  useEffect(() => {
    if (summaryStudentName && knownStudentNames.includes(summaryStudentName)) return;
    if (draft.studentName.trim()) {
      setSummaryStudentName(normalizeStudentKey(draft.studentName));
    } else if (knownStudentNames.length > 0) {
      setSummaryStudentName(knownStudentNames[0]);
    }
  }, [draft.studentName, knownStudentNames, summaryStudentName]);

  const matchedStudentEntry = useMemo(() => {
    const key = normalizeStudentKey(draft.studentName);
    if (!key) return null;
    return studentsDirectory.find((s) => normalizeStudentKey(s.name) === key) ?? null;
  }, [draft.studentName, studentsDirectory]);

  const summaryAllReports = useMemo(() => {
    const list: SessionReportData[] = [];
    if (summaryIncludeDraft && hasSubstantiveReportContent(draft)) {
      list.push(draft);
    }
    for (const h of history) {
      if (h.id !== draft.id) list.push(h);
    }
    return list;
  }, [draft, history, summaryIncludeDraft]);

  const aggregatedSummary = useMemo(
    () => buildAggregatedStudentSummary(summaryStudentName, summaryAllReports, summaryPeriod),
    [summaryStudentName, summaryAllReports, summaryPeriod]
  );

  const handleAutoFillStudent = (targetName?: string, overwriteFilled = false) => {
    const cleanName = normalizeStudentKey(targetName ?? draft.studentName);
    const entry = studentsDirectory.find((s) => normalizeStudentKey(s.name) === cleanName);
    const result = applyStudentContextToReport(cleanName, {
      overwriteFilled,
      seed: entry
        ? {
            tajweedTopicId: entry.profile.tajweed.topicId,
            readingUnitId: entry.profile.reading.unitId,
            whiteboardNextAssignment: entry.profile.whiteboard.nextAssignment,
            goal: entry.profile.goal,
          }
        : undefined,
    });
    showStatus(result.message);
  };

  const handleExport = async (format: ExportFileFormat) => {
    const sheetEl = reportSheetRef.current;
    if (!sheetEl || isExporting) return;

    if (viewMode === 'session' && !draft.studentName.trim() && !emptyStudentExportArmed) {
      setEmptyStudentExportArmed(true);
      if (emptyExportArmTimerRef.current !== null) {
        window.clearTimeout(emptyExportArmTimerRef.current);
      }
      emptyExportArmTimerRef.current = window.setTimeout(() => {
        setEmptyStudentExportArmed(false);
        emptyExportArmTimerRef.current = null;
      }, 5000);
      studentInputRef.current?.focus();
      studentInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showStatus(
        'لم تكتب اسم الطالب بعد — اكتبه الآن، أو اضغط زر التنزيل مرة أخرى للتصدير بدونه.',
        'warn',
        5000
      );
      return;
    }

    setEmptyStudentExportArmed(false);
    if (emptyExportArmTimerRef.current !== null) {
      window.clearTimeout(emptyExportArmTimerRef.current);
      emptyExportArmTimerRef.current = null;
    }

    setIsExporting(format);
    setExportStatusMsg(null);
    setExportStatusTone('info');
    try {
      const targetName =
        viewMode === 'summary' ? summaryStudentName : draft.studentName;
      const targetDate =
        viewMode === 'summary'
          ? new Date().toISOString().slice(0, 10)
          : draft.sessionDate;
      const filename = buildReportFilename(
        targetName,
        targetDate,
        format,
        viewMode === 'summary'
      );
      const { exportReportElementToFile } = await import('../annotation/pdfExport');
      await exportReportElementToFile({
        element: sheetEl,
        filename,
        format,
        backgroundHex: '#FFFFFF',
      });
      showStatus(
        format === 'pdf'
          ? 'تم تنزيل التقرير بصيغة PDF بنجاح'
          : 'تم حفظ التقرير كصورة PNG بنجاح'
      );
    } catch (err) {
      console.error('[ReportsProgram] Report export failed:', err);
      showStatus('تعذّر تصدير التقرير حالياً، يرجى المحاولة مرة أخرى.', 'warn');
    } finally {
      setIsExporting(null);
    }
  };

  const handleCopyWhatsApp = async () => {
    const text =
      viewMode === 'summary'
        ? aggregatedSummary && aggregatedSummary.totalSessions > 0
          ? buildSummaryWhatsAppText(aggregatedSummary, summaryPeriod, summaryTeacherNote)
          : ''
        : buildSessionWhatsAppText(draft);

    if (!text.trim()) {
      showStatus('لا توجد بيانات كافية لنسخ الملخص بعد.');
      return;
    }

    const ok = await copyTextToClipboard(text);
    showStatus(
      ok
        ? 'تم نسخ ملخص التقرير الجاهز للإرسال عبر واتساب'
        : 'تعذّر النسخ التلقائي — يمكنك استخدام تصدير PDF أو PNG.'
    );
  };

  const handleUploadBoardImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file);
      const baseTitle = file.name.replace(/\.[^.]+$/, '').trim() || 'صورة شرح مرفقة';
      addWhiteboardAttachment({
        title: baseTitle,
        imageDataUrl: compressed.imageDataUrl,
        imageAspectRatio: compressed.aspectRatio,
      });
      showStatus('تم إرفاق صورة الشرح بالتقرير بنجاح');
    } catch (err) {
      console.error('[ReportsProgram] Image upload failed:', err);
      showStatus('تعذّرت إضافة الصورة، تأكد من اختيار ملف صورة صالح.');
    }
  };

  const handleJumpToMushafAyah = (pageNum: number, surahId: number, ayahNum: number) => {
    requestJumpToMushafAyah(pageNum, surahId, ayahNum);
    onOpenMushaf();
  };

  const handleAppendTeacherNote = (note: string) => {
    const current = draft.teacherNote.trim();
    if (current.includes(note)) return;
    updateReportDraft({
      teacherNote: current ? `${current}\n${note}` : note,
    });
  };

  const handleApplyMistakeQuickNote = (mistakeId: string, currentNote: string, phrase: string) => {
    const trimmed = currentNote.trim();
    if (trimmed.includes(phrase)) return;
    updateCapturedMistake(mistakeId, {
      note: trimmed ? `${trimmed} · ${phrase}` : phrase,
    });
  };

  const surahMistakeGroups = useMemo(
    () => groupMistakesBySurah(draft.mistakes),
    [draft.mistakes]
  );

  const completedSessionEntries: Array<{
    label: string;
    value: string;
    tone: ReportEntryTone;
  }> = [
    { label: 'الحفظ الجديد اليوم', value: draft.newHifzToday.trim(), tone: 'hifz' as const },
    { label: 'المراجعة اليوم', value: draft.reviewToday.trim(), tone: 'review' as const },
    { label: 'درس التجويد والأحكام', value: draft.tajweedLesson.trim(), tone: 'tajweed' as const },
    { label: 'التأسيس القرائي', value: draft.readingLesson.trim(), tone: 'reading' as const },
  ].filter((entry) => entry.value.length > 0);
  const nextSessionEntries: Array<{
    label: string;
    value: string;
    tone: ReportEntryTone;
  }> = [
    { label: 'الحفظ الجديد المطلوب', value: draft.nextHifz.trim(), tone: 'hifz' as const },
    { label: 'المراجعة المطلوبة', value: draft.nextReview.trim(), tone: 'review' as const },
  ].filter((entry) => entry.value.length > 0);
  const hasCompletedSection = completedSessionEntries.length > 0;
  const hasWhiteboardAttachments = draft.whiteboardAttachments.length > 0;
  const hasNextPlanSection = nextSessionEntries.length > 0 || Boolean(draft.teacherNote.trim());
  const sessionHasTeacher = Boolean(draft.teacherName.trim());
  const sessionHasSurah = Boolean(draft.surahSummary.trim());
  const sessionMetaGridClass =
    sessionHasTeacher && sessionHasSurah
      ? ''
      : sessionHasTeacher || sessionHasSurah
      ? 'is-three-col'
      : 'is-two-col';
  const activeSkillKeys = REPORT_SKILL_ORDER.filter(
    (k) => typeof draft.skillRatings[k] === 'number'
  );
  const sessionSkillsGridClass =
    activeSkillKeys.length === 1
      ? 'is-one-col'
      : activeSkillKeys.length === 2
      ? 'is-two-col'
      : activeSkillKeys.length === 3
      ? 'is-three-col'
      : '';
  const summaryTeacherName = aggregatedSummary?.latestTeacherName || draft.teacherName.trim();
  const summaryHasTeacher = Boolean(summaryTeacherName);
  const completedSectionNum = 1;
  const nextPlanSectionNum = (hasCompletedSection ? 1 : 0) + 1;
  const mistakesSectionNum = (hasCompletedSection ? 1 : 0) + (hasNextPlanSection ? 1 : 0) + 1;
  const whiteboardSectionNum = mistakesSectionNum + 1;

  return (
    <main id="reports-program-shell" className="reports-shell" dir="rtl" aria-label="تقارير الحصص والمتابعة">
      {/* Compact Top Action Bar */}
      <header className="reports-topbar">
        <div className="reports-topbar-start">
          <div className="reports-topbar-title-group">
            <div className="reports-topbar-icon" aria-hidden="true">
              <ClipboardCheck className="w-5 h-5" strokeWidth={2.2} />
            </div>
            <div>
              <h2 className="reports-topbar-title">تقارير المتابعة القرآنية</h2>
              <p className="reports-topbar-subtitle">
                {viewMode === 'summary'
                  ? 'التقرير الدوري المجمّع لتطور الطالب'
                  : 'توثيق حصة القرآن الكريم وتصديرها لولي الأمر'}
              </p>
            </div>
          </div>

          <div className="reports-mode-switcher" role="tablist" aria-label="نوع التقرير">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'session'}
              className={`reports-mode-tab ${viewMode === 'session' ? 'is-active' : ''}`}
              onClick={() => setViewMode('session')}
            >
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              <span>تقرير الحصة</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'summary'}
              className={`reports-mode-tab ${viewMode === 'summary' ? 'is-active' : ''}`}
              onClick={() => setViewMode('summary')}
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              <span>التقرير المجمّع</span>
            </button>
          </div>
        </div>

        <div className="reports-topbar-actions">
          {viewMode === 'session' && (
            <>
              <button
                type="button"
                className="report-action-btn"
                onClick={onOpenMushaf}
                title="فتح المصحف لالتقاط آيات الخطأ"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>المصحف</span>
              </button>

              <button
                type="button"
                className="report-action-btn"
                onClick={() => {
                  const res = saveCurrentReportToHistory();
                  showStatus(res.message, res.saved ? 'info' : 'warn');
                }}
                title="حفظ نسخة في سجل التقارير"
              >
                <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                <span>حفظ في السجل</span>
              </button>

              <button
                type="button"
                className="report-action-btn"
                onClick={() => {
                  archiveAndStartNewReport();
                  showStatus('تم حفظ التقرير في السجل وفتح مسودة حصة جديدة');
                }}
                title="حفظ التقرير الحالي وبدء تقرير جديد"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                <span>تقرير جديد</span>
              </button>
            </>
          )}

          <button
            type="button"
            className="report-action-btn is-whatsapp"
            onClick={() => void handleCopyWhatsApp()}
            title="نسخ ملخص منسق جاهز للإرسال الفوري في واتساب"
          >
            <Copy className="w-4 h-4" aria-hidden="true" />
            <span>نسخ للواتساب</span>
          </button>

          <button
            type="button"
            className="report-action-btn"
            disabled={isExporting !== null}
            onClick={() => void handleExport('png')}
            title="حفظ التقرير كصورة PNG"
          >
            {isExporting === 'png' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileImage className="w-4 h-4" aria-hidden="true" />
            )}
            <span>صورة PNG</span>
          </button>

          <button
            type="button"
            className="report-action-btn is-primary"
            disabled={isExporting !== null}
            onClick={() => void handleExport('pdf')}
            title="تنزيل التقرير كملف PDF جاهز للإرسال لولي الأمر"
          >
            {isExporting === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{isExporting === 'pdf' ? 'جارٍ التجهيز...' : 'تنزيل التقرير PDF'}</span>
          </button>
        </div>
      </header>

      {exportStatusMsg && (
        <div
          className={`reports-status-banner ${exportStatusTone === 'warn' ? 'is-warn' : ''}`}
          role="status"
          aria-live="polite"
        >
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{exportStatusMsg}</span>
        </div>
      )}

      {viewMode === 'session' ? (
        /* ==============================================================
           SESSION REPORT MODE (Direct Stacked Editor + Redesigned A4 Sheet)
           ============================================================== */
        <div className="reports-workspace-grid">
          {/* Right Column: Direct Session Editor */}
          <section className="reports-editor-column" aria-label="بيانات التقرير">
            {/* 1. Student & Session Metadata + Smart Auto-fill */}
            <div className="reports-form-section">
              <div className="reports-section-header-row">
                <h2 className="reports-section-heading">بيانات الحصة والطالب</h2>
                {draft.studentName.trim() && (
                  <button
                    type="button"
                    className="reports-autofill-btn"
                    onClick={() => handleAutoFillStudent(draft.studentName, false)}
                    title="سحب الحفظ والمراجعة المطلوبة من آخر تقرير لهذا الطالب تلقائياً"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>سحب خطة آخر حصة</span>
                  </button>
                )}
              </div>

              {studentsDirectory.length > 0 && (
                <div className="reports-quick-students-bar" aria-label="اختيار سريع لطالب">
                  <span className="reports-quick-bar-label">الطلاب المسجلون:</span>
                  <div className="reports-quick-chips">
                    {studentsDirectory.slice(0, 6).map((stu) => {
                      const isCurrent =
                        normalizeStudentKey(draft.studentName) === normalizeStudentKey(stu.name);
                      return (
                        <button
                          key={stu.key}
                          type="button"
                          className={`reports-quick-chip ${isCurrent ? 'is-selected' : ''}`}
                          onClick={() => handleAutoFillStudent(stu.name, false)}
                        >
                          {stu.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="reports-fields-grid">
                <label className="reports-field">
                  <span className="reports-field-label">اسم الطالب</span>
                  <input
                    ref={studentInputRef}
                    type="text"
                    className="reports-input"
                    list="reports-student-names-list"
                    value={draft.studentName}
                    onChange={(e) => updateReportDraft({ studentName: e.target.value })}
                    placeholder="مثال: عبد الرحمن أحمد"
                  />
                  <datalist id="reports-student-names-list">
                    {knownStudentNames.map((stuName) => (
                      <option key={stuName} value={stuName} />
                    ))}
                  </datalist>
                </label>

                <label className="reports-field">
                  <span className="reports-field-label">تاريخ الحصة</span>
                  <div className="reports-date-wrap">
                    <Calendar className="w-4 h-4 reports-date-icon" aria-hidden="true" />
                    <input
                      type="date"
                      className="reports-input is-date"
                      value={draft.sessionDate}
                      onChange={(e) => updateReportDraft({ sessionDate: e.target.value })}
                    />
                  </div>
                </label>

                <label className="reports-field">
                  <span className="reports-field-label">اسم المعلم / الحلقة</span>
                  <input
                    type="text"
                    className="reports-input"
                    value={draft.teacherName}
                    onChange={(e) => updateReportDraft({ teacherName: e.target.value })}
                    placeholder="اختياري"
                  />
                </label>

                <label className="reports-field">
                  <span className="reports-field-label">السورة / المقرر الحالي</span>
                  <input
                    type="text"
                    className="reports-input"
                    value={draft.surahSummary}
                    onChange={(e) => updateReportDraft({ surahSummary: e.target.value })}
                    placeholder="مثال: سورة المطففين (١ - ٣٦)"
                  />
                </label>
              </div>

              {matchedStudentEntry && matchedStudentEntry.reports.length > 0 && (
                <p className="reports-student-hint">
                  مسار الطالب المحفوظ: {toArabicDigits(matchedStudentEntry.reports.length)} تقارير سابقة
                  {matchedStudentEntry.profile.goal.trim()
                    ? ` · الهدف: ${matchedStudentEntry.profile.goal.trim()}`
                    : ''}
                </p>
              )}

              <div className="reports-field">
                <span className="reports-field-label">التقييم العام للحصة</span>
                <div className="reports-segmented-group" role="group" aria-label="التقييم العام للحصة">
                  {RATING_ORDER.map((ratingKey) => {
                    const isActive = draft.overallRating === ratingKey;
                    return (
                      <button
                        key={ratingKey}
                        type="button"
                        className={`reports-seg-btn is-rating-${ratingKey} ${isActive ? 'is-active' : ''}`}
                        aria-pressed={isActive}
                        onClick={() => updateReportDraft({ overallRating: ratingKey })}
                      >
                        {RATING_LABELS[ratingKey]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

                {/* 2. Today's Progress */}
                <div className="reports-form-section">
                  <h2 className="reports-section-heading">ما تم إنجازه في الحصة</h2>

                  <div className="reports-fields-grid">
                    <label className="reports-field is-full">
                      <span className="reports-field-label is-prominent is-tone-hifz">
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>الحفظ الجديد اليوم</span>
                      </span>
                      <input
                        type="text"
                        className="reports-input"
                        value={draft.newHifzToday}
                        onChange={(e) => updateReportDraft({ newHifzToday: e.target.value })}
                        placeholder="مثال: سورة المطففين من آية ١ إلى آية ١٧"
                      />
                    </label>

                    <label className="reports-field is-full">
                      <span className="reports-field-label is-prominent is-tone-review">
                        <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>المراجعة اليوم</span>
                      </span>
                      <input
                        type="text"
                        className="reports-input"
                        value={draft.reviewToday}
                        onChange={(e) => updateReportDraft({ reviewToday: e.target.value })}
                        placeholder="مثال: سورة الانفطار والتكوير"
                      />
                    </label>

                    <div className="reports-field">
                      <div className="reports-field-head-inline">
                        <span className="reports-field-label is-prominent is-tone-tajweed">
                          <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>درس التجويد (اختياري)</span>
                        </span>
                        <select
                          className="reports-inline-select"
                          aria-label="اختيار سريع لدرس التجويد"
                          value=""
                          onChange={(e) => {
                            if (e.target.value) updateReportDraft({ tajweedLesson: e.target.value });
                          }}
                        >
                          <option value="">اختر درساً...</option>
                          {TAJWEED_TOPICS.map((t) => (
                            <option key={t.id} value={t.title}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        className="reports-input"
                        value={draft.tajweedLesson}
                        onChange={(e) => updateReportDraft({ tajweedLesson: e.target.value })}
                        placeholder="مثال: الحروف اللثوية أو الغنة"
                      />
                    </div>

                    <div className="reports-field">
                      <div className="reports-field-head-inline">
                        <span className="reports-field-label is-prominent is-tone-reading">
                          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>التأسيس القرائي (اختياري)</span>
                        </span>
                        <select
                          className="reports-inline-select"
                          aria-label="اختيار سريع لوحدة القراءة"
                          value=""
                          onChange={(e) => {
                            if (e.target.value) updateReportDraft({ readingLesson: e.target.value });
                          }}
                        >
                          <option value="">اختر وحدة...</option>
                          {READING_UNITS.map((u) => (
                            <option key={u.id} value={u.title}>
                              {u.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        className="reports-input"
                        value={draft.readingLesson}
                        onChange={(e) => updateReportDraft({ readingLesson: e.target.value })}
                        placeholder="مثال: حركة الفتح / السكون"
                      />
                    </div>
                  </div>
                </div>

            {/* 3. Next Session Assignments + Quick Teacher Guidance Chips */}
                <div className="reports-form-section">
                  <h2 className="reports-section-heading">المطلوب للحصة القادمة</h2>

                  <div className="reports-fields-grid">
                    <label className="reports-field is-full">
                      <span className="reports-field-label is-prominent is-tone-hifz">
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>الحفظ الجديد المطلوب</span>
                      </span>
                      <input
                        type="text"
                        className="reports-input"
                        value={draft.nextHifz}
                        onChange={(e) => updateReportDraft({ nextHifz: e.target.value })}
                        placeholder="مثال: سورة المطففين من آية ١٨ إلى نهاية السورة"
                      />
                    </label>

                    <label className="reports-field is-full">
                      <span className="reports-field-label is-prominent is-tone-review">
                        <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>المراجعة المطلوبة</span>
                      </span>
                      <input
                        type="text"
                        className="reports-input"
                        value={draft.nextReview}
                        onChange={(e) => updateReportDraft({ nextReview: e.target.value })}
                        placeholder="مثال: مراجعة النصف الأول من سورة المطففين والتركيز على المواضع المحددة"
                      />
                    </label>

                    <div className="reports-field is-full">
                      <span className="reports-field-label is-prominent is-tone-advice">
                        <MessageSquareQuote className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>توجيه المعلم لولي الأمر والطالب</span>
                      </span>
                      <textarea
                        className="reports-textarea"
                        rows={3}
                        value={draft.teacherNote}
                        onChange={(e) => updateReportDraft({ teacherNote: e.target.value })}
                        placeholder="توجيه مختصر حول طريقة المراجعة أو مواضع التشكيل التي تحتاج انتباهاً قبل الحصة القادمة..."
                      />
                      <div className="reports-quick-chips" aria-label="جمل توجيهية جاهزة">
                        {QUICK_TEACHER_NOTES.map((phrase) => (
                          <button
                            key={phrase}
                            type="button"
                            className="reports-quick-chip"
                            onClick={() => handleAppendTeacherNote(phrase)}
                          >
                            + {phrase}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

            {/* 4. Captured Mushaf Mistakes */}
                <div className="reports-form-section">
                  <div className="reports-section-header-row">
                    <h2 className="reports-section-heading">
                      مواضع الخطأ والتركيز ({toArabicDigits(draft.mistakes.length)})
                    </h2>
                    {draft.mistakes.length > 0 && (
                      <button
                        type="button"
                        className="reports-text-danger-btn"
                        onClick={clearReportMistakes}
                        title="حذف جميع الآيات الملتقطة من هذا التقرير"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تفريغ المواضع</span>
                      </button>
                    )}
                  </div>

                  {draft.mistakes.length === 0 ? (
                    <div className="reports-mistakes-empty">
                      <p>
                        لم تُلتقط آيات بعد. افتح المصحف الشريف، علّم بالقلم أو المظلِّل على مواضع الخطأ أثناء التسميع، ثم اضغط على الآية واختر <strong>«للتقرير»</strong> وتحديد النطاق لإرسالها هنا تلقائياً.
                      </p>
                      <button type="button" className="report-action-btn" onClick={onOpenMushaf}>
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                        <span>الانتقال للمصحف لالتقاط آية</span>
                      </button>
                    </div>
                  ) : (
                    <div className="reports-editor-surah-groups">
                      {surahMistakeGroups.map((group, groupIdx) => {
                        const ayahSummary = group.mistakes.map((m) => toArabicDigits(m.ayahNum)).join('، ');
                        return (
                          <section key={group.surahId} className="reports-editor-surah-group">
                            <div className="reports-editor-surah-head">
                              <div className="reports-editor-surah-title-wrap">
                                <span className="reports-editor-surah-title">
                                  سورة {group.surahName}
                                </span>
                                <span className="reports-editor-surah-badge">
                                  {formatArabicCountLabel(
                                    group.mistakes.length,
                                    'موضع واحد',
                                    'موضعان',
                                    'مواضع'
                                  )}
                                </span>
                                <span className="reports-editor-surah-ayahs">
                                  الآيات: {ayahSummary}
                                </span>
                              </div>

                              <div className="reports-editor-mistake-tools">
                                {surahMistakeGroups.length > 1 && (
                                  <>
                                    <button
                                      type="button"
                                      className="reports-icon-mini-btn"
                                      disabled={groupIdx === 0}
                                      onClick={() => moveSurahMistakesGroup(group.surahId, -1)}
                                      title="تقديم السورة للأعلى"
                                      aria-label="تقديم السورة للأعلى"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      className="reports-icon-mini-btn"
                                      disabled={groupIdx === surahMistakeGroups.length - 1}
                                      onClick={() => moveSurahMistakesGroup(group.surahId, 1)}
                                      title="تأخير السورة للأسفل"
                                      aria-label="تأخير السورة للأسفل"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  className="reports-icon-mini-btn is-danger"
                                  onClick={() => removeSurahMistakesGroup(group.surahId)}
                                  title={`إزالة جميع مواضع سورة ${group.surahName}`}
                                  aria-label={`إزالة جميع مواضع سورة ${group.surahName}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="reports-editor-mistakes-list">
                              {group.mistakes.map((mistake, idx) => {
                                const contextLabel = formatMistakeContextSummary(mistake);
                                return (
                                  <article key={mistake.id} className="reports-editor-mistake-card">
                                    <div className="reports-editor-mistake-top">
                                      <span className="reports-editor-mistake-meta">
                                        {toArabicDigits(idx + 1)}. الآية{' '}
                                        {toArabicDigits(mistake.ayahNum)} · ص{' '}
                                        {toArabicDigits(mistake.pageNum)}
                                        {contextLabel ? ` · ${contextLabel}` : ''}
                                      </span>

                                      <div className="reports-editor-mistake-tools">
                                        <button
                                          type="button"
                                          className="reports-icon-mini-btn"
                                          onClick={() =>
                                            handleJumpToMushafAyah(
                                              mistake.pageNum,
                                              mistake.surahId,
                                              mistake.ayahNum
                                            )
                                          }
                                          title="فتح هذه الآية في المصحف لتعديل العلامات وإعادة الالتقاط"
                                          aria-label="عرض الآية في المصحف"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          className="reports-icon-mini-btn is-danger"
                                          onClick={() => removeCapturedMistake(mistake.id)}
                                          title="إزالة هذه الآية من التقرير"
                                          aria-label="إزالة هذه الآية من التقرير"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    <div className="reports-editor-mistake-thumb">
                                      {mistake.prevImageDataUrl && !mistake.prevInImage && (
                                        <div className="report-sheet-visual-slice is-adjacent-prev">
                                          <span className="report-sheet-visual-slice-tag">
                                            {mistake.prevPageNum
                                              ? `الآية السابقة · ص ${toArabicDigits(mistake.prevPageNum)}`
                                              : 'الآية السابقة'}
                                          </span>
                                          <img
                                            src={mistake.prevImageDataUrl}
                                            alt={`سورة ${mistake.surahName} الآية السابقة ${mistake.prevAyahNum ?? ''}`}
                                          />
                                        </div>
                                      )}
                                      <img
                                        src={mistake.imageDataUrl}
                                        alt={`سورة ${mistake.surahName} الآية ${mistake.ayahNum} مع علامات المعلم`}
                                      />
                                      {mistake.nextImageDataUrl && !mistake.nextInImage && (
                                        <div className="report-sheet-visual-slice is-adjacent-next">
                                          <span className="report-sheet-visual-slice-tag">
                                            {mistake.nextPageNum
                                              ? `الآية التالية · ص ${toArabicDigits(mistake.nextPageNum)}`
                                              : 'الآية التالية'}
                                          </span>
                                          <img
                                            src={mistake.nextImageDataUrl}
                                            alt={`سورة ${mistake.surahName} الآية التالية ${mistake.nextAyahNum ?? ''}`}
                                          />
                                        </div>
                                      )}
                                    </div>

                                    <div
                                      className="reports-segmented-group is-compact"
                                      role="group"
                                      aria-label="تصنيف الملاحظة"
                                    >
                                      {CATEGORY_ORDER.map((cat) => {
                                        const active = mistake.category === cat;
                                        return (
                                          <button
                                            key={cat}
                                            type="button"
                                            className={`reports-seg-btn is-cat-${cat} ${
                                              active ? 'is-active' : ''
                                            }`}
                                            aria-pressed={active}
                                            onClick={() =>
                                              updateCapturedMistake(mistake.id, { category: cat })
                                            }
                                          >
                                            {MISTAKE_CATEGORY_LABELS[cat]}
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <input
                                      type="text"
                                      className="reports-input is-compact"
                                      value={mistake.note}
                                      onChange={(e) =>
                                        updateCapturedMistake(mistake.id, { note: e.target.value })
                                      }
                                      placeholder="ملاحظة المعلم على الموضع (اختياري)..."
                                    />

                                    <div
                                      className="reports-quick-chips"
                                      aria-label="جمل سريعة لملاحظة الموضع"
                                    >
                                      {QUICK_MISTAKE_NOTES.map((phrase) => (
                                        <button
                                          key={phrase}
                                          type="button"
                                          className="reports-quick-chip is-mini"
                                          onClick={() =>
                                            handleApplyMistakeQuickNote(
                                              mistake.id,
                                              mistake.note,
                                              phrase
                                            )
                                          }
                                        >
                                          + {phrase}
                                        </button>
                                      ))}
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 4. Whiteboard Visual Attachments */}
                <div className="reports-form-section">
                  <div className="reports-section-header-row">
                    <h2 className="reports-section-heading">
                      مرفقات السبورة والشرح ({toArabicDigits(draft.whiteboardAttachments.length)})
                    </h2>
                    <div className="reports-inline-actions-row">
                      {onOpenWhiteboard && (
                        <button
                          type="button"
                          className="reports-autofill-btn"
                          onClick={onOpenWhiteboard}
                          title="الانتقال إلى السبورة التفاعلية ثم إرفاق اللوحة بالتقرير"
                        >
                          <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>السبورة</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="reports-autofill-btn"
                        onClick={() => uploadBoardInputRef.current?.click()}
                        title="إرفاق صورة توضيحية أو لقطة شاشة من الجهاز"
                      >
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إرفاق صورة</span>
                      </button>
                      <input
                        ref={uploadBoardInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleUploadBoardImage(e)}
                      />
                    </div>
                  </div>

                  {draft.whiteboardAttachments.length === 0 ? (
                    <p className="reports-section-subhint">
                      يمكنك شرح قاعدة أو كلمة على <strong>السبورة التفاعلية</strong> ثم اختيار «إرفاق اللوحة في التقرير» لتظهر مباشرة داخل ورقة التقرير.
                    </p>
                  ) : (
                    <div className="reports-editor-mistakes-list">
                      {draft.whiteboardAttachments.map((att) => (
                        <article key={att.id} className="reports-editor-mistake-card">
                          <div className="reports-editor-mistake-top">
                            <input
                              type="text"
                              className="reports-input is-compact"
                              value={att.title}
                              onChange={(e) =>
                                updateWhiteboardAttachment(att.id, { title: e.target.value })
                              }
                              aria-label="عنوان لقطة السبورة"
                            />
                            <button
                              type="button"
                              className="reports-icon-mini-btn is-danger shrink-0"
                              onClick={() => removeWhiteboardAttachment(att.id)}
                              title="حذف المرفق"
                              aria-label="حذف المرفق"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="reports-editor-mistake-thumb is-board">
                            <img src={att.imageDataUrl} alt={att.title} />
                          </div>
                          <input
                            type="text"
                            className="reports-input is-compact"
                            value={att.note}
                            onChange={(e) =>
                              updateWhiteboardAttachment(att.id, { note: e.target.value })
                            }
                            placeholder="شرح مختصر تحت اللوحة (اختياري)..."
                          />
                        </article>
                      ))}
                    </div>
                  )}
                </div>

            {/* 6. Saved History (Collapsible) */}
            {history.length > 0 && (
              <div className="reports-form-section">
                <button
                  type="button"
                  className="reports-history-toggle"
                  onClick={() => setIsHistoryOpen((prev) => !prev)}
                  aria-expanded={isHistoryOpen}
                >
                  <span className="reports-history-toggle-label">
                    <History className="w-4 h-4 text-[#0032C4]" aria-hidden="true" />
                    <span>التقارير المحفوظة ({toArabicDigits(history.length)})</span>
                  </span>
                  {isHistoryOpen ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>

                {isHistoryOpen && (
                  <div className="reports-history-list">
                    {history.map((item) => (
                      <div key={item.id} className="reports-history-item">
                        <button
                          type="button"
                          className="reports-history-load-btn"
                          onClick={() => {
                            loadReportFromHistory(item.id);
                            showStatus(`تم فتح تقرير «${item.studentName.trim() || 'الطالب'}» من السجل`);
                          }}
                        >
                          <strong>{item.studentName.trim() || 'تقرير بدون اسم طالب'}</strong>
                          <span>
                            {item.surahSummary.trim() || 'بدون مقرر'} ·{' '}
                            {formatArabicReportDate(item.sessionDate)} · {RATING_LABELS[item.overallRating]} ·{' '}
                            {toArabicDigits(item.mistakes.length)} مواضع
                          </span>
                        </button>
                        <button
                          type="button"
                          className="reports-icon-mini-btn is-danger"
                          onClick={() => deleteReportFromHistory(item.id)}
                          title="حذف من السجل"
                          aria-label="حذف التقرير من السجل"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Left Column: Redesigned Print-Ready A4 Session Sheet */}
          <section className="reports-preview-column" aria-label="معاينة التقرير">
            <div className="reports-preview-toolbar">
              <span>معاينة ورقة التقرير الجاهزة للتصدير (A4)</span>
            </div>

            <div className="reports-a4-scroll-wrap">
              <div ref={reportSheetRef} className="report-sheet-paper">
                {/* Royal Cobalt Silk Brand Masthead */}
                <header className="report-sheet-header" data-report-block="true">
                  <div className="report-sheet-masthead">
                    <div className="report-sheet-masthead-inner">
                      <SafaraTypographyLogo
                        size="md"
                        showTagline={false}
                        interactive={false}
                        instanceId="safara-report-session-logo"
                      />
                      <div className="report-sheet-masthead-divider" aria-hidden="true" />
                      <div className="report-sheet-masthead-motto">
                        <span className="report-sheet-motto-star" aria-hidden="true">✦</span>
                        <span>الَّذِينَ آتَيْنَاهُمُ الْكِتَابَ يَتْلُونَهُ حَقَّ تِلَاوَتِهِ</span>
                        <span className="report-sheet-motto-star" aria-hidden="true">✦</span>
                      </div>
                    </div>
                  </div>

                  <div className="report-sheet-header-body">
                    <div className="report-sheet-title-band">
                      <div className="report-sheet-title-inline">
                        <h2 className="report-sheet-doc-title">تقرير الحصة اليومي</h2>
                        <span className="report-sheet-doc-subtitle">متابعة القرآن الكريم</span>
                      </div>
                      <span className="report-sheet-doc-date">
                        تاريخ الحصة: {formatArabicReportDate(draft.sessionDate)}
                      </span>
                    </div>
                    <div className={`report-sheet-meta-strip ${sessionMetaGridClass}`}>
                      <div className="report-meta-cell">
                        <span className="report-meta-label">الطالب</span>
                        <strong className="report-meta-value">
                          {draft.studentName.trim() || '—'}
                        </strong>
                      </div>
                      {sessionHasSurah && (
                        <div className="report-meta-cell">
                          <span className="report-meta-label">المقرر الحالي</span>
                          <strong className="report-meta-value">
                            {draft.surahSummary.trim()}
                          </strong>
                        </div>
                      )}
                      {sessionHasTeacher && (
                        <div className="report-meta-cell">
                          <span className="report-meta-label">المعلم / الحلقة</span>
                          <strong className="report-meta-value">
                            {draft.teacherName.trim()}
                          </strong>
                        </div>
                      )}
                      <div className="report-meta-cell">
                        <span className="report-meta-label">التقييم العام</span>
                        <span className={`report-rating-badge is-rating-${draft.overallRating}`}>
                          {RATING_LABELS[draft.overallRating]}
                        </span>
                      </div>
                    </div>

                    {activeSkillKeys.length > 0 && (
                      <div className={`report-sheet-skills-strip ${sessionSkillsGridClass}`}>
                        {activeSkillKeys.map((sk) => {
                          const val = draft.skillRatings[sk] ?? 0;
                          return (
                            <div key={sk} className="report-sheet-skill-cell">
                              <div className="report-sheet-skill-head">
                                <span>{REPORT_SKILL_LABELS[sk]}</span>
                                <strong>{toArabicDigits(val)} / ٥</strong>
                              </div>
                              <div className="report-sheet-skill-bar" aria-hidden="true">
                                <span
                                  className="report-sheet-skill-fill"
                                  style={{ width: `${(val / 5) * 100}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </header>

                <div className="report-sheet-body">
                  {/* Today's Progress */}
                  {hasCompletedSection && (
                    <section className="report-sheet-section" data-report-block="true">
                      <div className="report-sheet-section-head-line">
                        <div className="report-sheet-section-title-group">
                          <span className="report-sheet-num-badge" aria-hidden="true">
                            {toArabicDigits(completedSectionNum)}
                          </span>
                          <h3 className="report-sheet-section-title">ما تم إنجازه في الحصة</h3>
                        </div>
                      </div>
                      <div
                        className={
                          completedSessionEntries.length === 1
                            ? 'report-sheet-one-col'
                            : 'report-sheet-two-col'
                        }
                      >
                        {completedSessionEntries.map((entry, idx) => {
                          const isOddTrailing =
                            completedSessionEntries.length > 1 &&
                            completedSessionEntries.length % 2 === 1 &&
                            idx === completedSessionEntries.length - 1;
                          return (
                            <div
                              key={entry.label}
                              className={`report-sheet-box is-tone-${entry.tone} ${isOddTrailing ? 'is-span-full' : ''}`}
                            >
                              <div className="report-sheet-box-head">
                                <span className="report-sheet-box-icon-wrap" aria-hidden="true">
                                  {renderReportEntryIcon(entry.tone)}
                                </span>
                                <span className="report-sheet-box-label">{entry.label}</span>
                              </div>
                              <p className="report-sheet-box-text">{entry.value}</p>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Next Session Plan */}
                  {hasNextPlanSection && (
                    <section className="report-sheet-section" data-report-block="true">
                      <div className="report-sheet-section-head-line">
                        <div className="report-sheet-section-title-group">
                          <span className="report-sheet-num-badge" aria-hidden="true">
                            {toArabicDigits(nextPlanSectionNum)}
                          </span>
                          <h3 className="report-sheet-section-title">المطلوب للحصة القادمة</h3>
                        </div>
                      </div>
                      {nextSessionEntries.length > 0 && (
                        <div
                          className={
                            nextSessionEntries.length === 1
                              ? 'report-sheet-one-col'
                              : 'report-sheet-two-col'
                          }
                        >
                          {nextSessionEntries.map((entry) => (
                            <div key={entry.label} className={`report-sheet-box is-tone-${entry.tone}`}>
                              <div className="report-sheet-box-head">
                                <span className="report-sheet-box-icon-wrap" aria-hidden="true">
                                  {renderReportEntryIcon(entry.tone)}
                                </span>
                                <span className="report-sheet-box-label">{entry.label}</span>
                              </div>
                              <p className="report-sheet-box-text">{entry.value}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {draft.teacherNote.trim() && (
                        <div className="report-sheet-advice-box">
                          <div className="report-sheet-box-head">
                            <span className="report-sheet-box-icon-wrap" aria-hidden="true">
                              <MessageSquareQuote className="report-box-icon" strokeWidth={2.2} aria-hidden="true" />
                            </span>
                            <span className="report-sheet-box-label">توجيه المعلم للطالب وولي الأمر</span>
                          </div>
                          <p className="report-sheet-box-text">{draft.teacherNote.trim()}</p>
                        </div>
                      )}
                    </section>
                  )}

                  {/* Visual Ayah Mistakes */}
                  <section className="report-sheet-section">
                    <div className="report-sheet-section-head-line" data-report-block="true">
                      <div className="report-sheet-section-title-group">
                        <span className="report-sheet-num-badge" aria-hidden="true">
                          {toArabicDigits(mistakesSectionNum)}
                        </span>
                        <h3 className="report-sheet-section-title">مواضع تحتاج إلى تركيز ومراجعة</h3>
                      </div>
                      <span className="report-sheet-count-inline">
                        {draft.mistakes.length > 0
                          ? `عدد المواضع: ${toArabicDigits(draft.mistakes.length)}`
                          : 'إتقان بلا أخطاء'}
                      </span>
                    </div>

                    {draft.mistakes.length === 0 ? (
                      <div className="report-sheet-no-mistakes" data-report-block="true">
                        أتمّ الطالب التسميع دون تسجيل مواضع أخطاء في المصحف خلال هذه الحصة.
                      </div>
                    ) : (
                      <div className="report-sheet-surah-groups">
                        {surahMistakeGroups.map((group) => {
                          const ayahNumbersList = group.mistakes
                            .map((m) => toArabicDigits(m.ayahNum))
                            .join(' · ');
                          return (
                            <div key={group.surahId} className="report-sheet-surah-group">
                              <div
                                className="report-sheet-surah-group-head"
                                data-report-block="true"
                              >
                                <div className="report-sheet-surah-title-row">
                                  <span className="report-sheet-surah-name">
                                    سورة {group.surahName}
                                  </span>
                                  <span className="report-sheet-surah-meta-sep" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="report-sheet-surah-ayahs-text">
                                    {group.mistakes.length === 1
                                      ? `الآية ${ayahNumbersList}`
                                      : `الآيات: ${ayahNumbersList}`}
                                  </span>
                                </div>
                                <span className="report-sheet-surah-count-text">
                                  {formatArabicCountLabel(
                                    group.mistakes.length,
                                    'موضع واحد',
                                    'موضعان',
                                    'مواضع'
                                  )}
                                </span>
                              </div>

                              <div className="report-sheet-mistakes-stack">
                                {group.mistakes.map((mistake, idx) => {
                                  const hasPrevVisual = Boolean(
                                    mistake.prevImageDataUrl && !mistake.prevInImage
                                  );
                                  const hasNextVisual = Boolean(
                                    mistake.nextImageDataUrl && !mistake.nextInImage
                                  );
                                  const showPrevFallbackText = Boolean(
                                    !hasPrevVisual && mistake.prevAyahText && !mistake.prevInImage
                                  );
                                  const showNextFallbackText = Boolean(
                                    !hasNextVisual && mistake.nextAyahText && !mistake.nextInImage
                                  );
                                  return (
                                    <article
                                      key={mistake.id}
                                      className="report-sheet-mistake-item is-grouped"
                                      data-report-block="true"
                                    >
                                      <div className="report-sheet-mistake-head">
                                        <span className="report-sheet-mistake-ref">
                                          {toArabicDigits(idx + 1)}. الآية{' '}
                                          {toArabicDigits(mistake.ayahNum)} · صفحة{' '}
                                          {toArabicDigits(mistake.pageNum)}
                                        </span>
                                        <span
                                          className={`report-sheet-mistake-tag is-cat-${mistake.category}`}
                                        >
                                          {MISTAKE_CATEGORY_LABELS[mistake.category]}
                                        </span>
                                      </div>

                                      {showPrevFallbackText && (
                                        <div className="report-sheet-context-ayah is-prev">
                                          <span className="report-sheet-context-badge">
                                            الآية السابقة ({toArabicDigits(mistake.prevAyahNum ?? 0)})
                                          </span>
                                          <span className="report-sheet-context-text">
                                            {mistake.prevAyahText}
                                          </span>
                                        </div>
                                      )}

                                      <div className="report-sheet-mistake-visual">
                                        {hasPrevVisual && mistake.prevImageDataUrl && (
                                          <div className="report-sheet-visual-slice is-adjacent-prev">
                                            <span className="report-sheet-visual-slice-tag">
                                              {mistake.prevPageNum
                                                ? `من صفحة ${toArabicDigits(mistake.prevPageNum)}`
                                                : 'الآية السابقة'}
                                            </span>
                                            <img
                                              src={mistake.prevImageDataUrl}
                                              alt={`سورة ${mistake.surahName} الآية السابقة ${mistake.prevAyahNum ?? ''}`}
                                            />
                                          </div>
                                        )}
                                        <img
                                          src={mistake.imageDataUrl}
                                          alt={`سورة ${mistake.surahName} الآية ${mistake.ayahNum}`}
                                        />
                                        {hasNextVisual && mistake.nextImageDataUrl && (
                                          <div className="report-sheet-visual-slice is-adjacent-next">
                                            <span className="report-sheet-visual-slice-tag">
                                              {mistake.nextPageNum
                                                ? `تكملة من صفحة ${toArabicDigits(mistake.nextPageNum)}`
                                                : 'الآية التالية'}
                                            </span>
                                            <img
                                              src={mistake.nextImageDataUrl}
                                              alt={`سورة ${mistake.surahName} الآية التالية ${mistake.nextAyahNum ?? ''}`}
                                            />
                                          </div>
                                        )}
                                      </div>

                                      {showNextFallbackText && (
                                        <div className="report-sheet-context-ayah is-next">
                                          <span className="report-sheet-context-badge">
                                            الآية التالية ({toArabicDigits(mistake.nextAyahNum ?? 0)})
                                          </span>
                                          <span className="report-sheet-context-text">
                                            {mistake.nextAyahText}
                                          </span>
                                        </div>
                                      )}

                                      {mistake.note.trim() && (
                                        <p className="report-sheet-mistake-note">
                                          <strong>ملاحظة المعلم:</strong> {mistake.note.trim()}
                                        </p>
                                      )}
                                    </article>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Whiteboard & Visual Explanation Snapshots */}
                  {hasWhiteboardAttachments && (
                    <section className="report-sheet-section">
                      <div className="report-sheet-section-head-line" data-report-block="true">
                        <div className="report-sheet-section-title-group">
                          <span className="report-sheet-num-badge" aria-hidden="true">
                            {toArabicDigits(whiteboardSectionNum)}
                          </span>
                          <h3 className="report-sheet-section-title">لقطات الشرح من السبورة التفاعلية</h3>
                        </div>
                        <span className="report-sheet-count-inline">
                          عدد اللقطات: {toArabicDigits(draft.whiteboardAttachments.length)}
                        </span>
                      </div>

                      <div className="report-sheet-mistakes-stack">
                        {draft.whiteboardAttachments.map((att, idx) => (
                          <article
                            key={att.id}
                            className="report-sheet-mistake-item"
                            data-report-block="true"
                          >
                            <div className="report-sheet-mistake-head">
                              <span className="report-sheet-mistake-ref">
                                {toArabicDigits(idx + 1)}. {att.title}
                              </span>
                            </div>
                            <div className="report-sheet-mistake-visual is-board">
                              <img src={att.imageDataUrl} alt={att.title} />
                            </div>
                            {att.note.trim() && (
                              <p className="report-sheet-mistake-note">
                                <strong>توضيح:</strong> {att.note.trim()}
                              </p>
                            )}
                          </article>
                        ))}
                      </div>
                    </section>
                  )}
                </div>

                <footer className="report-sheet-footer" data-report-block="true">
                  <span className="report-sheet-footer-brand">
                    <SafaraFooterMark />
                    <span>منصة تِلَاوَتِهِ لتعليم القرآن الكريم</span>
                  </span>
                  <span className="report-sheet-footer-date">
                    تقرير متابعة قرآنية لولي الأمر
                  </span>
                </footer>
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* ==============================================================
           AGGREGATED WEEKLY / MONTHLY STUDENT SUMMARY MODE
           ============================================================== */
        <div className="reports-workspace-grid">
          <section className="reports-editor-column" aria-label="إعدادات التقرير المجمّع">
            <div className="reports-form-section">
              <h2 className="reports-section-heading">نطاق التقرير المجمّع</h2>

              <label className="reports-field">
                <span className="reports-field-label">اختر الطالب</span>
                <select
                  className="reports-input"
                  value={summaryStudentName}
                  onChange={(e) => setSummaryStudentName(e.target.value)}
                >
                  {knownStudentNames.length === 0 && (
                    <option value="">لا توجد تقارير بأسماء طلاب بعد</option>
                  )}
                  {knownStudentNames.map((stuName) => (
                    <option key={stuName} value={stuName}>
                      {stuName}
                    </option>
                  ))}
                </select>
              </label>

              <div className="reports-field">
                <span className="reports-field-label">الفترة الزمنية</span>
                <div className="reports-segmented-group is-compact" role="group" aria-label="الفترة الزمنية">
                  {(['7d', '30d', 'all'] as SummaryPeriodKey[]).map((periodKey) => {
                    const active = summaryPeriod === periodKey;
                    return (
                      <button
                        key={periodKey}
                        type="button"
                        className={`reports-seg-btn ${active ? 'is-active is-rating-excellent' : ''}`}
                        aria-pressed={active}
                        onClick={() => setSummaryPeriod(periodKey)}
                      >
                        {periodKey === '7d'
                          ? 'أسبوعي (٧ أيام)'
                          : periodKey === '30d'
                          ? 'شهري (٣٠ يوماً)'
                          : 'كل السجل'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="reports-checkbox-row">
                <input
                  type="checkbox"
                  checked={summaryIncludeDraft}
                  onChange={(e) => setSummaryIncludeDraft(e.target.checked)}
                />
                <span>تضمين مسودة الحصة المفتوحة حالياً إن كانت لنفس الطالب</span>
              </label>
            </div>

            <div className="reports-form-section">
              <h2 className="reports-section-heading">خلاصة المعلم للفترة (اختياري)</h2>
              <textarea
                className="reports-textarea"
                rows={4}
                value={summaryTeacherNote}
                onChange={(e) => setSummaryTeacherNote(e.target.value)}
                placeholder="اكتب خلاصة تقييم مستوى الطالب خلال الأسبوع أو الشهر وتوجيهات المرحلة القادمة..."
              />
              <div className="reports-quick-chips">
                {QUICK_TEACHER_NOTES.slice(0, 3).map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    className="reports-quick-chip"
                    onClick={() =>
                      setSummaryTeacherNote((prev) =>
                        prev.includes(phrase) ? prev : prev.trim() ? `${prev.trim()}\n${phrase}` : phrase
                      )
                    }
                  >
                    + {phrase}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="reports-preview-column" aria-label="معاينة التقرير المجمّع">
            <div className="reports-preview-toolbar">
              <span>معاينة التقرير المجمّع الجاهز للتصدير (A4)</span>
            </div>

            <div className="reports-a4-scroll-wrap">
              <div ref={reportSheetRef} className="report-sheet-paper">
                <header className="report-sheet-header" data-report-block="true">
                  <div className="report-sheet-masthead is-summary">
                    <div className="report-sheet-masthead-inner">
                      <SafaraTypographyLogo
                        size="md"
                        showTagline={false}
                        interactive={false}
                        instanceId="safara-report-summary-logo"
                      />
                      <div className="report-sheet-masthead-divider" aria-hidden="true" />
                      <div className="report-sheet-masthead-motto">
                        <span className="report-sheet-motto-star" aria-hidden="true">✦</span>
                        <span>الَّذِينَ آتَيْنَاهُمُ الْكِتَابَ يَتْلُونَهُ حَقَّ تِلَاوَتِهِ</span>
                        <span className="report-sheet-motto-star" aria-hidden="true">✦</span>
                      </div>
                    </div>
                  </div>

                  <div className="report-sheet-header-body">
                    <div className="report-sheet-title-band">
                      <div className="report-sheet-title-inline">
                        <h2 className="report-sheet-doc-title">التقرير الدوري المجمّع</h2>
                        <span className="report-sheet-doc-subtitle">متابعة القرآن الكريم</span>
                      </div>
                      <span className="report-sheet-doc-date">
                        {SUMMARY_PERIOD_LABELS[summaryPeriod]}
                      </span>
                    </div>
                    <div
                      className={`report-sheet-meta-strip ${
                        summaryHasTeacher ? '' : 'is-three-col'
                      }`}
                    >
                      <div className="report-meta-cell">
                        <span className="report-meta-label">الطالب</span>
                        <strong className="report-meta-value">
                          {aggregatedSummary?.studentName || '—'}
                        </strong>
                      </div>
                      <div className="report-meta-cell">
                        <span className="report-meta-label">نطاق التواريخ</span>
                        <strong className="report-meta-value">
                          {aggregatedSummary?.dateRangeLabel || '—'}
                        </strong>
                      </div>
                      {summaryHasTeacher && (
                        <div className="report-meta-cell">
                          <span className="report-meta-label">المعلم / الحلقة</span>
                          <strong className="report-meta-value">
                            {summaryTeacherName}
                          </strong>
                        </div>
                      )}
                      <div className="report-meta-cell">
                        <span className="report-meta-label">المستوى الغالب</span>
                        {aggregatedSummary && aggregatedSummary.totalSessions > 0 ? (
                          <span
                            className={`report-rating-badge is-rating-${aggregatedSummary.dominantRating}`}
                          >
                            {RATING_LABELS[aggregatedSummary.dominantRating]}
                          </span>
                        ) : (
                          <strong className="report-meta-value">—</strong>
                        )}
                      </div>
                    </div>
                  </div>
                </header>

                <div className="report-sheet-body">
                  {!aggregatedSummary || aggregatedSummary.totalSessions === 0 ? (
                    <div className="report-sheet-no-mistakes is-neutral" data-report-block="true">
                      لا توجد حصص مسجلة لهذا الطالب ضمن الفترة المحددة بعد. جرّب اختيار «كل السجل» أو حفظ تقارير الحصص أولاً.
                    </div>
                  ) : (
                    <>
                      {/* KPI Summary Strip */}
                      <section className="report-sheet-section" data-report-block="true">
                        <div className="report-sheet-section-head-line">
                          <div className="report-sheet-section-title-group">
                            <span className="report-sheet-num-badge" aria-hidden="true">
                              ١
                            </span>
                            <h3 className="report-sheet-section-title">مؤشرات الأداء خلال الفترة</h3>
                          </div>
                        </div>
                        <div className="report-summary-kpi-grid">
                          <div className="report-summary-kpi-cell">
                            <span className="report-meta-label">عدد الحصص المنجزة</span>
                            <strong className="report-summary-kpi-val">
                              {toArabicDigits(aggregatedSummary.totalSessions)}
                            </strong>
                          </div>
                          <div className="report-summary-kpi-cell">
                            <span className="report-meta-label">متوسط تقييم المهارات</span>
                            <strong className="report-summary-kpi-val">
                              {aggregatedSummary.overallSkillAvg !== null
                                ? `${toArabicDigits(aggregatedSummary.overallSkillAvg.toFixed(1))} / ٥`
                                : RATING_LABELS[aggregatedSummary.dominantRating]}
                            </strong>
                          </div>
                          <div className="report-summary-kpi-cell">
                            <span className="report-meta-label">مواضع التركيز المسجلة</span>
                            <strong className="report-summary-kpi-val">
                              {toArabicDigits(aggregatedSummary.totalMistakes)}
                            </strong>
                          </div>
                          <div className="report-summary-kpi-cell">
                            <span className="report-meta-label">أكثر مجال يحتاج انتباهاً</span>
                            <strong className="report-summary-kpi-val is-text">
                              {aggregatedSummary.topMistakeCategory
                                ? MISTAKE_CATEGORY_LABELS[aggregatedSummary.topMistakeCategory]
                                : 'إتقان بلا أخطاء'}
                            </strong>
                          </div>
                        </div>

                        {/* Skill averages + Mistake Category breakdown */}
                        {(Object.keys(aggregatedSummary.skillAverages).length > 0 ||
                          aggregatedSummary.totalMistakes > 0) && (
                          <div
                            className={
                              Object.keys(aggregatedSummary.skillAverages).length > 0 &&
                              aggregatedSummary.totalMistakes > 0
                                ? 'report-sheet-two-col'
                                : 'report-sheet-one-col'
                            }
                          >
                            {Object.keys(aggregatedSummary.skillAverages).length > 0 && (
                              <div className="report-sheet-box">
                                <span className="report-sheet-box-label">متوسط المهارات التفصيلي</span>
                                <div className="report-summary-bars-list">
                                  {REPORT_SKILL_ORDER.map((sk) => {
                                    const stat = aggregatedSummary.skillAverages[sk];
                                    if (!stat) return null;
                                    return (
                                      <div key={sk} className="report-summary-bar-row">
                                        <div className="report-summary-bar-label-line">
                                          <span>{REPORT_SKILL_LABELS[sk]}</span>
                                          <strong>{toArabicDigits(stat.avg.toFixed(1))} / ٥</strong>
                                        </div>
                                        <div className="report-sheet-skill-bar" aria-hidden="true">
                                          <span
                                            className="report-sheet-skill-fill"
                                            style={{ width: `${(stat.avg / 5) * 100}%` }}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {aggregatedSummary.totalMistakes > 0 && (
                              <div className="report-sheet-box">
                                <span className="report-sheet-box-label">توزيع الملاحظات حسب النوع</span>
                                <div className="report-summary-bars-list">
                                  {CATEGORY_ORDER.map((cat) => {
                                    const count = aggregatedSummary.mistakeCounts[cat];
                                    const pct = Math.round(
                                      (count / Math.max(1, aggregatedSummary.totalMistakes)) * 100
                                    );
                                    return (
                                      <div key={cat} className="report-summary-bar-row">
                                        <div className="report-summary-bar-label-line">
                                          <span>{MISTAKE_CATEGORY_LABELS[cat]}</span>
                                          <strong>
                                            {toArabicDigits(count)} ({toArabicDigits(pct)}٪)
                                          </strong>
                                        </div>
                                        <div className="report-sheet-skill-bar" aria-hidden="true">
                                          <span
                                            className={`report-sheet-skill-fill is-cat-${cat}`}
                                            style={{ width: `${pct}%` }}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </section>

                      {/* Chronological Session Log */}
                      <section className="report-sheet-section">
                        <div className="report-sheet-section-head-line" data-report-block="true">
                          <div className="report-sheet-section-title-group">
                            <span className="report-sheet-num-badge" aria-hidden="true">
                              ٢
                            </span>
                            <h3 className="report-sheet-section-title">سجل الحصص والإنجاز</h3>
                          </div>
                          <span className="report-sheet-count-inline">
                            {toArabicDigits(aggregatedSummary.totalSessions)} حصص
                          </span>
                        </div>

                        <div className="report-summary-sessions-stack">
                          {aggregatedSummary.sessions.map((session, idx) => (
                            <article
                              key={session.id}
                              className="report-summary-session-card"
                              data-report-block="true"
                            >
                              <div className="report-summary-session-head">
                                <div className="report-summary-session-title">
                                  <strong>
                                    {toArabicDigits(idx + 1)}. {formatArabicReportDate(session.sessionDate)}
                                  </strong>
                                  {session.surahSummary.trim() && (
                                    <span> · {session.surahSummary.trim()}</span>
                                  )}
                                </div>
                                <div className="report-summary-session-meta">
                                  <span className={`report-rating-badge is-compact is-rating-${session.overallRating}`}>
                                    {RATING_LABELS[session.overallRating]}
                                  </span>
                                  <span>
                                    {session.mistakes.length > 0
                                      ? `${toArabicDigits(session.mistakes.length)} مواضع تركيز`
                                      : 'بلا أخطاء'}
                                  </span>
                                </div>
                              </div>

                              <div className="report-summary-session-body">
                                {session.newHifzToday.trim() && (
                                  <div className="report-summary-session-row">
                                    <span className="report-summary-inline-tag is-tone-hifz">الحفظ الجديد</span>
                                    <span>{session.newHifzToday.trim()}</span>
                                  </div>
                                )}
                                {session.reviewToday.trim() && (
                                  <div className="report-summary-session-row">
                                    <span className="report-summary-inline-tag is-tone-review">المراجعة</span>
                                    <span>{session.reviewToday.trim()}</span>
                                  </div>
                                )}
                                {(session.tajweedLesson.trim() || session.readingLesson.trim()) && (
                                  <div className="report-summary-session-row">
                                    <span className="report-summary-inline-tag is-tone-lessons">الدروس</span>
                                    <span>
                                      {[session.tajweedLesson.trim(), session.readingLesson.trim()]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>

                      {/* Closing Plan & Advice */}
                      {(aggregatedSummary.latestNextHifz ||
                        aggregatedSummary.latestNextReview ||
                        summaryTeacherNote.trim() ||
                        aggregatedSummary.latestTeacherNote) && (
                        <section className="report-sheet-section" data-report-block="true">
                          <div className="report-sheet-section-head-line">
                            <div className="report-sheet-section-title-group">
                              <span className="report-sheet-num-badge" aria-hidden="true">
                                ٣
                              </span>
                              <h3 className="report-sheet-section-title">
                                الخطة والتوجيه للفترة القادمة
                              </h3>
                            </div>
                          </div>
                          {(aggregatedSummary.latestNextHifz || aggregatedSummary.latestNextReview) && (
                            <div
                              className={
                                aggregatedSummary.latestNextHifz && aggregatedSummary.latestNextReview
                                  ? 'report-sheet-two-col'
                                  : 'report-sheet-one-col'
                              }
                            >
                              {aggregatedSummary.latestNextHifz && (
                                <div className="report-sheet-box is-tone-hifz">
                                  <div className="report-sheet-box-head">
                                    <span className="report-sheet-box-icon-wrap" aria-hidden="true">
                                      {renderReportEntryIcon('hifz')}
                                    </span>
                                    <span className="report-sheet-box-label">الحفظ الجديد القادم</span>
                                  </div>
                                  <p className="report-sheet-box-text">
                                    {aggregatedSummary.latestNextHifz}
                                  </p>
                                </div>
                              )}
                              {aggregatedSummary.latestNextReview && (
                                <div className="report-sheet-box is-tone-review">
                                  <div className="report-sheet-box-head">
                                    <span className="report-sheet-box-icon-wrap" aria-hidden="true">
                                      {renderReportEntryIcon('review')}
                                    </span>
                                    <span className="report-sheet-box-label">المراجعة القادمة</span>
                                  </div>
                                  <p className="report-sheet-box-text">
                                    {aggregatedSummary.latestNextReview}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          {(summaryTeacherNote.trim() || aggregatedSummary.latestTeacherNote) && (
                            <div className="report-sheet-advice-box">
                              <div className="report-sheet-box-head">
                                <span className="report-sheet-box-icon-wrap" aria-hidden="true">
                                  <MessageSquareQuote className="report-box-icon" strokeWidth={2.2} aria-hidden="true" />
                                </span>
                                <span className="report-sheet-box-label">خلاصة وتوجيه المعلم</span>
                              </div>
                              <p className="report-sheet-box-text">
                                {summaryTeacherNote.trim() || aggregatedSummary.latestTeacherNote}
                              </p>
                            </div>
                          )}
                        </section>
                      )}
                    </>
                  )}
                </div>

                <footer className="report-sheet-footer" data-report-block="true">
                  <span className="report-sheet-footer-brand">
                    <SafaraFooterMark />
                    <span>منصة تِلَاوَتِهِ لتعليم القرآن الكريم</span>
                  </span>
                  <span className="report-sheet-footer-date">
                    ملخص متابعة الأداء الدوري
                  </span>
                </footer>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
};

export default ReportsProgram;
