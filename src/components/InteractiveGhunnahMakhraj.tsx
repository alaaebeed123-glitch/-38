import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Square, Volume2 } from 'lucide-react';
import {
  playHusaryWordAudio,
  stopHusaryWordAudio,
  subscribeHusaryAudioState,
  type HusaryAudioPlaybackState,
} from '../utils/husaryWordAudio';

interface TajweedSegment {
  text: string;
  type: 'ghunnah' | 'silent' | 'mad' | 'qalqalah' | 'normal';
}

// Arabic characters that do NOT connect to the following (left) character in cursive script
const NON_CONNECTING_FORWARD = new Set(['ا', 'أ', 'إ', 'آ', 'ٱ', 'ء', 'د', 'ذ', 'ر', 'ز', 'و', 'ؤ', 'ة', ' ']);
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function toArabicDigits(n: number | string): string {
  return String(n).split('').map(c => (/[0-9]/.test(c) ? ARABIC_DIGITS[+c] : c)).join('');
}

function getBaseChars(str: string): string[] {
  // Strip combining diacritics / tashkeel
  return Array.from(str).filter(ch => !/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/.test(ch));
}

function formatConnectedTajweedSegments(segments: TajweedSegment[]): TajweedSegment[] {
  if (!segments || segments.length <= 1) return segments || [];
  return segments.map((seg, i) => {
    let text = seg.text;
    const baseChars = getBaseChars(text);
    if (baseChars.length === 0) return seg;

    const firstBase = baseChars[0];
    const lastBase = baseChars[baseChars.length - 1];

    // Connect with previous segment if previous letter connects forward
    if (i > 0) {
      const prevBaseChars = getBaseChars(segments[i - 1].text);
      const prevLastBase = prevBaseChars[prevBaseChars.length - 1];
      if (prevLastBase && !NON_CONNECTING_FORWARD.has(prevLastBase) && firstBase !== ' ') {
        text = '\u200D' + text;
      }
    }

    // Connect with next segment if current last letter connects forward
    if (i < segments.length - 1) {
      const nextBaseChars = getBaseChars(segments[i + 1].text);
      const nextFirstBase = nextBaseChars[0];
      if (lastBase && !NON_CONNECTING_FORWARD.has(lastBase) && nextFirstBase !== ' ') {
        text = text + '\u200D';
      }
    }

    return { ...seg, text };
  });
}

interface QuranGhunnahWord {
  id: string;
  word: string;
  letter: 'نّ' | 'مّ';
  segments: TajweedSegment[];
}

// Single graduated progression: 10 single-ghunnah Quranic words (5 نّ + 5 مّ)
const GHUNNAH_WORDS: QuranGhunnahWord[] = [
  {
    id: 'w1',
    word: 'إِنَّ',
    letter: 'نّ',
    segments: [
      { text: 'إِ', type: 'normal' },
      { text: 'نَّ', type: 'ghunnah' },
    ],
  },
  {
    id: 'w2',
    word: 'عَمَّ',
    letter: 'مّ',
    segments: [
      { text: 'عَ', type: 'normal' },
      { text: 'مَّ', type: 'ghunnah' },
    ],
  },
  {
    id: 'w3',
    word: 'ثُمَّ',
    letter: 'مّ',
    segments: [
      { text: 'ثُ', type: 'normal' },
      { text: 'مَّ', type: 'ghunnah' },
    ],
  },
  {
    id: 'w4',
    word: 'أَنَّ',
    letter: 'نّ',
    segments: [
      { text: 'أَ', type: 'normal' },
      { text: 'نَّ', type: 'ghunnah' },
    ],
  },
  {
    id: 'w5',
    word: 'لَمَّا',
    letter: 'مّ',
    segments: [
      { text: 'لَ', type: 'normal' },
      { text: 'مَّ', type: 'ghunnah' },
      { text: 'ا', type: 'normal' },
    ],
  },
  {
    id: 'w6',
    word: 'مِنَّا',
    letter: 'نّ',
    segments: [
      { text: 'مِ', type: 'normal' },
      { text: 'نَّ', type: 'ghunnah' },
      { text: 'ا', type: 'normal' },
    ],
  },
  {
    id: 'w7',
    word: 'مُحَمَّدٌ',
    letter: 'مّ',
    segments: [
      { text: 'مُحَ', type: 'normal' },
      { text: 'مَّ', type: 'ghunnah' },
      { text: 'دٌ', type: 'normal' },
    ],
  },
  {
    id: 'w8',
    word: 'جَهَنَّمَ',
    letter: 'نّ',
    segments: [
      { text: 'جَ', type: 'normal' },
      { text: 'هَ', type: 'normal' },
      { text: 'نَّ', type: 'ghunnah' },
      { text: 'مَ', type: 'normal' },
    ],
  },
  {
    id: 'w9',
    word: 'فَأُمُّهُ',
    letter: 'مّ',
    segments: [
      { text: 'فَأُ', type: 'normal' },
      { text: 'مُّ', type: 'ghunnah' },
      { text: 'هُ', type: 'normal' },
    ],
  },
  {
    id: 'w10',
    word: 'يَظُنُّونَ',
    letter: 'نّ',
    segments: [
      { text: 'يَظُ', type: 'normal' },
      { text: 'نُّ', type: 'ghunnah' },
      { text: 'ونَ', type: 'normal' },
    ],
  },
];

