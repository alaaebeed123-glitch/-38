import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { toArabicDigits } from '../../../utils/mushafData';
import { DIACRITIC_RE, LATHAWIYA_TARGETS, tokenizeLathawiya } from '../../../utils/lathawiyaChallenge';
import { LATHAWIYA_LETTER_POOL } from '../tajweedConfig';
import { SafaraTypographyLogo } from '../../SafaraTypographyLogo';
import {
  MAX_SINGLE_PAGE_HOMEWORK_AYAHS,
  isBookletPageOverflowing,
} from './bookletLayoutGuard';
import type { TajweedBookletOptions } from './tajweedBookletTypes';

interface LathawiyaBookletPagesProps {
  options: TajweedBookletOptions;
  previewScale?: number;
  onPageCountChange?: (pageCount: number) => void;
}

type HighlightTheme = 'emerald' | 'amber' | 'sky' | 'contrast';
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

const LETTER_THEME_BY_CHAR: Record<string, 'emerald' | 'amber' | 'sky'> = {
  ث: 'emerald',
  ذ: 'amber',
  ظ: 'sky',
};

const LETTER_EXERCISE_POOL: ReadonlyArray<{
  letter: string;
  isTarget: boolean;
  theme?: 'emerald' | 'amber' | 'sky';
}> = LATHAWIYA_LETTER_POOL.map((letter) => ({
  letter,
  isTarget: letter in LETTER_THEME_BY_CHAR,
  theme: LETTER_THEME_BY_CHAR[letter],
}));

// Selected directly from LATHAWIYA_WORD_BANK (5 targets covering ث/ذ/ظ + 3 distractors)
const WORD_EXERCISE_ITEMS: ReadonlyArray<{ word: string; has: boolean }> = [
  { word: 'مَثَلُ', has: true },
  { word: 'سَلَامٌ', has: false },
  { word: 'ذَهَبَ', has: true },
  { word: 'بَطْشَ', has: false },
  { word: 'عَظِيمٌ', has: true },
  { word: 'كِتَابٌ', has: false },
  { word: 'عَذَابٌ', has: true },
  { word: 'كَثِيرًا', has: true },
];

interface ContrastPairWord {
  word: string;
  isLathawi: boolean;
}

interface ContrastQuizItem {
  pairLabel: string;
  theme: 'emerald' | 'amber' | 'sky';
  options: [ContrastPairWord, ContrastPairWord];
}

// Exact 6 minimal pairs taught in the lesson explanation (3 columns x 2 rows)
const CONTRAST_QUIZ_ITEMS: ReadonlyArray<ContrastQuizItem> = [
  {
    pairLabel: 'ث ≠ س',
    theme: 'emerald',
    options: [
      { word: 'بَثَّ', isLathawi: true },
      { word: 'بَسًّا', isLathawi: false },
    ],
  },
  {
    pairLabel: 'ذ ≠ ز',
    theme: 'amber',
    options: [
      { word: 'زَرْعًا', isLathawi: false },
      { word: 'ذَرْعًا', isLathawi: true },
    ],
  },
  {
    pairLabel: 'ظ ≠ ض',
    theme: 'sky',
    options: [
      { word: 'ظَلَّ', isLathawi: true },
      { word: 'ضَلَّ', isLathawi: false },
    ],
  },
  {
    pairLabel: 'ث ≠ س',
    theme: 'emerald',
    options: [
      { word: 'مَسَّهُ', isLathawi: false },
      { word: 'مَثَلُ', isLathawi: true },
    ],
  },
  {
    pairLabel: 'ذ ≠ ز',
    theme: 'amber',
    options: [
      { word: 'تَذَرُ', isLathawi: true },
      { word: 'تَزِرُ', isLathawi: false },
    ],
  },
  {
    pairLabel: 'ظ ≠ ض',
    theme: 'sky',
    options: [
      { word: 'نَاضِرَةٌ', isLathawi: false },
      { word: 'نَاظِرَةٌ', isLathawi: true },
    ],
  },
];

