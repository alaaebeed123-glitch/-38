import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';

import { ChallengeTimerDock, type ChallengeTimerMode } from './tajweed/ChallengeTimerDock';
import { MushafProgram, prefetchMushafDataset } from './MushafProgram';
import { type MushafLetterUnit } from './MushafLineRow';
import { QALQALAH_LETTERS, QALQALAH_WORDS_BANK } from '../data/qalqalahData';
import { QALQALAH_HUSARY_AUDIO_MAP } from '../data/qalqalahHusaryAudioMap';
import { tokenizeMushafText } from '../utils/mushafData';
import { playTabSwitch } from '../utils/feedbackEffects';
import {
  playHusaryWordAudio,
  stopHusaryWordAudio,
  subscribeHusaryAudioState,
  type HusaryAudioPlaybackState,
} from '../utils/husaryWordAudio';
import {
  type WordBankItem,
} from '../utils/lathawiyaChallenge';
import {
  QALQALAH_EXTRACT_WORD_BANK,
  QALQALAH_TARGETS,
  buildQalqalahLevel1Cards,
  buildQalqalahUnifiedDegreeRound,
  buildQalqalahUnifiedRound,
  getQalqalahTargetTokenIndices,
  isQalqalahSakinTile,
  tokenizeQalqalahWord,
  type QalqalahDegreeQuizItem,
  type QalqalahLetter,
} from '../utils/qalqalahChallenge';
import {
  panelVariants,
  staggerItemVariants,
  type TajweedTabId,
} from './tajweed/tajweedConfig';

type QalqalahHighlightKey = 'lathawiya-emerald' | 'lathawiya-amber';

const IS_BLINK_TEXT_SHAPER =
  typeof navigator !== 'undefined' &&
  !/iPhone|iPad|iPod/i.test(navigator.userAgent) &&
  /Chrome\/|Chromium\/|Edg\/|OPR\//.test(navigator.userAgent);

const qalqalahHighlightRanges: Record<QalqalahHighlightKey, Set<Range>> = {
  'lathawiya-emerald': new Set(),
  'lathawiya-amber': new Set(),
};

function syncQalqalahCssHighlights(): void {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight === 'undefined') {
    return;
  }
  const hlRegistry = (CSS as unknown as { highlights: Map<string, Highlight> }).highlights;
  (Object.keys(qalqalahHighlightRanges) as QalqalahHighlightKey[]).forEach((key) => {
    const ranges = qalqalahHighlightRanges[key];
    if (ranges.size > 0) {
      hlRegistry.set(key, new Highlight(...Array.from(ranges)));
    } else {
      hlRegistry.delete(key);
    }
  });
}

const QalqalahExampleWord: React.FC<{
  before?: string;
  target: string;
  after?: string;
  theme: 'emerald' | 'amber';
  title: string;
  audioState: HusaryAudioPlaybackState;
}> = ({ before = '', target, after = '', theme, title, audioState }) => {
  const chipRef = useRef<HTMLSpanElement | null>(null);
  const fullText = `${before}${target}${after}`;
  const audioKey = `qalqalah-pair:${fullText}`;
  const isThisActive = audioState.activeKey === audioKey && audioState.status !== 'idle';
  const isThisLoading = audioState.activeKey === audioKey && audioState.status === 'loading';
  const isThisPlaying = audioState.activeKey === audioKey && audioState.status === 'playing';
  const surahRef = QALQALAH_HUSARY_AUDIO_MAP[fullText]?.surah;
  const highlightKey: QalqalahHighlightKey = `lathawiya-${theme}`;

  useLayoutEffect(() => {
    if (IS_BLINK_TEXT_SHAPER) return;
    const el = chipRef.current;
    const textNode = el?.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return;

    const start = before.length;
    const end = Math.min(textNode.textContent?.length ?? 0, start + target.length);
    if (end <= start) return;

    const range = document.createRange();
    range.setStart(textNode, start);
    range.setEnd(textNode, end);
    qalqalahHighlightRanges[highlightKey].add(range);
    syncQalqalahCssHighlights();

    return () => {
      qalqalahHighlightRanges[highlightKey].delete(range);
      syncQalqalahCssHighlights();
    };
  }, [before, target, after, highlightKey]);

  return (
    <button
      type="button"
      className={`lathawiya-word-chip is-target nm-example-word-btn ${
        isThisLoading ? 'is-audio-loading' : ''
      } ${isThisPlaying ? 'is-audio-playing' : ''}`}
      dir="rtl"
      title={surahRef ? `${title} · استمع إلى نطق الكلمة (${surahRef})` : `${title} · استمع إلى نطق الكلمة`}
      aria-pressed={isThisActive}
      onClick={() => playHusaryWordAudio(fullText, audioKey)}
    >
      <span className="lathawiya-word-audio-icon" aria-hidden="true">
        {isThisLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Volume2 className="w-3.5 h-3.5" />
        )}
      </span>
      <span ref={chipRef} className="lathawiya-word-text">
        {IS_BLINK_TEXT_SHAPER ? (
          <>
            {before}
            <span className="highlight-target-char correct">{target}</span>
            {after}
          </>
        ) : (
          fullText
        )}
      </span>
    </button>
  );
};

interface QalqalahSectionProps {
  isActive?: boolean;
  activeTab: TajweedTabId;
  tabDirection: 1 | -1;
  onTabChange?: (tab: TajweedTabId) => void;
  playChime: (success?: boolean) => void;
  triggerConfetti: () => void;
  toArabicDigits: (n: number | string) => string;
}

const isCardTarget = isQalqalahSakinTile;