interface GhunnahTrainerProps {
  activeLetter?: 'نّ' | 'مّ';
  onLetterSelect?: (letter: 'نّ' | 'مّ') => void;
  playChime?: (success?: boolean) => void;
}

export const InteractiveGhunnahMakhraj: React.FC<GhunnahTrainerProps> = ({
  activeLetter,
  onLetterSelect,
}) => {
  // Index of active word in the graduated 10-word list
  const [currentWordIdx, setCurrentWordIdx] = useState(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const raw = window.localStorage.getItem('talakah_tajweed_ghunnah_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.currentWordIdx === 'number' && parsed.currentWordIdx >= 0) {
          return Math.min(Math.floor(parsed.currentWordIdx), GHUNNAH_WORDS.length - 1);
        }
      }
    } catch {
      // Ignore storage issues
    }
    return 0;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'talakah_tajweed_ghunnah_v1',
        JSON.stringify({ currentWordIdx })
      );
    } catch {
      // Ignore storage issues
    }
  }, [currentWordIdx]);

  const [isRestartLocked, setIsRestartLocked] = useState(false);
  const [audioState, setAudioState] = useState<HusaryAudioPlaybackState>({
    activeKey: null,
    status: 'idle',
  });

  useEffect(() => {
    const unsub = subscribeHusaryAudioState(setAudioState);
    return () => {
      unsub();
      stopHusaryWordAudio();
    };
  }, []);

  const safeWordIdx = GHUNNAH_WORDS.length > 0 ? currentWordIdx % GHUNNAH_WORDS.length : 0;
  const isFirstWord = safeWordIdx === 0;
  const isLastWord = GHUNNAH_WORDS.length > 0 && safeWordIdx === GHUNNAH_WORDS.length - 1;
  const activeWord = GHUNNAH_WORDS[safeWordIdx] || GHUNNAH_WORDS[0];
  const wordAudioKey = `ghunnah-trainer-${activeWord.id}`;
  const isWordAudioActive = audioState.activeKey === wordAudioKey && audioState.status !== 'idle';
  const isWordAudioLoading = audioState.activeKey === wordAudioKey && audioState.status === 'loading';
  const isWordAudioPlaying = audioState.activeKey === wordAudioKey && audioState.status === 'playing';

  // Sync external letter selection only when explicitly provided and changed
  const prevActiveLetterRef = useRef<GhunnahTrainerProps['activeLetter']>(activeLetter);
  useEffect(() => {
    if (activeLetter && activeLetter !== prevActiveLetterRef.current) {
      prevActiveLetterRef.current = activeLetter;
      const matchIdx = GHUNNAH_WORDS.findIndex(w => w.letter === activeLetter);
      if (matchIdx !== -1) {
        setCurrentWordIdx(matchIdx);
      }
    }
  }, [activeLetter]);

  // Brief cooldown when arriving at the final example so rapid taps on "التالية" don't accidentally restart
  useEffect(() => {
    if (!isLastWord) {
      setIsRestartLocked(false);
      return;
    }
    setIsRestartLocked(true);
    const timerId = window.setTimeout(() => {
      setIsRestartLocked(false);
    }, 1500);
    return () => window.clearTimeout(timerId);
  }, [isLastWord]);

  // Handle sequential transition (restarts cleanly at the end)
  const handleNextWord = () => {
    if (isLastWord && isRestartLocked) return;
    stopHusaryWordAudio();
    const nextIdx = isLastWord ? 0 : safeWordIdx + 1;
    if (GHUNNAH_WORDS.length > 0 && nextIdx === GHUNNAH_WORDS.length - 1) {
      setIsRestartLocked(true);
    } else {
      setIsRestartLocked(false);
    }
    setCurrentWordIdx(nextIdx);
    if (onLetterSelect && GHUNNAH_WORDS[nextIdx]) {
      onLetterSelect(GHUNNAH_WORDS[nextIdx].letter);
    }
  };

  const handlePrevWord = () => {
    if (isFirstWord) return;
    stopHusaryWordAudio();
    const prevIdx = safeWordIdx - 1;
    setCurrentWordIdx(prevIdx);
    if (onLetterSelect && GHUNNAH_WORDS[prevIdx]) {
      onLetterSelect(GHUNNAH_WORDS[prevIdx].letter);
    }
  };

  // Play or stop Sheikh Al-Husary's recording for the active word
  const handleSheikhTurn = () => {
    if (isWordAudioActive) {
      stopHusaryWordAudio();
      return;
    }
    playHusaryWordAudio(activeWord.word, wordAudioKey);
  };

  return (
    <div className="ghunnah-trainer-clean-card" id="ghunnahTrainerCard">
      {/* 1. Clean Single-Row Heading + Word Progress Counter */}
      <div className="trainer-top-header">
        <div className="trainer-level-selector-row is-single-track" id="trainerLevelSelectorRow">
          <div className="trainer-heading-group">
            <div className="trainer-card-heading" id="ghunnahTrainerHeading">
              تدرّب على زمن الغُنّة
            </div>
            <p className="trainer-card-subtitle">
              اسمع الشيخ أولاً، ثم اقرأ بنفس طول الغُنّة
            </p>
          </div>

          {/* Word Progress Indicator */}
          <div
            className={`trainer-word-counter-badge ${isLastWord ? 'is-finished' : ''}`}
            id="trainerWordCounter"
          >
            {isLastWord && (
              <Check className="w-3.5 h-3.5 ml-0.5 text-emerald-300" strokeWidth={3} aria-hidden="true" />
            )}
            <span className={`counter-current ${isLastWord ? 'is-finished' : ''}`}>
              {toArabicDigits(safeWordIdx + 1)}
            </span>
            <span className="counter-sep">/</span>
            <span className="counter-total">{toArabicDigits(GHUNNAH_WORDS.length)}</span>
          </div>
        </div>
      </div>

      {/* 2. Center Stage: Hero Quranic Word + Sheikh Audio Button */}
      <div className="trainer-unified-stage">
        <div
          className={`trainer-beat-stage is-listen-only ${
            isWordAudioActive ? 'is-audio-active' : ''
          }`}
        >
          {/* Read-only Hero Quranic Word Display */}
          <div
            key={activeWord.id}
            className="trainer-core-word is-listen-only"
            id="ghunnahWordDisplay"
            dir="rtl"
          >
            <span className="inline">
              {activeWord.segments && activeWord.segments.length > 0
                ? formatConnectedTajweedSegments(activeWord.segments).map((seg, i) => (
                    <span key={i} className={`tajweed-char tajweed-${seg.type}`}>
                      {seg.text}
                    </span>
                  ))
                : activeWord.word}
            </span>
          </div>

          {/* Single Primary Listen Action */}
          <div className="trainer-sheikh-step is-listen-only">
            <button
              type="button"
              id="btnListenGhunnahWord"
              className={`trainer-turn-btn is-sheikh is-listen-only ${
                isWordAudioLoading ? 'is-loading' : isWordAudioPlaying ? 'is-active' : ''
              }`}
              onClick={handleSheikhTurn}
              aria-label={`استمع لتلاوة الشيخ لـ ${activeWord.word}`}
              aria-pressed={isWordAudioActive}
            >
              {isWordAudioPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5 ml-2 fill-current shrink-0" />
                  <span>إيقاف</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 ml-2 shrink-0" />
                  <span>استمع للشيخ</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 3. Bottom Navigation Bar Only: Previous & Next */}
      <div className="trainer-clean-actions">
        <button
          type="button"
          id="btnPrevGhunnahWord"
          className="trainer-nav-word-btn"
          onClick={handlePrevWord}
          disabled={isFirstWord}
          aria-disabled={isFirstWord}
          title={isFirstWord ? 'أنت على المثال الأول' : 'الانتقال للكلمة السابقة'}
        >
          <ArrowRight className="w-4 h-4 ml-1.5" />
          <span>السابقة</span>
        </button>

        <button
          type="button"
          id="btnNextGhunnahWord"
          className={`trainer-nav-word-btn ${isLastWord ? 'is-restart-end' : ''}`}
          onClick={handleNextWord}
          disabled={isLastWord && isRestartLocked}
          aria-disabled={isLastWord && isRestartLocked}
          title={
            isLastWord
              ? isRestartLocked
                ? 'انتظر لحظة لتجنب الإعادة بالخطأ'
                : 'إعادة الأمثلة من البداية'
              : 'الانتقال للكلمة التالية'
          }
        >
          {isLastWord ? (
            <>
              <RotateCcw className="w-3.5 h-3.5 ml-1.5" />
              <span>إعادة الأمثلة</span>
            </>
          ) : (
            <>
              <span>التالية</span>
              <ArrowLeft className="w-4 h-4 mr-1.5" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