interface QuranExerciseAyah {
  surah: string;
  ayahNum: string;
  text: string;
}

// Authentic Uthmani Mushaf verses including the lesson's Quranic example (القمر: ١٧)
const QURAN_EXERCISE_AYAHS: ReadonlyArray<QuranExerciseAyah> = [
  {
    surah: 'الزلزلة',
    ayahNum: '٧',
    text: 'فَمَن يَعۡمَلۡ مِثۡقَالَ ذَرَّةٍ خَيۡرٗا يَرَهُۥ',
  },
  {
    surah: 'الغاشية',
    ayahNum: '١٧',
    text: 'أَفَلَا يَنظُرُونَ إِلَى ٱلۡإِبِلِ كَيۡفَ خُلِقَتۡ',
  },
  {
    surah: 'القمر',
    ayahNum: '١٧',
    text: 'وَلَقَدۡ يَسَّرۡنَا ٱلۡقُرۡءَانَ لِلذِّكۡرِ فَهَلۡ مِن مُّدَّكِرٖ',
  },
  {
    surah: 'التكاثر',
    ayahNum: '٨',
    text: 'ثُمَّ لَتُسۡـَٔلُنَّ يَوۡمَئِذٍ عَنِ ٱلنَّعِيمِ',
  },
];

const LETTER_THEME_MAP: Record<string, HighlightTheme> = {
  ث: 'emerald',
  ذ: 'amber',
  ظ: 'sky',
  س: 'contrast',
  ز: 'contrast',
  ض: 'contrast',
};

function collectTargetSpans(
  text: string,
  targetLetters: ReadonlyArray<string>
): HighlightSpanSpec[] {
  const spans: HighlightSpanSpec[] = [];
  const targetSet = new Set(targetLetters);

  let pos = 0;
  let activeStart: number | null = null;
  let activeTheme: HighlightTheme = 'emerald';

  for (const ch of text) {
    const chLen = ch.length;
    if (DIACRITIC_RE.test(ch)) {
      pos += chLen;
      continue;
    }

    if (activeStart !== null) {
      spans.push({ start: activeStart, end: pos, theme: activeTheme });
      activeStart = null;
    }

    if (targetSet.has(ch)) {
      activeStart = pos;
      activeTheme = LETTER_THEME_MAP[ch] ?? 'emerald';
    }
    pos += chLen;
  }

  if (activeStart !== null) {
    spans.push({ start: activeStart, end: pos, theme: activeTheme });
  }

  return spans;
}

function countTargetLetters(text: string): number {
  return tokenizeLathawiya(text).filter((u) => u.type === 'letter' && u.isTarget).length;
}

function mergeLineRects(rects: DOMRectList): Array<{ left: number; top: number; right: number; bottom: number }> {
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

/**
 * Renders Arabic text inside ONE unbroken Text node so HarfBuzz cursive joining,
 * ligatures, and Uthmani diacritic positioning are 100% preserved in both live DOM
 * and SVG <foreignObject> PDF/PNG capture, while overlaying measured letter highlights.
 */
const UnbrokenHighlightedText: React.FC<{
  text: string;
  highlight: boolean;
  mode: HighlightMode;
  targetLetters?: ReadonlyArray<string>;
  className?: string;
  block?: boolean;
  remeasureKey?: number | string;
}> = ({
  text,
  highlight,
  mode,
  targetLetters = LATHAWIYA_TARGETS,
  className = '',
  block = false,
  remeasureKey = 1,
}) => {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [boxes, setBoxes] = useState<MeasuredHighlightBox[]>([]);
  const [fontTick, setFontTick] = useState(0);

  const targetKey = targetLetters.join(',');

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

    // Measure transform scale from the fixed 794x1123 A4 page root so integer rounding
    // on short Arabic words never introduces subpixel horizontal or vertical drift.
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

    const spans = collectTargetSpans(text, targetKey.split(',').filter(Boolean));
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
  }, [highlight, mode, targetKey, text]);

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
  tone: 'emerald' | 'amber' | 'sky' | 'contrast';
}> = ({ before = '', target, after = '', tone }) => (
  <span className="tajweed-bk-pair-word" dir="rtl">
    {before}
    <span className={`tajweed-bk-char-hl is-${tone}`}>{target}</span>
    {after}
  </span>
);

