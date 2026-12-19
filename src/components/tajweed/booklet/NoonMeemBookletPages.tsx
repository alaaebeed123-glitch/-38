import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { toArabicDigits } from '../../../utils/mushafData';
import { DIACRITIC_RE } from '../../../utils/lathawiyaChallenge';
import {
  NOON_MEEM_LETTER_POOL,
  isMeemShaddahTile,
  isNoonShaddahTile,
  tokenizeNoonMeem,
} from '../../../utils/noonMeemChallenge';
import { SafaraTypographyLogo } from '../../SafaraTypographyLogo';
import {
  MAX_SINGLE_PAGE_HOMEWORK_AYAHS,
  isBookletPageOverflowing,
} from './bookletLayoutGuard';
import type { TajweedBookletOptions } from './tajweedBookletTypes';

interface NoonMeemBookletPagesProps {
  options: TajweedBookletOptions;
  previewScale?: number;
  onPageCountChange?: (pageCount: number) => void;
}

type HighlightTheme = 'emerald' | 'amber';
type HighlightMode = 'circle' | 'pill';

interface HighlightSpanSpec {
  start: number;
  end: number;
  theme: HighlightTheme;
}

interface MeasuredHighlightBox {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  theme: HighlightTheme;
}

const LETTER_EXERCISE_POOL: ReadonlyArray<{
  letter: string;
  isTarget: boolean;
  theme?: HighlightTheme;
}> = NOON_MEEM_LETTER_POOL.map((letter) => {
  const isNoon = isNoonShaddahTile(letter);
  const isMeem = isMeemShaddahTile(letter);
  return {
    letter,
    isTarget: isNoon || isMeem,
    theme: isNoon ? 'emerald' : isMeem ? 'amber' : undefined,
  };
});

// Selected strictly from NOON_MEEM_WORD_BANK (Quran-only)
const WORD_EXERCISE_ITEMS: ReadonlyArray<{ word: string; has: boolean }> = [
  { word: 'إِنَّ', has: true },
  { word: 'سَلَامٌ', has: false },
  { word: 'ثُمَّ', has: true },
  { word: 'نَصْرُ', has: false },
  { word: 'النَّاسِ', has: true },
  { word: 'لَمْ', has: false },
  { word: 'عَمَّ', has: true },
  { word: 'مُحَمَّدٌ', has: true },
];

interface ContrastPairWord {
  word: string;
  isNoonMeem: boolean;
}

interface ContrastQuizItem {
  pairLabel: string;
  theme: HighlightTheme;
  options: [ContrastPairWord, ContrastPairWord];
}

// Exact 6 minimal pairs taught in Lesson 2 (3 columns x 2 rows)
const CONTRAST_QUIZ_ITEMS: ReadonlyArray<ContrastQuizItem> = [
  {
    pairLabel: 'نّ ≠ ن',
    theme: 'emerald',
    options: [
      { word: 'أَنَّا', isNoonMeem: true },
      { word: 'أَنَا', isNoonMeem: false },
    ],
  },
  {
    pairLabel: 'مّ ≠ م',
    theme: 'amber',
    options: [
      { word: 'عَمَلَ', isNoonMeem: false },
      { word: 'عَمَّ', isNoonMeem: true },
    ],
  },
  {
    pairLabel: 'نّ ≠ ن',
    theme: 'emerald',
    options: [
      { word: 'مَنَّ', isNoonMeem: true },
      { word: 'مَنْ', isNoonMeem: false },
    ],
  },
  {
    pairLabel: 'مّ ≠ م',
    theme: 'amber',
    options: [
      { word: 'جَمَعَ', isNoonMeem: false },
      { word: 'جَمًّا', isNoonMeem: true },
    ],
  },
  {
    pairLabel: 'نّ ≠ ن',
    theme: 'emerald',
    options: [
      { word: 'النَّارَ', isNoonMeem: true },
      { word: 'نَارًا', isNoonMeem: false },
    ],
  },
  {
    pairLabel: 'مّ ≠ م',
    theme: 'amber',
    options: [
      { word: 'لَمْ', isNoonMeem: false },
      { word: 'لَمَّا', isNoonMeem: true },
    ],
  },
];

interface QuranExerciseAyah {
  surah: string;
  ayahNum: string;
  text: string;
}

// Authentic Uthmani Mushaf verses from public/data/quran_hafs_v18.json
const QURAN_EXERCISE_AYAHS: ReadonlyArray<QuranExerciseAyah> = [
  {
    surah: 'الناس',
    ayahNum: '٦',
    text: 'مِنَ ٱلۡجِنَّةِ وَٱلنَّاسِ',
  },
  {
    surah: 'النبإ',
    ayahNum: '١',
    text: 'عَمَّ يَتَسَآءَلُونَ',
  },
  {
    surah: 'التكاثر',
    ayahNum: '٨',
    text: 'ثُمَّ لَتُسۡـَٔلُنَّ يَوۡمَئِذٍ عَنِ ٱلنَّعِيمِ',
  },
  {
    surah: 'المسد',
    ayahNum: '٤',
    text: 'وَٱمۡرَأَتُهُۥ حَمَّالَةَ ٱلۡحَطَبِ',
  },
];

/**
 * Collects character index spans ONLY for Noon ('ن') and Meem ('م')
 * that carry a Shaddah ('\u0651') in their combining diacritic cluster.
 */