export const QalqalahSection: React.FC<QalqalahSectionProps> = ({
  isActive = true,
  activeTab,
  tabDirection,
  onTabChange,
  playChime,
  triggerConfetti,
  toArabicDigits,
}) => {
  // Tab 1: Active letter & studio degree
  const [selectedLetter, setSelectedLetter] = useState<QalqalahLetter>(() => {
    if (typeof window === 'undefined') return 'ق';
    try {
      const raw = window.localStorage.getItem('talakah_tajweed_qalqalah_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if ((QALQALAH_TARGETS as readonly string[]).includes(parsed?.selectedLetter)) {
          return parsed.selectedLetter as QalqalahLetter;
        }
      }
    } catch {
      // Ignore storage issues
    }
    return 'ق';
  });

  const [activeDegreeDemo, setActiveDegreeDemo] = useState<'كبرى' | 'صغرى'>(() => {
    if (typeof window === 'undefined') return 'كبرى';
    try {
      const raw = window.localStorage.getItem('talakah_tajweed_qalqalah_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.activeDegreeDemo === 'صغرى') return 'صغرى';
      }
    } catch {
      // Ignore storage issues
    }
    return 'كبرى';
  });

  const [isDemoBouncing, setIsDemoBouncing] = useState(false);
  const bounceTimeoutRef = useRef<number | null>(null);

  const [husaryAudioState, setHusaryAudioState] = useState<HusaryAudioPlaybackState>({
    activeKey: null,
    status: 'idle',
  });

  useEffect(() => {
    const unsubHusary = subscribeHusaryAudioState(setHusaryAudioState);
    return () => {
      unsubHusary();
      stopHusaryWordAudio();
      if (bounceTimeoutRef.current !== null) {
        window.clearTimeout(bounceTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    stopHusaryWordAudio();
  }, [activeTab]);

  const triggerDemoPulse = () => {
    if (bounceTimeoutRef.current !== null) {
      window.clearTimeout(bounceTimeoutRef.current);
    }
    setIsDemoBouncing(true);
    bounceTimeoutRef.current = window.setTimeout(() => {
      setIsDemoBouncing(false);
      bounceTimeoutRef.current = null;
    }, 600);
  };

  // Tab 2: Level 1 Countdown State (14 cards: قْ طْ بْ جْ دْ vs vowelized/other sakin)
  const [level1Cards, setLevel1Cards] = useState<string[]>(() => buildQalqalahLevel1Cards());
  const level1TotalTargets = level1Cards.filter(isCardTarget).length;
  const [level1CorrectSet, setLevel1CorrectSet] = useState<Set<number>>(new Set());
  const [level1Revealed, setLevel1Revealed] = useState(false);
  const [level1WrongIndex, setLevel1WrongIndex] = useState<number | null>(null);
  const [level1TimerMode, setLevel1TimerMode] = useState<ChallengeTimerMode>('unlimited');
  const [level1InitialDuration, setLevel1InitialDuration] = useState(30);
  const [level1TimeLeft, setLevel1TimeLeft] = useState(0);
  const [level1Active, setLevel1Active] = useState(true);
  const [level1TimerStatus, setLevel1TimerStatus] = useState<'idle' | 'running' | 'paused' | 'finished'>('idle');
  const [durationPopoverOpen, setDurationPopoverOpen] = useState(false);
  const timerClockWrapperRef = useRef<HTMLDivElement>(null);

  // Tab 3 - Extraction: Progressive 10-Word Extraction Round (ordered easiest -> hardest)
  const [wordsSession, setWordsSession] = useState<WordBankItem[]>(() =>
    buildQalqalahUnifiedRound(QALQALAH_EXTRACT_WORD_BANK)
  );
  const [wordIdx, setWordIdx] = useState(0);
  const [wordsCompletedSet, setWordsCompletedSet] = useState<Set<number>>(() => new Set());
  const [wordsHadMistakeSet, setWordsHadMistakeSet] = useState<Set<number>>(() => new Set());
  const [wordsFirstTrySet, setWordsFirstTrySet] = useState<Set<number>>(() => new Set());
  const [wordsSummaryOpen, setWordsSummaryOpen] = useState(false);

  const [wordFoundLetters, setWordFoundLetters] = useState<Set<number>>(new Set());
  const [wordWrongLetterIdx, setWordWrongLetterIdx] = useState<number | null>(null);
  const [wordNoneWrong, setWordNoneWrong] = useState(false);
  const [wordNoneCorrect, setWordNoneCorrect] = useState(false);
  const [wordRevealed, setWordRevealed] = useState(false);
  const [isWordsRestartLocked, setIsWordsRestartLocked] = useState(false);
  const wordWrongTimeoutRef = useRef<number | null>(null);

  // Tab 3 - Mode 2: Balanced 8-Question Degree Discrimination Round ('كبرى' vs 'صغرى')
  const [degreeQuizSession, setDegreeQuizSession] = useState<QalqalahDegreeQuizItem[]>(() =>
    buildQalqalahUnifiedDegreeRound(QALQALAH_WORDS_BANK)
  );
  const [degreeQuizIdx, setDegreeQuizIdx] = useState(0);
  const [degreeQuizAnswers, setDegreeQuizAnswers] = useState<Record<number, 'كبرى' | 'صغرى'>>({});
  const [degreeQuizSummaryOpen, setDegreeQuizSummaryOpen] = useState(false);
  const [isDegreeRestartLocked, setIsDegreeRestartLocked] = useState(false);

  // Tab 4: Application Sub-tabs ('surah' | 'free')
  const [activeSubTab, setActiveSubTab] = useState<'surah' | 'free'>(() => {
    if (typeof window === 'undefined') return 'surah';
    try {
      const raw = window.localStorage.getItem('talakah_tajweed_qalqalah_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.activeSubTab === 'free') return 'free';
      }
    } catch {
      // Ignore storage issues
    }
    return 'surah';
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'talakah_tajweed_qalqalah_v2',
        JSON.stringify({ selectedLetter, activeDegreeDemo, activeSubTab })
      );
    } catch {
      // Ignore storage issues
    }
  }, [selectedLetter, activeDegreeDemo, activeSubTab]);

  useEffect(() => {
    if (activeTab === 'apply') {
      prefetchMushafDataset();
    }
  }, [activeTab]);

  // Tab 4: Free Text State
  const [freeText, setFreeText] = useState('');
  const [appliedFreeText, setAppliedFreeText] = useState('');
  const [freeCorrectSet, setFreeCorrectSet] = useState<Set<number>>(new Set());
  const [freeRevealed, setFreeRevealed] = useState(false);
  const [freeStatus, setFreeStatus] = useState<{ msg: string; kind: 'ok' | 'bad' | null }>({
    msg: '',
    kind: null,
  });
  const [freeWrongIdx, setFreeWrongIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!isActive) {
      stopHusaryWordAudio();
      setDurationPopoverOpen(false);
      setLevel1TimerStatus((prev) => (prev === 'running' ? 'paused' : prev));
    }
  }, [isActive]);

  useEffect(() => {
    if (!isActive || !durationPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (timerClockWrapperRef.current && !timerClockWrapperRef.current.contains(e.target as Node)) {
        setDurationPopoverOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDurationPopoverOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isActive, durationPopoverOpen]);

  useEffect(() => {
    if (activeTab !== 'letters') {
      setDurationPopoverOpen(false);
    }
  }, [activeTab]);

  // Tab 2 Handlers
  const startLevel1Round = () => {
    setLevel1Cards(buildQalqalahLevel1Cards());
    setLevel1CorrectSet(new Set());
    setLevel1Revealed(false);
    setLevel1WrongIndex(null);
    setLevel1TimeLeft(level1TimerMode === 'unlimited' ? 0 : level1InitialDuration);
    setLevel1Active(true);
    setLevel1TimerStatus('idle');
    setDurationPopoverOpen(false);
  };

  const handleStartOrPauseTimer = () => {
    setDurationPopoverOpen(false);
    if (level1TimerStatus === 'idle') {
      setLevel1TimerStatus('running');
    } else if (level1TimerStatus === 'running') {
      setLevel1TimerStatus('paused');
    } else if (level1TimerStatus === 'paused') {
      setLevel1TimerStatus('running');
    } else if (level1TimerStatus === 'finished') {
      startLevel1Round();
    }
  };

  const handleResetTimer = () => {
    setDurationPopoverOpen(false);
    setLevel1TimeLeft(level1TimerMode === 'unlimited' ? 0 : level1InitialDuration);
    setLevel1CorrectSet(new Set());
    setLevel1Revealed(false);
    setLevel1WrongIndex(null);
    setLevel1Active(true);
    setLevel1TimerStatus('idle');
  };

  const handleSelectPresetDuration = (seconds: number) => {
    if (level1TimerStatus === 'finished' || level1Revealed) {
      setLevel1Cards(buildQalqalahLevel1Cards());
    }
    setLevel1TimerMode('countdown');
    setLevel1InitialDuration(seconds);
    setLevel1TimeLeft(seconds);
    setLevel1Active(true);
    setLevel1TimerStatus('idle');
    setLevel1CorrectSet(new Set());
    setLevel1Revealed(false);
    setLevel1WrongIndex(null);
    setDurationPopoverOpen(false);
  };

  const handleSelectTimerMode = (mode: ChallengeTimerMode) => {
    setDurationPopoverOpen(false);
    if (mode === level1TimerMode) return;

    if (level1TimerStatus === 'finished' || level1Revealed) {
      setLevel1Cards(buildQalqalahLevel1Cards());
    }
    setLevel1CorrectSet(new Set());
    setLevel1Revealed(false);
    setLevel1WrongIndex(null);
    setLevel1Active(true);
    setLevel1TimerMode(mode);
    setLevel1TimeLeft(mode === 'unlimited' ? 0 : level1InitialDuration);
    setLevel1TimerStatus('idle');
  };

  useEffect(() => {
    if (!isActive || activeTab !== 'letters' || !level1Active || level1TimerStatus !== 'running') return;
    const timer = window.setInterval(() => {
      setLevel1TimeLeft((prev) =>
        level1TimerMode === 'unlimited' ? prev + 1 : prev > 0 ? prev - 1 : 0
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive, activeTab, level1Active, level1TimerStatus, level1TimerMode]);

  useEffect(() => {
    if (
      activeTab === 'letters' &&
      level1TimerMode === 'countdown' &&
      level1TimerStatus === 'running' &&
      level1TimeLeft <= 0
    ) {
      setLevel1Active(false);
      setLevel1TimerStatus('finished');
      playChime(false);
    }
  }, [activeTab, level1TimerMode, level1TimeLeft, level1TimerStatus, playChime]);

  const handleLevel1Click = (ch: string, index: number) => {
    if (!level1Active || level1CorrectSet.has(index)) return;

    if (level1TimerStatus === 'idle' || level1TimerStatus === 'paused') {
      setLevel1TimerStatus('running');
    }

    if (isCardTarget(ch)) {
      playChime(true);
      const nextSet = new Set(level1CorrectSet);
      nextSet.add(index);
      setLevel1CorrectSet(nextSet);

      if (nextSet.size === level1TotalTargets) {
        setLevel1Active(false);
        setLevel1TimerStatus('finished');
        triggerConfetti();
      }
    } else {
      playChime(false);
      setLevel1WrongIndex(index);
      window.setTimeout(() => setLevel1WrongIndex(null), 450);
    }
  };

  // Tab 3 Mode 1 Handlers
  const applyWordStateForIndex = (
    targetIdx: number,
    session: readonly WordBankItem[],
    completedSet: ReadonlySet<number>
  ) => {
    if (wordWrongTimeoutRef.current !== null) {
      window.clearTimeout(wordWrongTimeoutRef.current);
      wordWrongTimeoutRef.current = null;
    }
    setWordWrongLetterIdx(null);
    setWordNoneWrong(false);
    setWordRevealed(false);

    if (completedSet.has(targetIdx)) {
      const targetItem = session[targetIdx];
      if (targetItem?.has) {
        const targetIndices = getQalqalahTargetTokenIndices(tokenizeQalqalahWord(targetItem.w));
        setWordFoundLetters(new Set(targetIndices));
        setWordNoneCorrect(false);
      } else {
        setWordFoundLetters(new Set());
        setWordNoneCorrect(true);
      }
      return;
    }

    setWordFoundLetters(new Set());
    setWordNoneCorrect(false);
  };

  const startWordsSession = () => {
    stopHusaryWordAudio();
    const nextRound = buildQalqalahUnifiedRound(QALQALAH_EXTRACT_WORD_BANK);
    const emptyCompleted = new Set<number>();
    setWordsSession(nextRound);
    setWordIdx(0);
    setWordsCompletedSet(emptyCompleted);
    setWordsHadMistakeSet(new Set());
    setWordsFirstTrySet(new Set());
    setWordsSummaryOpen(false);
    applyWordStateForIndex(0, nextRound, emptyCompleted);
  };

  // Tab 4 Degree Quiz Handlers
  const startDegreeQuizSession = () => {
    stopHusaryWordAudio();
    setDegreeQuizSession(buildQalqalahUnifiedDegreeRound(QALQALAH_WORDS_BANK));
    setDegreeQuizIdx(0);
    setDegreeQuizAnswers({});
    setDegreeQuizSummaryOpen(false);
  };

  const currentWordItem = wordsSession[wordIdx] || QALQALAH_EXTRACT_WORD_BANK[0];
  const currentWordTokens = tokenizeQalqalahWord(currentWordItem.w);
  const currentWordTargetIndices = getQalqalahTargetTokenIndices(currentWordTokens);

  const handleWordLetterTap = (isTarget: boolean, idx: number) => {
    if (wordFoundLetters.has(idx) || wordsCompletedSet.has(wordIdx)) return;

    if (wordWrongTimeoutRef.current !== null) {
      window.clearTimeout(wordWrongTimeoutRef.current);
      wordWrongTimeoutRef.current = null;
    }

    if (isTarget) {
      playChime(true);
      setWordWrongLetterIdx(null);
      setWordNoneWrong(false);
      const nextFound = new Set(wordFoundLetters);
      nextFound.add(idx);
      setWordFoundLetters(nextFound);

      if (nextFound.size >= currentWordTargetIndices.length && currentWordTargetIndices.length > 0) {
        const tappedWordIdx = wordIdx;
        const totalInRound = wordsSession.length;
        const nextCompletedSize = wordsCompletedSet.has(tappedWordIdx)
          ? wordsCompletedSet.size
          : wordsCompletedSet.size + 1;

        setWordsCompletedSet((prev) => {
          const next = new Set(prev);
          next.add(tappedWordIdx);
          return next;
        });
        if (!wordsHadMistakeSet.has(tappedWordIdx) && !wordRevealed) {
          setWordsFirstTrySet((prev) => {
            const next = new Set(prev);
            next.add(tappedWordIdx);
            return next;
          });
        }

        if (nextCompletedSize === totalInRound) {
          triggerConfetti();
        }
      }
    } else {
      playChime(false);
      const tappedWordIdx = wordIdx;
      setWordsHadMistakeSet((prev) => {
        const next = new Set(prev);
        next.add(tappedWordIdx);
        return next;
      });
      setWordWrongLetterIdx(idx);
      wordWrongTimeoutRef.current = window.setTimeout(() => {
        setWordWrongLetterIdx(null);
      }, 2200);
    }
  };

  const handleWordNoneClick = () => {
    if (wordsCompletedSet.has(wordIdx)) return;

    if (wordWrongTimeoutRef.current !== null) {
      window.clearTimeout(wordWrongTimeoutRef.current);
      wordWrongTimeoutRef.current = null;
    }

    const activeWordIdx = wordIdx;
    const totalInRound = wordsSession.length;

    if (!currentWordItem.has) {
      playChime(true);
      setWordWrongLetterIdx(null);
      setWordNoneWrong(false);
      setWordNoneCorrect(true);
      const nextCompletedSize = wordsCompletedSet.has(activeWordIdx)
        ? wordsCompletedSet.size
        : wordsCompletedSet.size + 1;

      setWordsCompletedSet((prev) => {
        const next = new Set(prev);
        next.add(activeWordIdx);
        return next;
      });
      if (!wordsHadMistakeSet.has(activeWordIdx) && !wordRevealed) {
        setWordsFirstTrySet((prev) => {
          const next = new Set(prev);
          next.add(activeWordIdx);
          return next;
        });
      }

      if (nextCompletedSize === totalInRound) {
        triggerConfetti();
      }
    } else {
      playChime(false);
      setWordsHadMistakeSet((prev) => {
        const next = new Set(prev);
        next.add(activeWordIdx);
        return next;
      });
      setWordNoneWrong(true);
      wordWrongTimeoutRef.current = window.setTimeout(() => {
        setWordNoneWrong(false);
      }, 2200);
    }
  };

  const isWordsFirst = wordIdx === 0;
  const isWordsLast = wordsSession.length > 0 && wordIdx === wordsSession.length - 1;

  useEffect(() => {
    if (!isWordsLast) {
      setIsWordsRestartLocked(false);
      return;
    }
    setIsWordsRestartLocked(true);
    const timerId = window.setTimeout(() => {
      setIsWordsRestartLocked(false);
    }, 1500);
    return () => window.clearTimeout(timerId);
  }, [isWordsLast, wordsSession]);

  const handleWordsPrev = () => {
    if (isWordsFirst) return;
    stopHusaryWordAudio();
    const prevIdx = wordIdx - 1;
    setWordIdx(prevIdx);
    applyWordStateForIndex(prevIdx, wordsSession, wordsCompletedSet);
  };

  const handleWordsNext = () => {
    if (isWordsLast && isWordsRestartLocked) return;
    stopHusaryWordAudio();
    if (!isWordsLast) {
      const nextIdx = wordIdx + 1;
      if (nextIdx === wordsSession.length - 1) {
        setIsWordsRestartLocked(true);
      }
      setWordIdx(nextIdx);
      applyWordStateForIndex(nextIdx, wordsSession, wordsCompletedSet);
    } else {
      setIsWordsRestartLocked(false);
      startWordsSession();
    }
  };

  const handleWordsNextRef = useRef(handleWordsNext);
  handleWordsNextRef.current = handleWordsNext;

  useEffect(() => {
    if (!isActive || activeTab !== 'words' || wordsSummaryOpen) return;
    const handleSpaceNext = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[role="dialog"], .modal-backdrop'))
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"], .modal-backdrop')) return;
      e.preventDefault();
      e.stopPropagation();
      handleWordsNextRef.current();
    };
    window.addEventListener('keydown', handleSpaceNext, true);
    return () => window.removeEventListener('keydown', handleSpaceNext, true);
  }, [isActive, activeTab, wordsSummaryOpen]);

  const currentDegreeQuizItem = degreeQuizSession[degreeQuizIdx] || degreeQuizSession[0];
  const selectedDegreeAnswer = degreeQuizAnswers[degreeQuizIdx] ?? null;
  const isDegreeQuizAnswered = selectedDegreeAnswer !== null;
  const degreeQuizCorrectCount = degreeQuizSession.reduce(
    (count, item, idx) => count + (degreeQuizAnswers[idx] === item.degree ? 1 : 0),
    0
  );
  const degreeQuizAnsweredCount = Object.keys(degreeQuizAnswers).length;
  const isDegreeQuizFirst = degreeQuizIdx === 0;
  const isDegreeQuizLast = degreeQuizSession.length > 0 && degreeQuizIdx === degreeQuizSession.length - 1;

  useEffect(() => {
    if (!isDegreeQuizLast) {
      setIsDegreeRestartLocked(false);
      return;
    }
    setIsDegreeRestartLocked(true);
    const timerId = window.setTimeout(() => {
      setIsDegreeRestartLocked(false);
    }, 1500);
    return () => window.clearTimeout(timerId);
  }, [isDegreeQuizLast, degreeQuizSession]);

  const handleDegreeQuizSelect = (chosenDegree: 'كبرى' | 'صغرى') => {
    if (isDegreeQuizAnswered || !currentDegreeQuizItem) return;
    const isCorrect = chosenDegree === currentDegreeQuizItem.degree;
    playChime(isCorrect);
    const activeQIdx = degreeQuizIdx;
    const totalInRound = degreeQuizSession.length;
    const nextAnswers = { ...degreeQuizAnswers, [activeQIdx]: chosenDegree };

    setDegreeQuizAnswers(nextAnswers);

    if (Object.keys(nextAnswers).length === totalInRound) {
      triggerConfetti();
    }
  };

  const handleDegreeQuizPrev = () => {
    if (isDegreeQuizFirst) return;
    stopHusaryWordAudio();
    setDegreeQuizIdx(degreeQuizIdx - 1);
  };

  const handleDegreeQuizNext = () => {
    if (isDegreeQuizLast && isDegreeRestartLocked) return;
    stopHusaryWordAudio();
    if (!isDegreeQuizLast) {
      const nextIdx = degreeQuizIdx + 1;
      if (nextIdx === degreeQuizSession.length - 1) {
        setIsDegreeRestartLocked(true);
      }
      setDegreeQuizIdx(nextIdx);
    } else {
      setIsDegreeRestartLocked(false);
      startDegreeQuizSession();
    }
  };

  // Tab 4: Free Text Tokenization with true Qalqalah detection
  const freeTokens = tokenizeMushafText(
    appliedFreeText,
    ['ق', 'ط', 'ب', 'ج', 'د'],
    'qalqalah',
    { allowTrailingWaqf: true }
  );
  const freeTotalTargets = freeTokens.filter((t) => t.type === 'letter' && t.isTarget).length;

  const handleFreeLetterClick = (unit: MushafLetterUnit, idx: number) => {
    if (freeCorrectSet.has(idx)) {
      const next = new Set(freeCorrectSet);
      next.delete(idx);
      setFreeCorrectSet(next);
      setFreeStatus({ msg: '', kind: null });
      return;
    }

    if (unit.isTarget) {
      playChime(true);
      const next = new Set(freeCorrectSet);
      next.add(idx);
      setFreeCorrectSet(next);
      setFreeStatus({ msg: 'أحسنت! هذا حرف قلقلة صحيح ✓', kind: 'ok' });
      if (next.size === freeTotalTargets && freeTotalTargets > 0) {
        setFreeStatus({ msg: 'ممتاز! وجدت كل حروف القلقلة في النص ✓', kind: 'ok' });
        triggerConfetti();
      }
    } else {
      playChime(false);
      setFreeWrongIdx(idx);
      setFreeStatus({ msg: 'حاول مرة أخرى، هذا الحرف ليس مقلقلًا هنا', kind: 'bad' });
      window.setTimeout(() => setFreeWrongIdx(null), 450);
    }
  };

  // Tab 1 Letter Card Click with 3D ripple
  const handleLetterCardClick = (letter: QalqalahLetter, e: React.MouseEvent<HTMLDivElement>) => {
    const cardEl = e.currentTarget;
    cardEl.classList.remove('tapped', 'card-active');
    void cardEl.offsetWidth;
    cardEl.classList.add('tapped', 'card-active');

    const rect = cardEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const size = Math.max(rect.width, rect.height) * 1.7;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${x - size / 2}px`;
    ripple.style.top = `${y - size / 2}px`;
    cardEl.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 650);

    setSelectedLetter(letter);
    playChime(true);
  };

  const selectedLetterInfo = QALQALAH_LETTERS[selectedLetter];
  const studioWord =
    activeDegreeDemo === 'كبرى'
      ? selectedLetterInfo.examples.kubra.word
      : selectedLetterInfo.examples.sughra.word;
  const studioMeaning =
    activeDegreeDemo === 'كبرى'
      ? selectedLetterInfo.examples.kubra.meaning
      : selectedLetterInfo.examples.sughra.meaning;
  const studioAudioKey = `qalqalah-studio:${activeDegreeDemo}:${studioWord}`;
  const isStudioLoading =
    husaryAudioState.activeKey === studioAudioKey && husaryAudioState.status === 'loading';
  const isStudioPlaying =
    husaryAudioState.activeKey === studioAudioKey && husaryAudioState.status === 'playing';
  const isPulseVibrating = isDemoBouncing || isStudioLoading || isStudioPlaying;

  const avatarColorClass =
    selectedLetter === 'ق'
      ? 'bg-emerald-600'
      : selectedLetter === 'ط'
      ? 'bg-amber-600'
      : selectedLetter === 'ب'
      ? 'bg-sky-600'
      : selectedLetter === 'ج'
      ? 'bg-purple-600'
      : 'bg-rose-600';

  return (
    <AnimatePresence initial={false} mode="wait" custom={tabDirection}>
      {/* TAB 1: EXPLANATION */}
      {activeTab === 'explain' && (
        <motion.section
          key="explain-qalqalah"
          className="panel active"
          id="panel-explain-qalqalah"
          custom={tabDirection}
          variants={panelVariants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          <div className="card explain-card" id="card-explain-overview">
            <div className="explain-grid" id="explain-main-grid">
              {/* Column 1: Five Qalqalah Letters, Definition & Letter Inspector */}
              <motion.div variants={staggerItemVariants} className="explain-col-letters" id="explain-col-letters">
                <header className="explain-col-header" id="col-header-letters">
                  <h2 className="intro-subheading subheading-prominent theme-emerald">
                    <span className="subheading-accent-bar" aria-hidden="true" />
                    <span className="subheading-text">حروف القلقلة الخمسة (قُطْبُ جَدّ)</span>
                  </h2>
                </header>

                <div className="letters-five-showcase" id="letters-five-showcase">
                  {QALQALAH_TARGETS.map((letter, idx) => {
                    const item = QALQALAH_LETTERS[letter];
                    const isSelected = selectedLetter === letter;
                    const colorClass = `c${idx + 1}`;
                    return (
                      <div key={letter} className="card-glow-wrap">
                        <div
                          className={`letter-card ${colorClass} ${isSelected ? 'card-active card-selected-letter' : ''}`}
                          id={`letter-card-${letter}`}
                          onClick={(e) => handleLetterCardClick(letter, e)}
                          onMouseMove={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const x = e.clientX - rect.left;
                            const y = e.clientY - rect.top;
                            const centerX = rect.width / 2;
                            const centerY = rect.height / 2;
                            const rotateX = ((y - centerY) / centerY) * -5;
                            const rotateY = ((x - centerX) / centerX) * 5;
                            e.currentTarget.style.setProperty('--mouse-x', `${(x / rect.width) * 100}%`);
                            e.currentTarget.style.setProperty('--mouse-y', `${(y / rect.height) * 100}%`);
                            e.currentTarget.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px) scale(1.015)`;
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = '';
                            e.currentTarget.style.removeProperty('--mouse-x');
                            e.currentTarget.style.removeProperty('--mouse-y');
                          }}
                          role="button"
                          tabIndex={0}
                          aria-pressed={isSelected}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedLetter(letter);
                              playChime(true);
                            }
                          }}
                        >
                          <div className="card-shimmer-highlight" aria-hidden="true" />
                          <svg className="deco-pattern" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                            <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
                            <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
                            <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
                            <circle cx="100" cy="20" r="8" fill="currentColor" opacity="0.25" />
                            <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                            <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                            <path d="M100 -35 V75 M45 20 H155 M61 -19 L139 59 M61 59 L139 -19" stroke="currentColor" strokeWidth="0.8" opacity="0.3" />
                          </svg>
                          <div className="glyph">{letter}</div>
                          <div className="glyph-name">{item.name}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Definition Card */}
                <div className="letters-definition-card" id="letters-def-card">
                  <div className="def-rule-container flex-col gap-2" id="def-part-intro">
                    <p
                      className="text-sm sm:text-[15.5px] font-extrabold text-emerald-800 bg-emerald-50/80 border border-emerald-200/80 rounded-xl px-3.5 py-1.5 m-0 leading-relaxed"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      هي حروف «قُطْبُ جَدّ» عندما تكون ساكنةً أو موقوفًا عليها
                    </p>
                    <p className="def-rule-text">
                      اهتزاز المخرج عند النطق بالحرف ساكناً حتى يُسمع له نبرة صوتية واضحة
                    </p>
                  </div>

                  <div className="def-spec-strip" id="def-part-makhraj">
                    <div className="def-spec-item">
                      <div className="def-spec-badge">الحروف</div>
                      <div className="def-spec-value">قُطْبُ جَدّ</div>
                    </div>
                    <div className="def-spec-divider" aria-hidden="true" />
                    <div className="def-spec-item">
                      <div className="def-spec-badge">الشرط</div>
                      <div className="def-spec-value">السكون أو الوقف</div>
                    </div>
                    <div className="def-spec-divider" aria-hidden="true" />
                    <div className="def-spec-item">
                      <div className="def-spec-badge">المراتب</div>
                      <div className="def-spec-value">كبرى وصغرى</div>
                    </div>
                  </div>
                </div>

                {/* Selected Letter Makhraj & Pronunciation Tip Card (Zero duplication) */}
                <div className="qalqalah-letter-detail-card" id="qalqalah-letter-detail">
                  <div className="qalqalah-detail-header">
                    <div className="qalqalah-letter-pill">
                      <div className={`qalqalah-letter-avatar ${avatarColorClass}`}>{selectedLetter}</div>
                      <div>
                        <h4 className="qalqalah-letter-meta-title">
                          <span>حرف {selectedLetterInfo.name}</span>
                          <span
                            className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                              selectedLetterInfo.isMufakhkham
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {selectedLetterInfo.isMufakhkham ? 'مفخّم دائماً' : 'مرقّق دائماً'}
                          </span>
                        </h4>
                        <div className="qalqalah-letter-meta-desc">
                          المخرج: {selectedLetterInfo.makhraj}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="qalqalah-detail-tip-box">{selectedLetterInfo.tip}</div>
                </div>
              </motion.div>

              {/* Column 2: Interactive Qalqalah Degrees Studio with Real Quranic Audio */}
              <motion.div variants={staggerItemVariants} className="explain-col-makhraj" id="explain-col-makhraj">
                <header className="explain-col-header" id="col-header-makhraj">
                  <h2 className="intro-subheading subheading-prominent theme-amber">
                    <span className="subheading-accent-bar" aria-hidden="true" />
                    <span className="subheading-text">مراتب القلقلة (كبرى وصغرى)</span>
                  </h2>
                </header>

                <div className="qalqalah-studio-card" id="qalqalahStudioCard">
                  <div className="qalqalah-degree-switcher-row" role="tablist" aria-label="اختيار مرتبة القلقلة">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeDegreeDemo === 'كبرى'}
                      onClick={() => {
                        setActiveDegreeDemo('كبرى');
                        triggerDemoPulse();
                        playHusaryWordAudio(
                          selectedLetterInfo.examples.kubra.word,
                          `qalqalah-studio:كبرى:${selectedLetterInfo.examples.kubra.word}`
                        );
                      }}
                      className={`qalqalah-degree-switch-btn ${
                        activeDegreeDemo === 'كبرى' ? 'active btn-kubra' : 'inactive'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>كبرى (عند الوقف)</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeDegreeDemo === 'صغرى'}
                      onClick={() => {
                        setActiveDegreeDemo('صغرى');
                        triggerDemoPulse();
                        playHusaryWordAudio(
                          selectedLetterInfo.examples.sughra.word,
                          `qalqalah-studio:صغرى:${selectedLetterInfo.examples.sughra.word}`
                        );
                      }}
                      className={`qalqalah-degree-switch-btn ${
                        activeDegreeDemo === 'صغرى' ? 'active btn-sughra' : 'inactive'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>صغرى (في الوسط)</span>
                    </button>
                  </div>

                  {/* Acoustic Chamber with Live Quranic Audio */}
                  <div className="qalqalah-acoustic-chamber">
                    <div className="relative flex items-center justify-center my-1">
                      <div className={`qalqalah-pulse-ring ${isPulseVibrating ? 'vibrating' : ''}`} />

                      <button
                        type="button"
                        onClick={() => {
                          triggerDemoPulse();
                          playHusaryWordAudio(studioWord, studioAudioKey);
                        }}
                        className={`qalqalah-pulse-circle ${
                          activeDegreeDemo === 'كبرى' ? 'theme-kubra' : 'theme-sughra'
                        }`}
                        title="استمع لمثال الحرف من القرآن"
                        aria-label={`استمع لنطق القلقلة ${activeDegreeDemo} لحرف ${selectedLetterInfo.name}`}
                      >
                        <span className="qalqalah-pulse-circle-glyph">{selectedLetter}ْ</span>
                        <span className="text-[11px] font-extrabold mt-0.5">{activeDegreeDemo}</span>
                      </button>
                    </div>

                    <div className="text-center z-10 space-y-1">
                      <div className="text-xs font-bold text-sky-200">{studioMeaning}</div>
                      <div className="qalqalah-chamber-word" dir="rtl">
                        {studioWord}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        triggerDemoPulse();
                        playHusaryWordAudio(studioWord, studioAudioKey);
                      }}
                      aria-pressed={isStudioLoading || isStudioPlaying}
                      className={`qalqalah-chamber-audio-btn ${isStudioLoading ? 'is-loading' : ''} ${
                        isStudioPlaying ? 'is-playing' : ''
                      }`}
                    >
                      {isStudioLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isStudioLoading
                          ? 'جارٍ التحميل...'
                          : isStudioPlaying
                          ? 'جارٍ التلاوة...'
                          : 'استمع للنطق القرآني'}
                      </span>
                    </button>
                  </div>

                  {/* Concise Tajweed Precision Note */}
                  <div className="qalqalah-mistake-pill-box">
                    <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong className="font-bold text-amber-200 block mb-0.5">دقّة الأداء:</strong>
                      أخرِج صوت القلقلة من سكونٍ خالص دون إمالته نحو الفتح، ودون خَتْمه بهمزة زائدة عند الوقف (أَحَدْ ✓ لا أَحَدْء ✗).
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Bottom Capsule: Matn Quote + Direct Quranic Qalqalah Examples (Kubra vs Sughra) */}
          <motion.div variants={staggerItemVariants} className="lathawiya-bottom-vowels-bar" id="qalqalah-bottom-bar">
            <div className="vowels-bar-header" id="vowels-bar-header">
              <div className="subheading-prominent theme-sky !mb-0" id="vowels-bar-title-tag">
                <span className="subheading-accent-bar" aria-hidden="true" />
                <h3 className="subheading-text m-0">الشاهد التجويدي — استمع للقلقلة في القرآن</h3>
              </div>
            </div>

            <div className="matn-quote-banner" id="matn-quote-banner">
              <div className="nm-matn-bayt" dir="rtl">
                <span className="matn-quote-text">وَبَيِّنَنْ مُقَلْقَلاً إِنْ سَكَنَا</span>
                <span className="nm-matn-sep" aria-hidden="true">❖</span>
                <span className="matn-quote-text">وَإِنْ يَكُنْ فِي الْوَقْفِ كَانَ أَبْيَنَا</span>
              </div>
            </div>

            <div className="vowels-compact-grid duo lathawiya-pairs-grid" id="qalqalah-examples-grid">
              {/* Col 1: Qalqalah Kubra */}
              <div className="vowels-letter-col theme-amber lathawiya-pair-col" id="col-qalqalah-kubra">
                <div className="lathawiya-pair-col-head">
                  <div className="mistake-letter-tag" id="tag-kubra">كبرى</div>
                  <span className="nm-col-heading">قلقلة كبرى (عند الوقف)</span>
                </div>

                <div className="lathawiya-pairs-card nm-examples-box" id="two-cols-box-kubra">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full">
                    <QalqalahExampleWord
                      before="الْفَلَ"
                      target="قِ"
                      theme="amber"
                      title="نطق القلقلة الكبرى في: الْفَلَقِ"
                      audioState={husaryAudioState}
                    />
                    <QalqalahExampleWord
                      before="مُحِي"
                      target="طٌ"
                      theme="amber"
                      title="نطق القلقلة الكبرى في: مُحِيطٌ"
                      audioState={husaryAudioState}
                    />
                    <QalqalahExampleWord
                      before="أَحَ"
                      target="دٌ"
                      theme="amber"
                      title="نطق القلقلة الكبرى في: أَحَدٌ"
                      audioState={husaryAudioState}
                    />
                  </div>
                </div>
              </div>

              <div className="vowels-col-divider" aria-hidden="true" />

              {/* Col 2: Qalqalah Sughra */}
              <div className="vowels-letter-col theme-emerald lathawiya-pair-col" id="col-qalqalah-sughra">
                <div className="lathawiya-pair-col-head">
                  <div className="mistake-letter-tag" id="tag-sughra">صغرى</div>
                  <span className="nm-col-heading">قلقلة صغرى (في الوسط)</span>
                </div>

                <div className="lathawiya-pairs-card nm-examples-box" id="two-cols-box-sughra">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full">
                    <QalqalahExampleWord
                      before="يَ"
                      target="جْ"
                      after="عَلْ"
                      theme="emerald"
                      title="نطق القلقلة الصغرى في: يَجْعَلْ"
                      audioState={husaryAudioState}
                    />
                    <QalqalahExampleWord
                      before="حَ"
                      target="بْ"
                      after="لٌ"
                      theme="emerald"
                      title="نطق القلقلة الصغرى في: حَبْلٌ"
                      audioState={husaryAudioState}
                    />
                    <QalqalahExampleWord
                      before="يَ"
                      target="طْ"
                      after="مَعُ"
                      theme="emerald"
                      title="نطق القلقلة الصغرى في: يَطْمَعُ"
                      audioState={husaryAudioState}
                    />
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.section>
      )}

      {/* TAB 2: LEVEL 1 - ISOLATED LETTERS */}
      {activeTab === 'letters' && (
        <motion.section
          key="letters"
          className="panel active"
          id="panel-letters"
          custom={tabDirection}
          variants={panelVariants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          <div className="card" id="card-level1-game">
            <svg className="card-level1-deco" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
              <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
              <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
              <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
              <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
            </svg>
            <motion.h2 variants={staggerItemVariants} className="intro-heading">
              <span className="ih-row">
                <span className="ih-line"></span>
                <span className="ih-diamond"></span>
                <span className="ih-badge badge-search" aria-hidden="true">
                  <Search className="ih-badge-icon" />
                </span>
                <span className="ih-text">تعرّف على حروف القلقلة الساكنة</span>
                <span className="ih-diamond"></span>
                <span className="ih-line ih-line-r"></span>
              </span>
            </motion.h2>

            <motion.div variants={staggerItemVariants} className="instruction">
              اضغط على حروف القلقلة الساكنة فقط: قْ، طْ، بْ، جْ، دْ — دون الحروف المتحركة أو غيرها.
            </motion.div>

            <ChallengeTimerDock
              timerMode={level1TimerMode}
              timerStatus={level1TimerStatus}
              displaySeconds={level1TimeLeft}
              initialDuration={level1InitialDuration}
              correctCount={level1CorrectSet.size}
              totalTargets={level1TotalTargets}
              durationPopoverOpen={durationPopoverOpen}
              onTogglePopover={() => setDurationPopoverOpen((prev) => !prev)}
              clockWrapperRef={timerClockWrapperRef}
              onStartOrPause={handleStartOrPauseTimer}
              onReset={handleResetTimer}
              onSelectMode={handleSelectTimerMode}
              onSelectDuration={handleSelectPresetDuration}
              pillLayoutId="qalqalahDurationPill"
            />

            <motion.div variants={staggerItemVariants} className="letter-grid" id="letters-grid">
              {level1Cards.map((ch, idx) => {
                const isCorrect = level1CorrectSet.has(idx);
                const isRevealed = level1Revealed && isCardTarget(ch) && !isCorrect;
                const isWrong = level1WrongIndex === idx;

                return (
                  <div
                    key={idx}
                    className={`tile-slot ${isCorrect ? 'is-correct' : ''} ${isRevealed ? 'is-revealed' : ''} ${
                      isWrong ? 'is-wrong' : ''
                    }`}
                  >
                    <div
                      id={`letter-tile-${idx}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`بطاقة ${toArabicDigits(idx + 1)}: حرف ${ch}`}
                      className={`tile-btn ${isCorrect ? 'correct' : ''} ${isRevealed ? 'revealed' : ''} ${
                        isWrong ? 'wrong' : ''
                      }`}
                      onClick={() => handleLevel1Click(ch, idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleLevel1Click(ch, idx);
                        }
                      }}
                    >
                      <svg className="tile-deco-pattern" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                        <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
                        <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
                        <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
                        <circle cx="100" cy="20" r="8" fill="currentColor" opacity="0.25" />
                        <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                        <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                      </svg>
                      <span className="tile-bg-num" aria-hidden="true">{toArabicDigits(idx + 1)}</span>
                      <span className="tile-glyph">{ch}</span>
                    </div>
                  </div>
                );
              })}
            </motion.div>

            <motion.div variants={staggerItemVariants} className="controls-row" id="letters-controls">
              <button
                type="button"
                className="btn"
                id="letters-reveal"
                onClick={() => setLevel1Revealed(true)}
              >
                إظهار الحل
              </button>
              <button
                type="button"
                className="btn primary"
                id="letters-new"
                onClick={startLevel1Round}
              >
                بطاقات جديدة
              </button>
            </motion.div>
          </div>
        </motion.section>
      )}

      {/* TAB 3: LEVEL 2 - WORDS EXTRACTION */}
      {activeTab === 'words' && (
        <motion.section
          key="words"
          className="panel active"
          id="panel-words"
          custom={tabDirection}
          variants={panelVariants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          <div className="card" id="card-level2-words">
            <svg className="card-level1-deco" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
              <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
              <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
              <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
              <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
            </svg>
            <motion.h2 variants={staggerItemVariants} className="intro-heading">
              <span className="ih-row">
                <span className="ih-line"></span>
                <span className="ih-diamond"></span>
                <span className="ih-badge badge-words" aria-hidden="true">
                  <Layers className="ih-badge-icon" />
                </span>
                <span className="ih-text">استخرج حرف القلقلة من الكلمة القرآنية</span>
                <span className="ih-diamond"></span>
                <span className="ih-line ih-line-r"></span>
              </span>
            </motion.h2>

            {!wordsSummaryOpen && (
              <motion.div
                variants={staggerItemVariants}
                className="words-hud-bar"
                id="words-stage-bar"
              >
                <div className="words-counter-stepper" id="words-progress-row">
                  <span
                    className="words-counter-text"
                    aria-live="polite"
                    aria-label={`المثال ${toArabicDigits(wordIdx + 1)} من ${toArabicDigits(wordsSession.length)}`}
                  >
                    المثال {toArabicDigits(wordIdx + 1)} من {toArabicDigits(wordsSession.length)}
                  </span>
                </div>
              </motion.div>
            )}

            {wordsSummaryOpen ? (
              <motion.div
                variants={staggerItemVariants}
                className="words-summary-card"
                id="words-extract-summary"
              >
                <div className="words-summary-icon" aria-hidden="true">
                  <Check className="w-6 h-6" strokeWidth={2.8} />
                </div>
                <h3 className="words-summary-title">أحسنت! أتممت تدريب استخراج حروف القلقلة</h3>
                <div className="words-summary-metrics">
                  <div className="words-summary-metric">
                    <span className="words-summary-label">الأمثلة المكتملة</span>
                    <span className="words-summary-value">
                      {toArabicDigits(wordsCompletedSet.size)} / {toArabicDigits(wordsSession.length)}
                    </span>
                  </div>
                  <span className="words-summary-divider" aria-hidden="true" />
                  <div className="words-summary-metric">
                    <span className="words-summary-label">من المحاولة الأولى</span>
                    <span className="words-summary-value">
                      {toArabicDigits(wordsFirstTrySet.size)} / {toArabicDigits(wordsSession.length)}
                    </span>
                  </div>
                </div>
                <div className="controls-row words-summary-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setWordsSummaryOpen(false)}
                  >
                    مراجعة الأمثلة
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => startWordsSession()}
                  >
                    أمثلة جديدة
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onTabChange?.('apply')}
                  >
                    طبّق في القرآن
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => onTabChange?.('audio')}
                  >
                    المرحلة التالية: كبرى أم صغرى؟
                  </button>
                </div>
              </motion.div>
            ) : (
              <>
                <motion.div variants={staggerItemVariants} className="words-stage-nav-row" id="words-grid">
                  <button
                    type="button"
                    id="words-prev-btn"
                    className="example-side-nav-btn is-prev"
                    onClick={handleWordsPrev}
                    disabled={isWordsFirst}
                    aria-label="المثال السابق"
                    title={isWordsFirst ? 'أنت على المثال الأول' : 'المثال السابق'}
                  >
                    <ChevronRight className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                  </button>
                  <div
                    id="word-tile-1"
                    className={`tile-btn word-extract-card ${
                      wordsCompletedSet.has(wordIdx)
                        ? currentWordItem.has
                          ? 'is-solved'
                          : 'is-solved-none'
                        : wordWrongLetterIdx !== null || wordNoneWrong
                        ? 'is-wrong'
                        : ''
                    }`}
                  >
                    <svg className="tile-deco-pattern" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                      <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
                      <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
                      <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
                      <circle cx="100" cy="20" r="8" fill="currentColor" opacity="0.25" />
                      <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                      <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                    </svg>
                    {wordsCompletedSet.has(wordIdx) && currentWordItem.has && (
                      <span className="word-extract-done-badge" aria-label="تم تحديد حرف القلقلة الصحيح">
                        <Check className="w-4 h-4" strokeWidth={2.8} />
                      </span>
                    )}
                    {wordsCompletedSet.has(wordIdx) && !currentWordItem.has && (
                      <span className="word-extract-none-badge" aria-label="الكلمة خالية من القلقلة">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                        <span>خالية من القلقلة</span>
                      </span>
                    )}
                    {!wordsCompletedSet.has(wordIdx) && (wordWrongLetterIdx !== null || wordNoneWrong) && (
                      <span className="word-extract-wrong-badge" aria-label="إجابة خاطئة">
                        <X className="w-4 h-4" strokeWidth={2.8} />
                      </span>
                    )}
                    <span className="tile-glyph word-extract-glyph" dir="rtl">
                      {currentWordTokens.map((token, tIdx) => {
                        if (token.type === 'space') {
                          return <React.Fragment key={tIdx}> </React.Fragment>;
                        }
                        const isCorrect = wordFoundLetters.has(tIdx);
                        const isRevealed = wordRevealed && token.isTarget && !isCorrect;
                        const isWrong = wordWrongLetterIdx === tIdx;

                        return (
                          <span
                            key={`${wordIdx}-${tIdx}`}
                            id={`word-letter-${tIdx}`}
                            role="button"
                            tabIndex={0}
                            aria-label={`حرف ${token.base}`}
                            className={`word-extract-letter ${isCorrect ? 'correct' : ''} ${
                              isRevealed ? 'revealed' : ''
                            } ${isWrong ? 'wrong' : ''}`}
                            onClick={() => handleWordLetterTap(token.isTarget, tIdx)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleWordLetterTap(token.isTarget, tIdx);
                              }
                            }}
                          >
                            {token.base + token.extra}
                          </span>
                        );
                      })}
                    </span>
                    {(() => {
                      const wordAudioKey = `qalqalah-word:${wordIdx}:${currentWordItem.w}`;
                      const isWordLoading =
                        husaryAudioState.activeKey === wordAudioKey && husaryAudioState.status === 'loading';
                      const isWordPlaying =
                        husaryAudioState.activeKey === wordAudioKey && husaryAudioState.status === 'playing';
                      return (
                        <button
                          type="button"
                          id="word-audio-play-btn"
                          className={`word-extract-audio-btn ${isWordLoading ? 'is-loading' : ''} ${
                            isWordPlaying ? 'is-playing' : ''
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            playHusaryWordAudio(currentWordItem.w, wordAudioKey);
                          }}
                          aria-pressed={isWordLoading || isWordPlaying}
                          title={`استمع إلى نطق الكلمة منفردة (${currentWordItem.surah})`}
                        >
                          {isWordLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {isWordLoading
                              ? 'جارٍ التحميل...'
                              : isWordPlaying
                              ? 'جارٍ النطق...'
                              : 'استمع لنطق الكلمة'}
                          </span>
                        </button>
                      );
                    })()}
                  </div>

                  <button
                    type="button"
                    id="words-next"
                    className={`example-side-nav-btn is-next ${isWordsLast ? 'is-restart-end' : ''}`}
                    onClick={handleWordsNext}
                    disabled={isWordsLast && isWordsRestartLocked}
                    aria-label={isWordsLast ? 'بدء جولة جديدة من الأول' : 'المثال التالي (مسافة)'}
                    title={
                      isWordsLast
                        ? isWordsRestartLocked
                          ? 'انتظر لحظة لتجنب الإعادة بالخطأ'
                          : 'بدء جولة جديدة من الأول'
                        : 'المثال التالي (Space)'
                    }
                  >
                    {isWordsLast ? (
                      <RotateCcw className="w-[18px] h-[18px]" strokeWidth={2.4} aria-hidden="true" />
                    ) : (
                      <ChevronLeft className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                    )}
                  </button>
                </motion.div>

                <motion.div
                  variants={staggerItemVariants}
                  className="controls-row words-unified-controls"
                  id="words-controls"
                >
                  <button
                    type="button"
                    id="words-none-btn"
                    className={`btn word-none-choice-btn ${wordNoneCorrect ? 'correct' : ''} ${
                      wordRevealed && !currentWordItem.has && !wordNoneCorrect ? 'revealed' : ''
                    } ${wordNoneWrong ? 'wrong' : ''}`}
                    onClick={handleWordNoneClick}
                    aria-label="لا يوجد حرف قلقلة"
                  >
                    <span>لا يوجد</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    id="words-reveal"
                    aria-label="إظهار الحل"
                    title="إظهار الحل"
                    onClick={() => {
                      if (!wordsCompletedSet.has(wordIdx)) {
                        const activeWordIdx = wordIdx;
                        setWordsHadMistakeSet((prev) => {
                          const next = new Set(prev);
                          next.add(activeWordIdx);
                          return next;
                        });
                      }
                      setWordRevealed(true);
                    }}
                  >
                    إظهار الحل
                  </button>
                </motion.div>
              </>
            )}
          </div>
        </motion.section>
      )}

      {/* TAB 4: QALQALAH DEGREES (KUBRA / SUGHRA) */}
      {activeTab === 'audio' && (
        <motion.section
          key="audio"
          className="panel active"
          id="panel-audio"
          custom={tabDirection}
          variants={panelVariants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          <div className="card" id="card-level2-audio">
            <svg className="card-level1-deco" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
              <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
              <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
              <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
              <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
            </svg>
            <motion.h2 variants={staggerItemVariants} className="intro-heading">
              <span className="ih-row">
                <span className="ih-line"></span>
                <span className="ih-diamond"></span>
                <span className="ih-badge badge-words" aria-hidden="true">
                  <Sparkles className="ih-badge-icon" />
                </span>
                <span className="ih-text">حدّد مرتبة القلقلة: كبرى أم صغرى؟</span>
                <span className="ih-diamond"></span>
                <span className="ih-line ih-line-r"></span>
              </span>
            </motion.h2>

            {!degreeQuizSummaryOpen && (
              <motion.div
                variants={staggerItemVariants}
                className="words-hud-bar"
                id="audio-stage-bar"
              >
                <div className="words-counter-stepper" id="degree-quiz-progress-row">
                  <span
                    className="words-counter-text"
                    aria-live="polite"
                    aria-label={`السؤال ${toArabicDigits(degreeQuizIdx + 1)} من ${toArabicDigits(degreeQuizSession.length)}`}
                  >
                    السؤال {toArabicDigits(degreeQuizIdx + 1)} من {toArabicDigits(degreeQuizSession.length)}
                  </span>
                </div>
              </motion.div>
            )}

            {degreeQuizSummaryOpen ? (
              <motion.div
                variants={staggerItemVariants}
                className="words-summary-card"
                id="degree-quiz-summary"
              >
                <div className="words-summary-icon" aria-hidden="true">
                  <Check className="w-6 h-6" strokeWidth={2.8} />
                </div>
                <h3 className="words-summary-title">أتممت اختبار مراتب القلقلة</h3>
                <div className="words-summary-metrics">
                  <div className="words-summary-metric">
                    <span className="words-summary-label">النتيجة</span>
                    <span className="words-summary-value">
                      {toArabicDigits(degreeQuizCorrectCount)} / {toArabicDigits(degreeQuizSession.length)}
                    </span>
                  </div>
                  {(['كبرى', 'صغرى'] as const).map((deg) => {
                    const group = degreeQuizSession
                      .map((q, i) => ({ q, i }))
                      .filter(({ q }) => q.degree === deg);
                    if (group.length === 0) return null;
                    const groupCorrect = group.filter(
                      ({ q, i }) => degreeQuizAnswers[i] === q.degree
                    ).length;
                    return (
                      <React.Fragment key={deg}>
                        <span className="words-summary-divider" aria-hidden="true" />
                        <div className="words-summary-metric">
                          <span className="words-summary-label">قلقلة {deg}</span>
                          <span className="words-summary-value">
                            {toArabicDigits(groupCorrect)} / {toArabicDigits(group.length)}
                          </span>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="controls-row words-summary-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setDegreeQuizSummaryOpen(false)}
                  >
                    مراجعة الإجابات
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => startDegreeQuizSession()}
                  >
                    جولة جديدة
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onTabChange?.('words')}
                  >
                    العودة لاستخراج الحرف
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => onTabChange?.('apply')}
                  >
                    المرحلة التالية: طبّق في القرآن
                  </button>
                </div>
              </motion.div>
            ) : (
              <>
                <motion.div variants={staggerItemVariants} className="words-stage-nav-row is-wide" id="degree-stage-nav-row">
                  <button
                    type="button"
                    id="degree-quiz-prev-btn"
                    className="example-side-nav-btn is-prev"
                    onClick={handleDegreeQuizPrev}
                    disabled={isDegreeQuizFirst}
                    aria-label="السؤال السابق"
                    title={isDegreeQuizFirst ? 'أنت على السؤال الأول' : 'السؤال السابق'}
                  >
                    <ChevronRight className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                  </button>

                  <div className="qalqalah-degree-stage words-stage-center" id="degree-quiz-stage">
                  <div className="qalqalah-degree-word-card">
                    <span className="qalqalah-degree-surah-tag">{currentDegreeQuizItem.surah}</span>
                    <div className="qalqalah-degree-main-word" dir="rtl">
                      {currentDegreeQuizItem.word}
                    </div>
                    <div className="qalqalah-degree-ayah-text" dir="rtl">
                      {currentDegreeQuizItem.ayah}
                    </div>
                    {(() => {
                      const quizAudioKey = `qalqalah-degree:${degreeQuizIdx}:${currentDegreeQuizItem.word}`;
                      const isQuizLoading =
                        husaryAudioState.activeKey === quizAudioKey && husaryAudioState.status === 'loading';
                      const isQuizPlaying =
                        husaryAudioState.activeKey === quizAudioKey && husaryAudioState.status === 'playing';
                      return (
                        <button
                          type="button"
                          id="degree-quiz-audio-btn"
                          className={`word-extract-audio-btn mt-1 ${isQuizLoading ? 'is-loading' : ''} ${
                            isQuizPlaying ? 'is-playing' : ''
                          }`}
                          onClick={() => playHusaryWordAudio(currentDegreeQuizItem.word, quizAudioKey)}
                          aria-pressed={isQuizLoading || isQuizPlaying}
                          title={`استمع إلى نطق الكلمة (${currentDegreeQuizItem.surah})`}
                        >
                          {isQuizLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {isQuizLoading
                              ? 'جارٍ التحميل...'
                              : isQuizPlaying
                              ? 'جارٍ النطق...'
                              : 'استمع للكلمة'}
                          </span>
                        </button>
                      );
                    })()}
                  </div>

                  <div className="qalqalah-degree-options" role="group" aria-label="اختر مرتبة القلقلة">
                    {([
                      {
                        value: 'كبرى' as const,
                        title: 'قلقلة كبرى',
                        sub: 'في نهاية الكلمة عند الوقف',
                      },
                      {
                        value: 'صغرى' as const,
                        title: 'قلقلة صغرى',
                        sub: 'في وسط الكلمة أو أثناء الوصل',
                      },
                    ]).map((opt) => {
                      const isSelected = selectedDegreeAnswer === opt.value;
                      const isRightChoice = opt.value === currentDegreeQuizItem.degree;
                      const isOptionCorrect = isDegreeQuizAnswered && isRightChoice;
                      const isOptionWrong = isDegreeQuizAnswered && isSelected && !isRightChoice;

                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isDegreeQuizAnswered}
                          aria-pressed={isSelected}
                          className={`qalqalah-degree-option-btn ${isOptionCorrect ? 'is-correct' : ''} ${
                            isOptionWrong ? 'is-wrong' : ''
                          }`}
                          onClick={() => handleDegreeQuizSelect(opt.value)}
                        >
                          <span className="qalqalah-degree-option-title">{opt.title}</span>
                          <span className="qalqalah-degree-option-sub">{opt.sub}</span>
                        </button>
                      );
                    })}
                  </div>

                  {isDegreeQuizAnswered && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`word-extract-feedback w-full ${
                        selectedDegreeAnswer === currentDegreeQuizItem.degree
                          ? 'is-correct-letter'
                          : 'is-wrong'
                      }`}
                    >
                      {selectedDegreeAnswer === currentDegreeQuizItem.degree ? (
                        <Check className="w-4 h-4 shrink-0" strokeWidth={2.6} />
                      ) : (
                        <X className="w-4 h-4 shrink-0" strokeWidth={2.6} />
                      )}
                      <span>{currentDegreeQuizItem.explanation}</span>
                    </div>
                  )}
                  </div>

                  <button
                    type="button"
                    id="degree-quiz-next"
                    className={`example-side-nav-btn is-next ${isDegreeQuizLast ? 'is-restart-end' : ''}`}
                    onClick={handleDegreeQuizNext}
                    disabled={isDegreeQuizLast && isDegreeRestartLocked}
                    aria-label={isDegreeQuizLast ? 'بدء جولة جديدة من الأول' : 'السؤال التالي'}
                    title={
                      isDegreeQuizLast
                        ? isDegreeRestartLocked
                          ? 'انتظر لحظة لتجنب الإعادة بالخطأ'
                          : 'بدء جولة جديدة من الأول'
                        : 'السؤال التالي'
                    }
                  >
                    {isDegreeQuizLast ? (
                      <RotateCcw className="w-[18px] h-[18px]" strokeWidth={2.4} aria-hidden="true" />
                    ) : (
                      <ChevronLeft className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                    )}
                  </button>
                </motion.div>

                {degreeQuizAnsweredCount === degreeQuizSession.length && (
                  <motion.div
                    variants={staggerItemVariants}
                    className="controls-row words-unified-controls"
                    id="degree-quiz-controls"
                  >
                    <button
                      type="button"
                      className="btn primary"
                      id="degree-quiz-summary-btn"
                      onClick={() => setDegreeQuizSummaryOpen(true)}
                    >
                      عرض النتيجة
                    </button>
                  </motion.div>
                )}
              </>
            )}
          </div>
        </motion.section>
      )}

      {/* TAB 4: LEVEL 3 - APPLY IN QURAN */}
      {activeTab === 'apply' && (
        <motion.section
          key="apply"
          className="panel active"
          id="panel-apply"
          custom={tabDirection}
          variants={panelVariants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          <div className="card" id="card-level3-apply">
            <svg className="card-level1-deco" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
              <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
              <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
              <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
              <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
            </svg>
            <motion.h2 variants={staggerItemVariants} className="intro-heading">
              <span className="ih-row">
                <span className="ih-line"></span>
                <span className="ih-diamond"></span>
                <span className="ih-badge badge-quran" aria-hidden="true">
                  <BookOpen className="ih-badge-icon" />
                </span>
                <span className="ih-text">طبّق داخل القرآن الكريم</span>
                <span className="ih-diamond"></span>
                <span className="ih-line ih-line-r"></span>
              </span>
            </motion.h2>

            <motion.div
              variants={staggerItemVariants}
              className="sub-tabs apply-segmented-group"
              id="apply-sub-tabs"
              role="tablist"
              aria-label="اختر طريقة التطبيق"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSubTab === 'surah'}
                id="sub-tab-btn-surah"
                className={`sub-tab-btn ${activeSubTab === 'surah' ? 'active' : ''}`}
                onClick={() => setActiveSubTab('surah')}
              >
                {activeSubTab === 'surah' && (
                  <motion.span
                    layoutId="qalqalahApplySubTabPill"
                    className="apply-subtab-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 41, mass: 0.8 }}
                    aria-hidden="true"
                  />
                )}
                <span className="apply-subtab-label">المصحف الشريف</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeSubTab === 'free'}
                id="sub-tab-btn-free"
                className={`sub-tab-btn ${activeSubTab === 'free' ? 'active' : ''}`}
                onClick={() => setActiveSubTab('free')}
              >
                {activeSubTab === 'free' && (
                  <motion.span
                    layoutId="qalqalahApplySubTabPill"
                    className="apply-subtab-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 41, mass: 0.8 }}
                    aria-hidden="true"
                  />
                )}
                <span className="apply-subtab-label">آية من اختيارك</span>
              </button>
            </motion.div>

            {activeSubTab === 'surah' && (
              <MushafProgram
                variant="embedded"
                isActive={isActive && activeTab === 'apply' && activeSubTab === 'surah'}
                initialPage={604}
                initialTajweed={true}
                practiceConfig={{
                  targetLetters: ['ق', 'ط', 'ب', 'ج', 'د'],
                  targetMode: 'qalqalah',
                  targetLabel: 'حروف القلقلة (الساكنة أو الموقوف عليها)',
                  hitMessage: 'أحسنت! هذا حرف قلقلة صحيح ✓',
                  missMessage: 'حاول مرة أخرى، هذا الحرف ليس مقلقلًا هنا',
                  completeSingleMessage: 'ممتاز! وجدت كل حروف القلقلة في هذه الصفحة ✓',
                }}
                onPlayChime={playChime}
                onTriggerConfetti={triggerConfetti}
              />
            )}

            <div className={`sub-panel ${activeSubTab === 'free' ? 'active' : ''}`} id="sub-free">
              <motion.div variants={staggerItemVariants} className="apply-free-input-wrap">
                <label className="field-label" htmlFor="free-input">
                  الصق أو اكتب أي آية من القرآن الكريم:
                </label>
                <textarea
                  id="free-input"
                  rows={3}
                  value={freeText}
                  onChange={(e) => setFreeText(e.target.value)}
                  placeholder="مثال: قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ"
                ></textarea>
              </motion.div>

              <motion.div variants={staggerItemVariants} className="controls-row" id="free-apply-row">
                <button
                  type="button"
                  className="btn primary"
                  id="free-apply"
                  onClick={() => {
                    const trimmed = freeText.trim();
                    if (!trimmed) {
                      setFreeStatus({ msg: 'اكتب أو الصق آية أولًا', kind: 'bad' });
                      setAppliedFreeText('');
                      setFreeCorrectSet(new Set());
                      return;
                    }
                    setAppliedFreeText(trimmed);
                    setFreeCorrectSet(new Set());
                    setFreeRevealed(false);
                    setFreeStatus({ msg: '', kind: null });
                  }}
                >
                  تطبيق
                </button>
              </motion.div>

              {!appliedFreeText && freeStatus.msg && (
                <motion.div
                  variants={staggerItemVariants}
                  role="status"
                  aria-live="polite"
                  className={`status-line word-extract-feedback ${
                    freeStatus.kind === 'bad' ? 'is-wrong' : 'is-correct-letter'
                  }`}
                  id="free-status"
                >
                  {freeStatus.kind === 'bad' ? (
                    <X className="w-4 h-4 shrink-0" strokeWidth={2.6} />
                  ) : (
                    <Check className="w-4 h-4 shrink-0" strokeWidth={2.6} />
                  )}
                  <span>{freeStatus.msg}</span>
                </motion.div>
              )}

              {appliedFreeText && (
                <>
                  <motion.div variants={staggerItemVariants} className="apply-toolbar-row" id="free-toolbar-row">
                    <div className="instruction">
                      اضغط على <span className="apply-instruction-accent">حروف القلقلة (الساكنة أو الموقوف عليها)</span> في النص
                    </div>

                    <div
                      className={`counter-pill ${
                        freeTotalTargets > 0 && freeCorrectSet.size === freeTotalTargets ? 'is-complete' : ''
                      }`}
                      id="free-counter"
                      aria-live="polite"
                    >
                      وجدت {toArabicDigits(freeCorrectSet.size)} من {toArabicDigits(freeTotalTargets)}
                    </div>
                  </motion.div>

                  <motion.div
                    variants={staggerItemVariants}
                    className={`quran-frame ${
                      freeTotalTargets > 0 && freeCorrectSet.size === freeTotalTargets ? 'is-solved' : ''
                    }`}
                    id="free-frame"
                  >
                    <svg className="tile-deco-pattern" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                      <circle cx="100" cy="20" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
                      <circle cx="100" cy="20" r="38" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
                      <circle cx="100" cy="20" r="22" stroke="currentColor" strokeWidth="1" opacity="0.5" />
                      <circle cx="100" cy="20" r="8" fill="currentColor" opacity="0.25" />
                      <rect x="76" y="-4" width="48" height="48" rx="6" transform="rotate(45 100 20)" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                      <rect x="76" y="-4" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="1" opacity="0.4" />
                    </svg>
                    <div className="quran-frame-content">
                      <div className="ayah">
                        {freeTokens.map((token, idx) => {
                          if (token.type === 'space') {
                            return <React.Fragment key={idx}> </React.Fragment>;
                          }
                          if (token.type === 'symbol') {
                            return (
                              <span key={idx} className="mushaf-symbol" aria-hidden="true">
                                {token.base + token.extra}
                              </span>
                            );
                          }
                          const isCorrect = freeCorrectSet.has(idx);
                          const isRevealed = freeRevealed && token.isTarget && !isCorrect;
                          const isWrong = freeWrongIdx === idx;

                          return (
                            <span
                              key={idx}
                              id={`free-letter-${idx}`}
                              className={`letter-unit ${isCorrect ? 'correct' : ''} ${
                                isRevealed ? 'revealed' : ''
                              } ${isWrong ? 'wrong' : ''}`}
                              onClick={() => handleFreeLetterClick(token, idx)}
                            >
                              {token.base + token.extra}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>

                  {freeStatus.msg && (
                    <motion.div
                      variants={staggerItemVariants}
                      role="status"
                      aria-live="polite"
                      className={`status-line word-extract-feedback ${
                        freeStatus.kind === 'bad' ? 'is-wrong' : 'is-correct-letter'
                      }`}
                      id="free-status"
                    >
                      {freeStatus.kind === 'bad' ? (
                        <X className="w-4 h-4 shrink-0" strokeWidth={2.6} />
                      ) : (
                        <Check className="w-4 h-4 shrink-0" strokeWidth={2.6} />
                      )}
                      <span>{freeStatus.msg}</span>
                    </motion.div>
                  )}

                  <motion.div variants={staggerItemVariants} className="controls-row" id="free-controls">
                    <button
                      type="button"
                      className="btn"
                      id="free-reveal"
                      onClick={() => setFreeRevealed(true)}
                    >
                      إظهار الحل
                    </button>
                  </motion.div>
                </>
              )}
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};