export const LathawiyaBookletPages: React.FC<LathawiyaBookletPagesProps> = ({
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

  const glow1Id = `bkRoyalGlow1-${uid}`;
  const glow2Id = `bkRoyalGlow2-${uid}`;
  const glow3Id = `bkRoyalGlow3-${uid}`;
  const glow4Id = `bkRoyalGlow4-${uid}`;
  const glow5Id = `bkRoyalGlow5-${uid}`;
  const glow6Id = `bkRoyalGlow6-${uid}`;
  const tongueGradId = `bkTongueGrad-${uid}`;
  const floorGradId = `bkFloorGrad-${uid}`;
  const steamBlurId = `bkSteamBlur-${uid}`;
  const wispGradId = `bkWispGrad-${uid}`;

  const renderMasthead = (variant: 'primary' | 'continuation') => {
    if (!isHomeworkOnly) {
      return (
        <header className="tajweed-bk-cont-bar">
          <div className="tajweed-bk-cont-right">
            <h2 className="tajweed-bk-cont-title">
              {variant === 'continuation'
                ? 'تابع تدريبات الحروف اللثوية'
                : 'تدريبات الحروف اللثوية'}
            </h2>
            <span className="tajweed-bk-cont-kicker">
              {variant === 'continuation'
                ? 'التطبيق القرآني'
                : 'التطبيق العملي على الدرس'}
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
            instanceId={`safara-bk-logo-${variant}-${uid}`}
          />
          <div className="tajweed-bk-doc-meta-col">
            <span className="tajweed-bk-doc-kicker">قسم التجويد · الدرس الأول</span>
            <span className={`tajweed-bk-mode-tag ${showAnswers ? 'is-solved' : ''}`}>
              {showAnswers ? 'الحل النموذجي' : 'نسخة الطالب'}
            </span>
          </div>
        </div>

        <div className="tajweed-bk-hero-main is-homework-main">
          <div className="tajweed-bk-hero-title-group">
            <h2 className="tajweed-bk-title is-homework-title">
              {variant === 'continuation' ? 'تابع واجب الحروف اللثوية' : 'واجب الحروف اللثوية'}
            </h2>
            <p className="tajweed-bk-subtitle is-homework-sub">
              {variant === 'continuation'
                ? 'التطبيق القرآني ومتابعة إتقان النطق'
                : 'تمييز الحروف اللثوية واستخراجها من كلمات الدرس والآيات القرآنية'}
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
          <p className="tajweed-bk-ex-inst">حوّط الحروف اللثوية في الآيات التالية واكتب عددها:</p>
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
              أخرج طرف اللسان برفق عند نطق الحروف اللثوية <strong>(ث — ذ — ظ)</strong>.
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
          PAGE 1: الشرح النظري + رسم المخرج + المقارنة الصوتية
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
                  instanceId={`safara-bk-logo-p1-${uid}`}
                />
                <div className="tajweed-bk-doc-meta-col">
                  <span className="tajweed-bk-doc-kicker">قسم التجويد · الدرس الأول</span>
                  <span className="tajweed-bk-doc-meta">ورقة الشرح النظري</span>
                </div>
              </div>

              <div className="tajweed-bk-hero-main">
                <div className="tajweed-bk-hero-title-group">
                  <h1 className="tajweed-bk-title">الحروف اللثوية</h1>
                  <p className="tajweed-bk-subtitle">
                    مخرجها وصفاتها والتمييز بينها وبين المتشابهات في النطق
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

            {/* Explanation & Makhraj Row */}
            <section className="tajweed-bk-card tajweed-bk-explain-card">
              <div className="tajweed-bk-explain-grid">
                {/* Right Column: Letters & Definition */}
                <div className="tajweed-bk-col-letters">
                  <div className="tajweed-bk-sec-heading is-emerald">
                    <span className="tajweed-bk-sec-bar" />
                    <span>ما هي الحروف اللثوية؟</span>
                  </div>

                  <div className="tajweed-bk-def-box">
                    <div className="tajweed-bk-def-statement">
                      هي ثلاثة أحرف فقط:
                    </div>
                    <div className="tajweed-bk-def-makhraj-row">
                      <span className="tajweed-bk-def-makhraj-tag">إزاي ننطقها صح؟</span>
                      <span className="tajweed-bk-def-makhraj-inst">
                        اجعل طرف لسانك يخرج ليُسلّم على أسنانك العلوية
                      </span>
                    </div>
                  </div>

                  <div className="tajweed-bk-trio-grid">
                    {[
                      { cls: 'is-emerald', glyph: 'ث', name: 'ثاء' },
                      { cls: 'is-amber', glyph: 'ذ', name: 'ذال' },
                      { cls: 'is-sky', glyph: 'ظ', name: 'ظاء' },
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
                </div>

                <div className="tajweed-bk-explain-divider" aria-hidden="true" />

                {/* Left Column: Open Tongue Makhraj Illustration + Airflow */}
                <div className="tajweed-bk-col-makhraj">
                  <div className="tajweed-bk-sec-heading is-amber">
                    <span className="tajweed-bk-sec-bar" />
                    <span>كيف ننطقها بشكل صحيح؟</span>
                  </div>

                  <div className="tajweed-bk-makhraj-frame">
                    <svg viewBox="0 0 340 260" xmlns="http://www.w3.org/2000/svg">
                      <defs>
                        <radialGradient id={tongueGradId} cx="30%" cy="22%" r="95%">
                          <stop offset="0%" stopColor="#FFB08D" />
                          <stop offset="16%" stopColor="#FF8256" />
                          <stop offset="45%" stopColor="#E14E2C" />
                          <stop offset="75%" stopColor="#C73E1D" />
                          <stop offset="100%" stopColor="#902B12" />
                        </radialGradient>
                        <radialGradient id={floorGradId} cx="38%" cy="20%" r="90%">
                          <stop offset="0%" stopColor="#F2B3A6" />
                          <stop offset="45%" stopColor="#D98C82" />
                          <stop offset="80%" stopColor="#C17C6E" />
                          <stop offset="100%" stopColor="#A85E52" />
                        </radialGradient>
                        <filter id={steamBlurId} x="-100%" y="-100%" width="320%" height="320%">
                          <feGaussianBlur stdDeviation="1.3" />
                        </filter>
                        <radialGradient id={wispGradId} cx="32%" cy="32%" r="70%">
                          <stop offset="0%" stopColor="#FFFDF6" stopOpacity="0.95" />
                          <stop offset="55%" stopColor="#F3E3B8" stopOpacity="0.62" />
                          <stop offset="100%" stopColor="#E7C766" stopOpacity="0" />
                        </radialGradient>
                      </defs>

                      <g transform="translate(0,0)">
                        <path
                          d="M 246,96 C 200,60 185,88 168,74 C 140,52 95,60 72,92 C 50,124 50,168 74,198 C 100,230 150,238 190,222 C 220,210 238,192 250,166"
                          fill="none"
                          stroke="#E7C766"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path d="M 262,112 C 280,124 280,146 262,158" fill="none" stroke="#9CA8A3" strokeWidth="1.5" />

                        <g>
                          <rect x="252" y="86" width="14" height="26" rx="4" fill="#F3E8D0" stroke="#E7C766" strokeWidth="2" />
                          <rect x="270" y="86" width="14" height="26" rx="4" fill="#F3E8D0" stroke="#E7C766" strokeWidth="2" />
                        </g>
                        <g>
                          <rect x="252" y="150" width="14" height="26" rx="4" fill="#F3E8D0" stroke="#E7C766" strokeWidth="2" />
                          <rect x="270" y="150" width="14" height="26" rx="4" fill="#F3E8D0" stroke="#E7C766" strokeWidth="2" />
                        </g>

                        <path
                          d="M 74,198 C 100,230 150,238 190,222 C 220,210 238,192 250,166 C 246,172 200,182 150,192 C 110,200 90,196 74,198 Z"
                          fill={`url(#${floorGradId})`}
                          stroke="#A85E52"
                          strokeWidth="1.2"
                        />

                        <ellipse cx="150" cy="196" rx="72" ry="8" fill="rgba(20,15,10,0.22)" />

                        <g>
                          <path
                            d="M 88 158 C 66 168 76 202 105 206 C 150 214 180 198 200 176 C 220 160 236 144 248 130 C 256 122 262 118 266 114 C 270 110 220 98 88 158 Z"
                            fill={`url(#${tongueGradId})`}
                            stroke="#C4431F"
                            strokeWidth="2"
                          />
                          <path
                            d="M 88 158 C 66 168 76 202 105 206 C 150 214 180 198 200 176 C 220 160 236 144 248 130 C 256 122 262 118 266 114 C 270 110 220 98 88 158 Z"
                            fill="none"
                            stroke="#7A2410"
                            strokeWidth="1.5"
                            opacity="0.22"
                          />
                          <path
                            d="M 100 195 C 130 175 185 148 238 134"
                            fill="none"
                            stroke="#C4431F"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            opacity="0.55"
                          />
                        </g>

                        <g opacity="1">
                          <path d="M 268,124 C 288,111 308,97 328,85" fill="none" stroke="#FFF7DC" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="4 3" opacity="0.55" />
                          <path d="M 268,132 C 291,125 314,116 336,107" fill="none" stroke="#FFF7DC" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="4 3" opacity="0.62" />
                          <path d="M 268,140 C 289,141 309,139 327,133" fill="none" stroke="#FFF7DC" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="4 3" opacity="0.5" />

                          <g filter={`url(#${steamBlurId})`}>
                            <ellipse cx="282" cy="115" rx="4.5" ry="2.3" transform="rotate(-33 282 115)" fill={`url(#${wispGradId})`} opacity="0.9" />
                            <ellipse cx="304" cy="100" rx="7.2" ry="3.4" transform="rotate(-33 304 100)" fill={`url(#${wispGradId})`} opacity="0.78" />
                            <ellipse cx="325" cy="87" rx="9.6" ry="4.3" transform="rotate(-33 325 87)" fill={`url(#${wispGradId})`} opacity="0.48" />

                            <ellipse cx="283" cy="127" rx="5" ry="2.5" transform="rotate(-20 283 127)" fill={`url(#${wispGradId})`} opacity="0.92" />
                            <ellipse cx="308" cy="118" rx="8" ry="3.8" transform="rotate(-21 308 118)" fill={`url(#${wispGradId})`} opacity="0.8" />
                            <ellipse cx="331" cy="109" rx="10.8" ry="4.8" transform="rotate(-22 331 109)" fill={`url(#${wispGradId})`} opacity="0.46" />

                            <ellipse cx="283" cy="141" rx="4.4" ry="2.2" transform="rotate(-4 283 141)" fill={`url(#${wispGradId})`} opacity="0.86" />
                            <ellipse cx="305" cy="139" rx="6.8" ry="3.2" transform="rotate(-10 305 139)" fill={`url(#${wispGradId})`} opacity="0.72" />
                            <ellipse cx="325" cy="134" rx="9" ry="4" transform="rotate(-17 325 134)" fill={`url(#${wispGradId})`} opacity="0.42" />
                          </g>
                        </g>

                        <line x1="270" y1="60" x2="270" y2="82" stroke="#CFE3DD" strokeWidth="1.5" />
                        <text
                          x="270"
                          y="50"
                          textAnchor="middle"
                          direction="rtl"
                          unicodeBidi="embed"
                          fill="#F7F1E1"
                          fontFamily="Cairo, sans-serif"
                          fontSize="13"
                          fontWeight="700"
                        >
                          الثنايا العليا
                        </text>

                        <text
                          x="100"
                          y="245"
                          textAnchor="middle"
                          direction="rtl"
                          unicodeBidi="embed"
                          fill="#F7F1E1"
                          fontFamily="Cairo, sans-serif"
                          fontSize="13"
                          fontWeight="700"
                        >
                          اللسان
                        </text>
                        <line x1="100" y1="233" x2="100" y2="192" stroke="#CFE3DD" strokeWidth="1.5" />
                      </g>
                    </svg>
                  </div>
                </div>
              </div>
            </section>

            {/* Acoustic Minimal Pairs Comparison Card (mirrored from live lesson) */}
            <section className="tajweed-bk-card tajweed-bk-compare-card">
              <div className="tajweed-bk-vowels-header">
                <span className="tajweed-bk-ih-line" aria-hidden="true" />
                <span className="tajweed-bk-ih-diamond" aria-hidden="true" />
                <span className="tajweed-bk-vowels-pill">احذر الخلط الصوتي — قارن الحرف بنظيره</span>
                <span className="tajweed-bk-ih-diamond" aria-hidden="true" />
                <span className="tajweed-bk-ih-line is-left" aria-hidden="true" />
              </div>

              <div className="tajweed-bk-compare-grid">
                {/* ث vs س */}
                <div className="tajweed-bk-pair-col is-emerald">
                  <div className="tajweed-bk-pair-head">
                    <span className="tajweed-bk-pair-badge is-emerald">ث</span>
                    <span className="tajweed-bk-pair-vs">لا تخلطها مع</span>
                    <span className="tajweed-bk-pair-confused">س</span>
                  </div>
                  <div className="tajweed-bk-pair-box">
                    <div className="tajweed-bk-subhead">
                      <span className="is-emerald">بحرف ث</span>
                      <span />
                      <span className="is-contrast">بحرف س</span>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-emerald">
                        <ColoredPairWord before="بَ" target="ثَّ" tone="emerald" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="بَ" target="سًّ" after="ا" tone="contrast" />
                      </div>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-emerald">
                        <ColoredPairWord before="مَ" target="ثَ" after="لُ" tone="emerald" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="مَ" target="سَّ" after="هُ" tone="contrast" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="tajweed-bk-compare-divider" aria-hidden="true" />

                {/* ذ vs ز */}
                <div className="tajweed-bk-pair-col is-amber">
                  <div className="tajweed-bk-pair-head">
                    <span className="tajweed-bk-pair-badge is-amber">ذ</span>
                    <span className="tajweed-bk-pair-vs">لا تخلطها مع</span>
                    <span className="tajweed-bk-pair-confused">ز</span>
                  </div>
                  <div className="tajweed-bk-pair-box">
                    <div className="tajweed-bk-subhead">
                      <span className="is-amber">بحرف ذ</span>
                      <span />
                      <span className="is-contrast">بحرف ز</span>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-amber">
                        <ColoredPairWord target="ذَ" after="رْعًا" tone="amber" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord target="زَ" after="رْعًا" tone="contrast" />
                      </div>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-amber">
                        <ColoredPairWord before="تَ" target="ذَ" after="رُ" tone="amber" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="تَ" target="زِ" after="رُ" tone="contrast" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="tajweed-bk-compare-divider" aria-hidden="true" />

                {/* ظ vs ض */}
                <div className="tajweed-bk-pair-col is-sky">
                  <div className="tajweed-bk-pair-head">
                    <span className="tajweed-bk-pair-badge is-sky">ظ</span>
                    <span className="tajweed-bk-pair-vs">لا تخلطها مع</span>
                    <span className="tajweed-bk-pair-confused">ض</span>
                  </div>
                  <div className="tajweed-bk-pair-box">
                    <div className="tajweed-bk-subhead">
                      <span className="is-sky">بحرف ظ</span>
                      <span />
                      <span className="is-contrast">بحرف ض</span>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-sky">
                        <ColoredPairWord target="ظَ" after="لَّ" tone="sky" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord target="ضَ" after="لَّ" tone="contrast" />
                      </div>
                    </div>
                    <div className="tajweed-bk-pair-row">
                      <div className="tajweed-bk-word-chip is-sky">
                        <ColoredPairWord before="نَا" target="ظِ" after="رَةٌ" tone="sky" />
                      </div>
                      <span className="tajweed-bk-neq">≠</span>
                      <div className="tajweed-bk-word-chip is-contrast">
                        <ColoredPairWord before="نَا" target="ضِ" after="رَةٌ" tone="contrast" />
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

          {/* Exercise 1: Letters Recognition (from LATHAWIYA_LETTER_POOL) */}
          <section className="tajweed-bk-card tajweed-bk-ex-card">
            <div className="tajweed-bk-ex-head">
              <span className="tajweed-bk-ex-num is-letters">١</span>
              <div className="tajweed-bk-ex-head-text">
                <h3 className="tajweed-bk-ex-title">ميّز الحروف اللثوية</h3>
                <p className="tajweed-bk-ex-inst">ضع دائرة حول الحروف اللثوية الثلاثة فقط:</p>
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

          {/* Exercise 2: Words Extraction (from LATHAWIYA_WORD_BANK) */}
          <section className="tajweed-bk-card tajweed-bk-ex-card">
            <div className="tajweed-bk-ex-head">
              <span className="tajweed-bk-ex-num is-words">٢</span>
              <div className="tajweed-bk-ex-head-text">
                <h3 className="tajweed-bk-ex-title">استخرج الحرف اللثوي</h3>
                <p className="tajweed-bk-ex-inst">حوّط الحرف اللثوي وضع (✓) للكلمة التي تحويه أو (✗) لغيرها:</p>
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

          {/* Exercise 3: Similar Letters Contrast Quiz (exact 6 pairs from lesson explanation, 3x2 grid) */}
          <section className="tajweed-bk-card tajweed-bk-ex-card">
            <div className="tajweed-bk-ex-head">
              <span className="tajweed-bk-ex-num is-contrast">٣</span>
              <div className="tajweed-bk-ex-head-text">
                <h3 className="tajweed-bk-ex-title">فرّق بين المتشابهات</h3>
                <p className="tajweed-bk-ex-inst">اختر الكلمة التي تحوي حرفاً لثوياً:</p>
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
                      const isSolvedTarget = showAnswers && opt.isLathawi;
                      const isSolvedDistractor = showAnswers && !opt.isLathawi;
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
              {/* Exercise 4: Quranic Application */}
              {renderQuranExercise()}

              {/* Essential Rule & Sign-off Bar */}
              {renderHomeCheckCard()}
            </>
          )}

          <footer className="tajweed-bk-footer">
            <span>
              {isHomeworkOnly
                ? 'مِنَصَّةُ تِلَاوَتِهِ · واجب الحروف اللثوية'
                : 'مِنَصَّةُ تِلَاوَتِهِ · قِسْمُ التَّجْوِيد'}
            </span>
            <span className="tajweed-bk-page-num">
              صفحة {toArabicDigits(isHomeworkOnly ? 1 : 2)} من {toArabicDigits(totalPages)}
            </span>
          </footer>
        </div>
      </article>

      {/* Optional Automatic Overflow Split Page (engages automatically if >4 ayahs or OS metrics overflow) */}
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
                  ? 'مِنَصَّةُ تِلَاوَتِهِ · واجب الحروف اللثوية'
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