function collectNoonMeemSpans(text: string): HighlightSpanSpec[] {
  const spans: HighlightSpanSpec[] = [];
  const chars = Array.from(text);

  let pos = 0;
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    const chLen = ch.length;
    if (DIACRITIC_RE.test(ch)) {
      pos += chLen;
      i += 1;
      continue;
    }

    const start = pos;
    let end = pos + chLen;
    let hasShaddah = false;
    let j = i + 1;
    while (j < chars.length && DIACRITIC_RE.test(chars[j])) {
      if (chars[j] === '\u0651') {
        hasShaddah = true;
      }
      end += chars[j].length;
      j += 1;
    }

    if ((ch === 'ن' || ch === 'م') && hasShaddah) {
      spans.push({
        start,
        end,
        theme: ch === 'ن' ? 'emerald' : 'amber',
      });
    }

    pos = end;
    i = j;
  }

  return spans;
}

function countTargetLetters(text: string): number {
  return tokenizeNoonMeem(text).filter((u) => u.type === 'letter' && u.isTarget).length;
}

function mergeLineRects(
  rects: DOMRectList
): Array<{ left: number; top: number; right: number; bottom: number }> {
  const out: Array<{ left: number; top: number; right: number; bottom: number }> = [];
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (r.width <= 0.2 || r.height <= 0.2) continue;
    const prev = out[out.length - 1];
    if (prev && Math.abs(r.top - prev.top) < Math.min(r.height, prev.bottom - prev.top) * 0.5) {
      prev.left = Math.min(prev.left, r.left);
      prev.top = Math.min(prev.top, r.top);
      prev.right = Math.max(prev.right, r.right);
      prev.bottom = Math.max(prev.bottom, r.bottom);
    } else {
      out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
  }
  return out;
}

const UnbrokenHighlightedText: React.FC<{
  text: string;
  highlight: boolean;
  mode: HighlightMode;
  className?: string;
  block?: boolean;
  remeasureKey?: number | string;
}> = ({
  text,
  highlight,
  mode,
  className = '',
  block = false,
  remeasureKey = 1,
}) => {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [boxes, setBoxes] = useState<MeasuredHighlightBox[]>([]);
  const [fontTick, setFontTick] = useState(0);

  useEffect(() => {
    if (!highlight || typeof document === 'undefined' || !('fonts' in document)) return;
    let cancelled = false;
    document.fonts.ready
      .then(() => {
        if (!cancelled) {
          setFontTick((n) => n + 1);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [highlight]);

  const measureBoxes = useCallback(() => {
    if (!highlight) {
      setBoxes([]);
      return;
    }

    const wrapEl = wrapRef.current;
    const textEl = textRef.current;
    const textNode = textEl?.firstChild;
    if (!wrapEl || !textEl || !textNode || textNode.nodeType !== Node.TEXT_NODE) {
      setBoxes([]);
      return;
    }

    const wrapRect = wrapEl.getBoundingClientRect();
    if (wrapRect.width <= 0 || wrapRect.height <= 0) {
      setBoxes([]);
      return;
    }

    const pageEl = wrapEl.closest('.tajweed-bk-page') as HTMLElement | null;
    let scaleX = 1;
    let scaleY = 1;
    if (pageEl && pageEl.offsetWidth > 0 && pageEl.offsetHeight > 0) {
      const pageRect = pageEl.getBoundingClientRect();
      scaleX = pageRect.width / pageEl.offsetWidth;
      scaleY = pageRect.height / pageEl.offsetHeight;
    } else if (wrapEl.offsetWidth > 0 && wrapEl.offsetHeight > 0) {
      scaleX = wrapRect.width / wrapEl.offsetWidth;
      scaleY = wrapRect.height / wrapEl.offsetHeight;
    }

    if (scaleX <= 0) scaleX = 1;
    if (scaleY <= 0) scaleY = 1;

    const spans = collectNoonMeemSpans(text);
    if (spans.length === 0) {
      setBoxes([]);
      return;
    }

    const nextBoxes: MeasuredHighlightBox[] = [];
    const range = document.createRange();

    for (let sIdx = 0; sIdx < spans.length; sIdx++) {
      const span = spans[sIdx];
      try {
        range.setStart(textNode, span.start);
        range.setEnd(textNode, span.end);
      } catch {
        continue;
      }

      const merged = mergeLineRects(range.getClientRects());
      for (let rIdx = 0; rIdx < merged.length; rIdx++) {
        const rect = merged[rIdx];
        const rawW = (rect.right - rect.left) / scaleX;
        const rawH = (rect.bottom - rect.top) / scaleY;
        const rawLeft = (rect.left - wrapRect.left) / scaleX;
        const rawTop = (rect.top - wrapRect.top) / scaleY;

        if (rawW <= 0.5 || rawH <= 0.5) continue;

        if (mode === 'circle') {
          const padX = Math.max(3.5, Math.min(6, rawW * 0.24));
          const targetH = Math.max(19, Math.min(26, rawH * 0.62));
          const boxW = Math.max(19, rawW + padX * 2);
          const centerX = rawLeft + rawW / 2;
          const centerY = rawTop + rawH / 2;
          nextBoxes.push({
            key: `${sIdx}-${rIdx}`,
            left: centerX - boxW / 2,
            top: centerY - targetH / 2,
            width: boxW,
            height: targetH,
            theme: span.theme,
          });
        } else {
          const padX = Math.max(2.5, Math.min(4.5, rawW * 0.18));
          const targetH = Math.max(18, Math.min(28, rawH * 0.64));
          const boxW = Math.max(16, rawW + padX * 2);
          const centerX = rawLeft + rawW / 2;
          const centerY = rawTop + rawH / 2;
          nextBoxes.push({
            key: `${sIdx}-${rIdx}`,
            left: centerX - boxW / 2,
            top: centerY - targetH / 2,
            width: boxW,
            height: targetH,
            theme: span.theme,
          });
        }
      }
    }

    setBoxes(nextBoxes);
  }, [highlight, mode, text]);

  useLayoutEffect(() => {
    measureBoxes();
  }, [measureBoxes, fontTick, remeasureKey]);

  useEffect(() => {
    const wrapEl = wrapRef.current;
    if (!highlight || !wrapEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      measureBoxes();
    });
    ro.observe(wrapEl);
    return () => ro.disconnect();
  }, [highlight, measureBoxes]);

  return (
    <span
      ref={wrapRef}
      dir="rtl"
      className={`tajweed-bk-hl-wrap ${block ? 'is-block' : ''} ${className}`.trim()}
    >
      {boxes.map((b) => (
        <span
          key={b.key}
          aria-hidden="true"
          className={`tajweed-bk-hl-box is-${mode} is-${b.theme}`}
          style={{
            left: `${b.left.toFixed(1)}px`,
            top: `${b.top.toFixed(1)}px`,
            width: `${b.width.toFixed(1)}px`,
            height: `${b.height.toFixed(1)}px`,
          }}
        />
      ))}
      <span ref={textRef} className="tajweed-bk-hl-text">
        {text}
      </span>
    </span>
  );
};

const ColoredPairWord: React.FC<{
  before?: string;
  target: string;
  after?: string;
  tone: 'emerald' | 'amber' | 'contrast';
}> = ({ before = '', target, after = '', tone }) => (
  <span className="tajweed-bk-pair-word" dir="rtl">
    {before}
    <span className={`tajweed-bk-char-hl is-${tone}`}>{target}</span>
    {after}
  </span>
);

export const NoonMeemBookletPages: React.FC<NoonMeemBookletPagesProps> = ({
  options,
  previewScale = 1,
  onPageCountChange,
}) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');

  const isRoyal = options.theme === 'royal';
  const showAnswers = options.includeAnswers;
  const scope = options.scope ?? 'full';
  const isHomeworkOnly = scope === 'homework';
  const themeClass = isRoyal ? 'is-theme-royal' : 'is-theme-light';

  const p1PageRef = useRef<HTMLElement | null>(null);
  const hwPageRef = useRef<HTMLElement | null>(null);
  const [p1FitCompact, setP1FitCompact] = useState(false);
  const [hwFitCompact, setHwFitCompact] = useState(false);
  const [hwForceSplit, setHwForceSplit] = useState(false);

  const shouldSplitHomework =
    hwForceSplit || QURAN_EXERCISE_AYAHS.length > MAX_SINGLE_PAGE_HOMEWORK_AYAHS;
  const totalPages = (isHomeworkOnly ? 0 : 1) + (shouldSplitHomework ? 2 : 1);

  useEffect(() => {
    onPageCountChange?.(totalPages);
  }, [onPageCountChange, totalPages]);

  const evaluateFit = useCallback(() => {
    const p1El = p1PageRef.current;
    if (p1El && !p1FitCompact && isBookletPageOverflowing(p1El)) {
      setP1FitCompact(true);
    }

    const hwEl = hwPageRef.current;
    if (hwEl && !shouldSplitHomework && isBookletPageOverflowing(hwEl)) {
      if (!hwFitCompact) {
        setHwFitCompact(true);
      } else {
        setHwForceSplit(true);
      }
    }
  }, [hwFitCompact, p1FitCompact, shouldSplitHomework]);

  useLayoutEffect(() => {
    evaluateFit();
  }, [evaluateFit, options.theme, options.includeAnswers, options.scope, previewScale]);

  useEffect(() => {
    setP1FitCompact(false);
    setHwFitCompact(false);
    setHwForceSplit(false);
  }, [options.theme, options.includeAnswers, options.scope]);

  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let cancelled = false;
    document.fonts.ready
      .then(() => {
        if (!cancelled) {
          requestAnimationFrame(() => {
            if (!cancelled) evaluateFit();
          });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [evaluateFit]);

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const targets = [p1PageRef.current, hwPageRef.current].filter(
      (n): n is HTMLElement => Boolean(n)
    );
    if (targets.length === 0) return;
    const ro = new ResizeObserver(() => {
      evaluateFit();
    });
    targets.forEach((t) => ro.observe(t));
    return () => ro.disconnect();
  }, [evaluateFit, isHomeworkOnly, shouldSplitHomework]);

  const measureKey = `${previewScale}-${p1FitCompact ? 'p1c' : 'p1n'}-${hwFitCompact ? 'hwc' : 'hwn'}-${shouldSplitHomework ? 's' : '1'}`;

  const glow1Id = `nmBkGlow1-${uid}`;
  const glow2Id = `nmBkGlow2-${uid}`;
  const glow3Id = `nmBkGlow3-${uid}`;
  const glow4Id = `nmBkGlow4-${uid}`;
  const glow5Id = `nmBkGlow5-${uid}`;
  const glow6Id = `nmBkGlow6-${uid}`;
  const khayshoomGradId = `nmBkKhayshoom-${uid}`;
  const waveGradId = `nmBkWave-${uid}`;

  const renderMasthead = (variant: 'primary' | 'continuation') => {
    if (!isHomeworkOnly) {
      return (
        <header className="tajweed-bk-cont-bar">
          <div className="tajweed-bk-cont-right">
            <h2 className="tajweed-bk-cont-title">
              {variant === 'continuation'
                ? 'تابع تدريبات النون والميم المشددتين'
                : 'تدريبات النون والميم المشددتين'}
            </h2>
            <span className="tajweed-bk-cont-kicker">
              {variant === 'continuation' ? 'التطبيق القرآني' : 'التطبيق العملي على الدرس'}
            </span>
          </div>

          <div className="tajweed-bk-cont-left">
            <span className={`tajweed-bk-mode-tag ${showAnswers ? 'is-solved' : ''}`}>
              {showAnswers ? 'الحل النموذجي' : 'نسخة الطالب'}
            </span>
            <div className="tajweed-bk-hw-student-inline">
              <span>الدرجة:</span>
              <span className="tajweed-bk-hw-write-line is-score" />
              <span>/ ٢٠</span>
            </div>
          </div>
        </header>
      );
    }

    return (
      <header className="tajweed-bk-hero is-homework-hero">
        <div className="tajweed-bk-hero-top is-homework-top">
          <SafaraTypographyLogo
            size="sm"
            showTagline={false}
            interactive={false}
            className="tajweed-bk-safara-brand"
            instanceId={`safara-nm-bk-logo-${variant}-${uid}`}
          />
          <div className="tajweed-bk-doc-meta-col">
            <span className="tajweed-bk-doc-kicker">قسم التجويد · الدرس الثاني</span>
            <span className={`tajweed-bk-mode-tag ${showAnswers ? 'is-solved' : ''}`}>
              {showAnswers ? 'الحل النموذجي' : 'نسخة الطالب'}
            </span>
          </div>
        </div>

        <div className="tajweed-bk-hero-main is-homework-main">
          <div className="tajweed-bk-hero-title-group">
            <h2 className="tajweed-bk-title is-homework-title">
              {variant === 'continuation'
                ? 'تابع واجب النون والميم المشددتين'
                : 'واجب النون والميم المشددتين'}
            </h2>
            <p className="tajweed-bk-subtitle is-homework-sub">
              {variant === 'continuation'
                ? 'التطبيق القرآني ومتابعة إتقان الغنة'
                : 'تمييز النون والميم المشددتين واستخراجهما من كلمات الدرس والآيات القرآنية'}
            </p>
          </div>

          {variant === 'primary' ? (
            <div className="tajweed-bk-hw-student-inline">
              <span>الاسم:</span>
              <span className="tajweed-bk-hw-write-line" />
              <span>التاريخ:</span>
              <span className="tajweed-bk-hw-write-line is-date" />
            </div>
          ) : (
            <div className="tajweed-bk-hw-student-inline">
              <span>الاسم:</span>
              <span className="tajweed-bk-hw-write-line" />
            </div>
          )}
        </div>
      </header>
    );
  };

  const renderQuranExercise = () => (
    <section className="tajweed-bk-card tajweed-bk-ex-card is-quran-card">
      <div className="tajweed-bk-ex-head">
        <span className="tajweed-bk-ex-num is-quran">٤</span>
        <div className="tajweed-bk-ex-head-text">
          <h3 className="tajweed-bk-ex-title">استخرج من القرآن الكريم</h3>
          <p className="tajweed-bk-ex-inst">
            حوّط النون والميم المشددتين في الآيات التالية واكتب عددهما:
          </p>
        </div>
      </div>

      <div className="tajweed-bk-ayahs-list">
        {QURAN_EXERCISE_AYAHS.map((item, idx) => {
          const count = countTargetLetters(item.text);
          return (
            <div key={idx} className="tajweed-bk-ayah-row">
              <div className="tajweed-bk-ayah-meta">
                <span className="tajweed-bk-surah-label">سورة {item.surah}</span>
                <div className="tajweed-bk-count-box">
                  <span>العدد:</span>
                  <span className={`tajweed-bk-count-slot ${showAnswers ? 'is-solved' : ''}`}>
                    {showAnswers ? toArabicDigits(count) : ''}
                  </span>
                </div>
              </div>
              <div className="tajweed-bk-ayah-text">
                <UnbrokenHighlightedText
                  text={item.text}
                  highlight={showAnswers}
                  mode="circle"
                  remeasureKey={measureKey}
                />
                <span className="tajweed-bk-ayah-sep"> ﴿{item.ayahNum}﴾</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  const renderHomeCheckCard = () => (
    <section className="tajweed-bk-card tajweed-bk-home-check">
      <div className="tajweed-bk-home-body">
        {isHomeworkOnly ? (
          <div className="tajweed-bk-rule-reminder">
            <span className="tajweed-bk-home-label">تذكير القاعدة</span>
            <span className="tajweed-bk-rule-text">
              غُنَّ النون والميم المشددتين <strong>(نّ — مّ)</strong> بمقدار حركتين من الخيشوم.
            </span>
          </div>
        ) : (
          <div className="tajweed-bk-teacher-notes">
            <span className="tajweed-bk-home-label">ملاحظات المعلم</span>
            <span className="tajweed-bk-notes-line" />
          </div>
        )}
        <div className="tajweed-bk-home-sign">
          <div className="tajweed-bk-stars-row">
            <span>التقييم:</span>
            <span className="tajweed-bk-stars" aria-hidden="true">☆ ☆ ☆ ☆ ☆</span>
          </div>
          <div className="tajweed-bk-sign-line">
            <span>توقيع المعلم:</span>
            <span className="tajweed-bk-sign-dash" />
          </div>
        </div>
      </div>
    </section>
  );

  return (
    <div className={`tajweed-bk-root ${themeClass}`} dir="rtl">
      {/* =====================================================================
          PAGE 1: الشرح النظري + مخرج الغنة (الخيشوم) + المقارنة الصوتية
         ===================================================================== */}
      {!isHomeworkOnly && (
        <article
          ref={p1PageRef}
          className={`tajweed-bk-page ${themeClass}`}
          dir="rtl"
          data-booklet-page="1"
        >
          {isRoyal && (
            <svg className="tajweed-bk-royal-sheen" viewBox="0 0 794 1123" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <radialGradient id={glow1Id} cx="22%" cy="16%" r="55%">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                </radialGradient>
                <radialGradient id={glow2Id} cx="84%" cy="84%" r="55%">
                  <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width="794" height="1123" fill={`url(#${glow1Id})`} />
              <rect width="794" height="1123" fill={`url(#${glow2Id})`} />
            </svg>
          )}

          <div className={`tajweed-bk-page-inner ${p1FitCompact ? 'is-p1-compact' : ''}`}>
            {/* Official Safara Masthead */}
            <header className="tajweed-bk-hero">
              <div className="tajweed-bk-hero-top">
                <SafaraTypographyLogo
                  size="sm"
                  showTagline={false}
                  interactive={false}
                  className="tajweed-bk-safara-brand"
                  instanceId={`safara-nm-bk-logo-p1-${uid}`}
                />
                <div className="tajweed-bk-doc-meta-col">
                  <span className="tajweed-bk-doc-kicker">قسم التجويد · الدرس الثاني</span>
                  <span className="tajweed-bk-doc-meta">ورقة الشرح النظري</span>
                </div>
              </div>

              <div className="tajweed-bk-hero-main">
                <div className="tajweed-bk-hero-title-group">
                  <h1 className="tajweed-bk-title">النون والميم المشددتان</h1>
                  <p className="tajweed-bk-subtitle">
                    حكم الغنة ومخرج الخيشوم والتمييز بين المشدد وغير المشدد
                  </p>
                </div>
                <div className="tajweed-bk-student-box">
                  <div className="tajweed-bk-student-line">
                    <span>الاسم:</span>
                    <span className="tajweed-bk-write-line" />
                  </div>
                  <div className="tajweed-bk-student-line">
                    <span>التاريخ:</span>
                    <span className="tajweed-bk-write-line is-short" />
                  </div>
                </div>
              </div>
            </header>

            {/* Explanation & Khayshoom Makhraj Row */}
            <section className="tajweed-bk-card tajweed-bk-explain-card">
              <div className="tajweed-bk-explain-grid">
                {/* Right Column: Duo Cards + Definition & Specs */}
                <div className="tajweed-bk-col-letters">
                  <div className="tajweed-bk-sec-heading is-emerald">
                    <span className="tajweed-bk-sec-bar" />
                    <span>حكم النون والميم المشددتين</span>
                  </div>

                  <div className="tajweed-bk-trio-grid is-duo">
                    {[
                      { cls: 'is-emerald', glyph: 'نّ', name: 'النون المشددة' },
                      { cls: 'is-amber', glyph: 'مّ', name: 'الميم المشددة' },
                    ].map((card) => (
                      <div key={card.glyph} className={`tajweed-bk-letter-card ${card.cls}`}>
                        <svg
                          className="tajweed-bk-letter-deco"
                          viewBox="0 0 120 120"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          aria-hidden="true"
                        >
                          <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
                          <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
                          <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
                          <circle cx="100" cy="20" r="8" fill="currentColor" opacity="0.25" />
                          <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                          <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                          <path d="M100 -35 V75 M45 20 H155 M61 -19 L139 59 M61 59 L139 -19" stroke="currentColor" strokeWidth="0.8" opacity="0.3" />
                        </svg>
                        <div className="tajweed-bk-glyph">{card.glyph}</div>
                        <div className="tajweed-bk-glyph-name">{card.name}</div>
                      </div>
                    ))}
                  </div>

                  <div className="tajweed-bk-def-box">
                    <div className="tajweed-bk-def-statement">
                      إخراج غُنَّة من الخيشوم عند النطق بنون أو ميم مشددتين
                    </div>
                    <div className="tajweed-bk-def-specs">
                      <div className="tajweed-bk-def-spec">
                        <span className="tajweed-bk-def-makhraj-tag">المخرج</span>
                        <span className="tajweed-bk-def-spec-val">الخيشوم</span>
                      </div>
                      <span className="tajweed-bk-def-spec-sep" aria-hidden="true" />
                      <div className="tajweed-bk-def-spec">
                        <span className="tajweed-bk-def-makhraj-tag">المقدار</span>
                        <span className="tajweed-bk-def-spec-val">حركتان</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="tajweed-bk-explain-divider" aria-hidden="true" />

                {/* Left Column: Nasal Passage (الخيشوم) & 2-Harakah Ghunnah Diagram */}
                <div className="tajweed-bk-col-makhraj">
                  <div className="tajweed-bk-sec-heading is-amber">
                    <span className="tajweed-bk-sec-bar" />
                    <span>مخرج الغُنَّة (الخيشوم)</span>
                  </div>

                  <div className="tajweed-bk-makhraj-frame">
                    <svg viewBox="0 0 340 250" xmlns="http://www.w3.org/2000/svg">
                      <defs>
                        <radialGradient id={khayshoomGradId} cx="52%" cy="48%" r="58%">
                          <stop offset="0%" stopColor="#34D399" stopOpacity="0.88" />
                          <stop offset="55%" stopColor="#059669" stopOpacity="0.48" />
                          <stop offset="100%" stopColor="#047857" stopOpacity="0.08" />
                        </radialGradient>
                        <linearGradient id={waveGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#38BDF8" />
                          <stop offset="55%" stopColor="#34D399" />
                          <stop offset="100%" stopColor="#FDE047" />
                        </linearGradient>
                      </defs>

                      {/* Head & Nasal/Oral Profile Silhouette */}
                      <path
                        d="M 110,218 L 110,192 C 88,184 74,162 74,132 C 74,78 112,38 166,38 C 206,38 232,64 238,94 L 258,128 C 261,134 257,140 248,140 L 236,140 L 240,152 C 242,158 238,162 231,164 L 236,174 C 238,180 232,188 220,192 L 204,195 C 194,205 178,214 162,218"
                        fill="rgba(15, 23, 42, 0.38)"
                        stroke="#E7C766"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {/* Nasal Cavity (الخيشوم) Highlighted Chamber */}
                      <path
                        d="M 140,124 C 142,88 168,68 202,72 C 222,76 234,94 238,118 L 246,130 L 180,130 C 160,130 148,128 140,124 Z"
                        fill={`url(#${khayshoomGradId})`}
                        stroke="#6EE7B7"
                        strokeWidth="1.8"
                      />

                      {/* Hard Palate separating Nasal and Oral Cavities */}
                      <path
                        d="M 148,136 C 174,130 202,132 224,140"
                        fill="none"
                        stroke="#FDE68A"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />

                      {/* Oral Chamber & Tongue (for نّ / مّ articulation) */}
                      <path
                        d="M 134,174 C 154,158 188,154 218,156 C 210,168 186,178 152,178 Z"
                        fill="#E14E2C"
                        opacity="0.82"
                        stroke="#FFB08D"
                        strokeWidth="1.4"
                      />

                      {/* Nasal Resonance Airflow rising through Khayshoom */}
                      <path
                        d="M 148,164 C 144,136 154,104 184,96 C 208,90 230,108 250,128"
                        fill="none"
                        stroke={`url(#${waveGradId})`}
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray="5 4"
                      />

                      {/* Acoustic Waves exiting the Nose */}
                      <path
                        d="M 262,118 C 276,108 292,104 310,104"
                        fill="none"
                        stroke="#6EE7B7"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 264,128 C 282,126 300,126 320,126"
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 262,138 C 278,144 294,148 310,148"
                        fill="none"
                        stroke="#FDE047"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />

                      {/* Pointer & Arabic Callout: الخيشوم */}
                      <line x1="184" y1="92" x2="174" y2="30" stroke="#6EE7B7" strokeWidth="1.5" />
                      <circle cx="184" cy="92" r="4" fill="#34D399" stroke="#FFFFFF" strokeWidth="1.2" />
                      <text
                        x="174"
                        y="22"
                        textAnchor="middle"
                        direction="rtl"
                        unicodeBidi="embed"
                        fill="#6EE7B7"
                        fontFamily="Cairo, sans-serif"
                        fontSize="13.5"
                        fontWeight="800"
                      >
                        الخيشوم (مجرى الغنة)
                      </text>

                      {/* Bottom Right Tag: 2 Harakat */}
                      <text
                        x="288"
                        y="174"
                        textAnchor="middle"
                        direction="rtl"
                        unicodeBidi="embed"
                        fill="#FDE047"
                        fontFamily="Cairo, sans-serif"
                        fontSize="12.5"
                        fontWeight="800"
                      >
                        غُنَّة حركتان
                      </text>

                      {/* Pointer & Arabic Callout: مخرج اللسان أو الشفتين */}
                      <line x1="180" y1="168" x2="180" y2="226" stroke="#CFE3DD" strokeWidth="1.4" />
                      <text
                        x="180"
                        y="241"
                        textAnchor="middle"
                        direction="rtl"
                        unicodeBidi="embed"
                        fill="#F7F1E1"
                        fontFamily="Cairo, sans-serif"
                        fontSize="12.5"
                        fontWeight="700"
                      >
                        اللسان (نّ) أو الشفتان (مّ)
                      </text>
                    </svg>
                  </div>
                </div>
              </div>
            </section>

            {/* Acoustic Minimal Pairs Comparison Card (2 Columns: نّ ≠ ن & مّ ≠ م) */}
            <section className="tajweed-bk-card tajweed-bk-compare-card">
              <div className="tajweed-bk-vowels-header is-compact-mb">
                <span className="tajweed-bk-ih-line" aria-hidden="true" />
                <span className="tajweed-bk-ih-diamond" aria-hidden="true" />
                <span className="tajweed-bk-vowels-pill">
                  الشاهد التجويدي — قارن المشدد بغير المشدد
                </span>
                <span className="tajweed-bk-ih-diamond" aria-hidden="true" />
                <span className="tajweed-bk-ih-line is-left" aria-hidden="true" />
              </div>

              <div className="tajweed-bk-matn-banner">
                «وَغُنَّ مِيمًا ثُمَّ نُونًا شُدِّدَا ... وَسَمِّ كُلاًّ حَرْفَ غُنَّةٍ بَدَا»
              </div>

              <div className="tajweed-bk-compare-grid is-duo">
                {/* Col 1: نّ vs ن */}
                <div className="tajweed-bk-pair-col is-emerald">
                  <div className="tajweed-bk-pair-head">
                    <span className="tajweed-bk-pair-badge is-emerald">نّ</span>
                    <span className="tajweed-bk-pair-vs">فرّقها عن</span>
                    <span className="tajweed-bk-pair-confused">ن</span>
                  </div>
                  <div className="tajweed-bk-pair-box">
                    <div className="tajweed-bk-subhead">
                      <span className="is-emerald">مشددة بغنة</span>
                      <span />
                      <span className="is-contrast">غير مشددة</span>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-emerald">
                        <ColoredPairWord before="أَ" target="نَّ" after="ا" tone="emerald" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="أَ" target="نَ" after="ا" tone="contrast" />
                      </div>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-emerald">
                        <ColoredPairWord before="مَ" target="نَّ" tone="emerald" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="مَ" target="نْ" tone="contrast" />
                      </div>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-emerald">
                        <ColoredPairWord before="ال" target="نَّ" after="ارَ" tone="emerald" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord target="نَ" after="ارًا" tone="contrast" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="tajweed-bk-compare-divider" aria-hidden="true" />

                {/* Col 2: مّ vs م */}
                <div className="tajweed-bk-pair-col is-amber">
                  <div className="tajweed-bk-pair-head">
                    <span className="tajweed-bk-pair-badge is-amber">مّ</span>
                    <span className="tajweed-bk-pair-vs">فرّقها عن</span>
                    <span className="tajweed-bk-pair-confused">م</span>
                  </div>
                  <div className="tajweed-bk-pair-box">
                    <div className="tajweed-bk-subhead">
                      <span className="is-amber">مشددة بغنة</span>
                      <span />
                      <span className="is-contrast">غير مشددة</span>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-amber">
                        <ColoredPairWord before="عَ" target="مَّ" tone="amber" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="عَ" target="مَ" after="لَ" tone="contrast" />
                      </div>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-amber">
                        <ColoredPairWord before="جَ" target="مًّ" after="ا" tone="amber" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="جَ" target="مَ" after="عَ" tone="contrast" />
                      </div>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-amber">
                        <ColoredPairWord before="لَ" target="مَّ" after="ا" tone="amber" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="لَ" target="مْ" tone="contrast" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <footer className="tajweed-bk-footer">
              <span>مِنَصَّةُ تِلَاوَتِهِ · قِسْمُ التَّجْوِيد</span>
              <span className="tajweed-bk-page-num">
                صفحة ١ من {toArabicDigits(totalPages)}
              </span>
            </footer>
          </div>
        </article>
      )}

      {/* =====================================================================
          PAGE 2: التدريبات والتطبيق العملي (الحروف + الكلمات + المتشابهات + القرآن)
         ===================================================================== */}
      <article
        ref={hwPageRef}
        className={`tajweed-bk-page is-homework-page ${themeClass}`}
        dir="rtl"
        data-booklet-page={isHomeworkOnly ? '1' : '2'}
      >
        {isRoyal && (
          <svg className="tajweed-bk-royal-sheen" viewBox="0 0 794 1123" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <radialGradient id={glow3Id} cx="78%" cy="18%" r="55%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={glow4Id} cx="20%" cy="85%" r="55%">
                <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="794" height="1123" fill={`url(#${glow3Id})`} />
            <rect width="794" height="1123" fill={`url(#${glow4Id})`} />
          </svg>
        )}

        <div
          className={`tajweed-bk-page-inner is-homework-inner ${hwFitCompact ? 'is-auto-compact' : ''} ${
            shouldSplitHomework ? 'is-split-sheet' : ''
          }`}
        >
          {renderMasthead('primary')}

          {/* Exercise 1: Letters Recognition (from NOON_MEEM_LETTER_POOL) */}
          <section className="tajweed-bk-card tajweed-bk-ex-card">
            <div className="tajweed-bk-ex-head">
              <span className="tajweed-bk-ex-num is-letters">١</span>
              <div className="tajweed-bk-ex-head-text">
                <h3 className="tajweed-bk-ex-title">ميّز النون والميم المشددتين</h3>
                <p className="tajweed-bk-ex-inst">ضع دائرة حول النون والميم المشددتين (نّ — مّ) فقط:</p>
              </div>
            </div>

            <div className="tajweed-bk-letters-pool">
              {LETTER_EXERCISE_POOL.map((item, idx) => {
                const isHighlighted = showAnswers && item.isTarget;
                return (
                  <div
                    key={idx}
                    className={`tajweed-bk-pool-tile ${
                      isHighlighted ? `is-solved is-${item.theme ?? 'emerald'}` : ''
                    }`}
                  >
                    <span className="tajweed-bk-pool-char">{item.letter}</span>
                    {isHighlighted && <span className="tajweed-bk-solved-mark">✓</span>}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Exercise 2: Words Extraction (from NOON_MEEM_WORD_BANK) */}
          <section className="tajweed-bk-card tajweed-bk-ex-card">
            <div className="tajweed-bk-ex-head">
              <span className="tajweed-bk-ex-num is-words">٢</span>
              <div className="tajweed-bk-ex-head-text">
                <h3 className="tajweed-bk-ex-title">استخرج حرف الغنة المشدد</h3>
                <p className="tajweed-bk-ex-inst">حوّط النون أو الميم المشددة وضع (✓) للكلمة التي تحويه أو (✗) لغيرها:</p>
              </div>
            </div>

            <div className="tajweed-bk-words-grid">
              {WORD_EXERCISE_ITEMS.map((item, idx) => (
                <div
                  key={idx}
                  className={`tajweed-bk-word-item ${
                    showAnswers ? (item.has ? 'is-has-target' : 'is-no-target') : ''
                  }`}
                >
                  <span className="tajweed-bk-word-text">
                    <UnbrokenHighlightedText
                      text={item.word}
                      highlight={showAnswers && item.has}
                      mode="circle"
                      remeasureKey={measureKey}
                    />
                  </span>
                  <span
                    className={`tajweed-bk-word-check ${
                      showAnswers ? (item.has ? 'is-check' : 'is-cross') : ''
                    }`}
                  >
                    {showAnswers ? (item.has ? '✓' : '✗') : ''}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Exercise 3: Minimal-Pair Contrast Quiz (6 pairs, 3x2 grid) */}
          <section className="tajweed-bk-card tajweed-bk-ex-card">
            <div className="tajweed-bk-ex-head">
              <span className="tajweed-bk-ex-num is-contrast">٣</span>
              <div className="tajweed-bk-ex-head-text">
                <h3 className="tajweed-bk-ex-title">فرّق بين المشدد وغير المشدد</h3>
                <p className="tajweed-bk-ex-inst">اختر الكلمة التي تحوي نوناً أو ميماً مشددة بغنة:</p>
              </div>
            </div>

            <div className="tajweed-bk-contrast-grid">
              {CONTRAST_QUIZ_ITEMS.map((pair, idx) => (
                <div key={idx} className={`tajweed-bk-contrast-pair is-${pair.theme}`}>
                  <div className="tajweed-bk-contrast-head">
                    <span className={`tajweed-bk-contrast-tag is-${pair.theme}`}>{pair.pairLabel}</span>
                  </div>
                  <div className="tajweed-bk-contrast-choices">
                    {pair.options.map((opt, optIdx) => {
                      const isSolvedTarget = showAnswers && opt.isNoonMeem;
                      const isSolvedDistractor = showAnswers && !opt.isNoonMeem;
                      return (
                        <div
                          key={optIdx}
                          className={`tajweed-bk-contrast-opt ${
                            isSolvedTarget ? `is-correct is-${pair.theme}` : ''
                          } ${isSolvedDistractor ? 'is-muted' : ''}`}
                        >
                          <span className="tajweed-bk-choice-circle">{isSolvedTarget ? '✓' : ''}</span>
                          <span className="tajweed-bk-contrast-word">
                            <UnbrokenHighlightedText
                              text={opt.word}
                              highlight={isSolvedTarget}
                              mode="circle"
                              remeasureKey={measureKey}
                            />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {!shouldSplitHomework && (
            <>
              {renderQuranExercise()}
              {renderHomeCheckCard()}
            </>
          )}

          <footer className="tajweed-bk-footer">
            <span>
              {isHomeworkOnly
                ? 'مِنَصَّةُ تِلَاوَتِهِ · واجب النون والميم المشددتين'
                : 'مِنَصَّةُ تِلَاوَتِهِ · قِسْمُ التَّجْوِيد'}
            </span>
            <span className="tajweed-bk-page-num">
              صفحة {toArabicDigits(isHomeworkOnly ? 1 : 2)} من {toArabicDigits(totalPages)}
            </span>
          </footer>
        </div>
      </article>

      {/* Optional Automatic Overflow Split Page */}
      {shouldSplitHomework && (
        <article
          className={`tajweed-bk-page is-homework-page ${themeClass}`}
          dir="rtl"
          data-booklet-page={isHomeworkOnly ? '2' : '3'}
        >
          {isRoyal && (
            <svg className="tajweed-bk-royal-sheen" viewBox="0 0 794 1123" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <radialGradient id={glow5Id} cx="78%" cy="18%" r="55%">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                </radialGradient>
                <radialGradient id={glow6Id} cx="20%" cy="85%" r="55%">
                  <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width="794" height="1123" fill={`url(#${glow5Id})`} />
              <rect width="794" height="1123" fill={`url(#${glow6Id})`} />
            </svg>
          )}

          <div className="tajweed-bk-page-inner is-homework-inner is-split-sheet">
            {renderMasthead('continuation')}
            {renderQuranExercise()}
            {renderHomeCheckCard()}
            <footer className="tajweed-bk-footer">
              <span>
                {isHomeworkOnly
                  ? 'مِنَصَّةُ تِلَاوَتِهِ · واجب النون والميم المشددتين'
                  : 'مِنَصَّةُ تِلَاوَتِهِ · قِسْمُ التَّجْوِيد'}
              </span>
              <span className="tajweed-bk-page-num">
                صفحة {toArabicDigits(totalPages)} من {toArabicDigits(totalPages)}
              </span>
            </footer>
          </div>
        </article>
      )}
    </div>
  );
};
