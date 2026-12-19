import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Layers,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Volume2,
  X,
} from 'lucide-react';

import { ChallengeTimerDock, type ChallengeTimerMode } from './tajweed/ChallengeTimerDock';
import { InteractiveGhunnahMakhraj } from './InteractiveGhunnahMakhraj';
import { NosePinchExperiment } from './NosePinchExperiment';
import { MushafProgram, prefetchMushafDataset } from './MushafProgram';
import { type MushafLetterUnit } from './MushafLineRow';
import { toArabicDigits, tokenizeMushafText } from '../utils/mushafData';
import { playTabSwitch } from '../utils/feedbackEffects';
import {
  playHusaryWordAudio,
  stopHusaryWordAudio,
  subscribeHusaryAudioState,
  type HusaryAudioPlaybackState,
} from '../utils/husaryWordAudio';
import {
  shuffleItems,
  type WordBankItem,
} from '../utils/lathawiyaChallenge';
import {
  NOON_MEEM_WORD_BANK,
  buildNoonMeemLevel1Cards,
  buildNoonMeemUnifiedAudioRound,
  buildNoonMeemUnifiedRound,
  getNoonMeemTargetTokenIndices,
  isNoonMeemTargetTile,
  tokenizeNoonMeem,
  type NoonMeemAudioQuizItem,
} from '../utils/noonMeemChallenge';
import {
  panelVariants,
  staggerItemVariants,
  type TajweedTabId,
} from './tajweed/tajweedConfig';

interface NoonMeemSectionProps {
  isActive?: boolean;
  activeTab: TajweedTabId;
  tabDirection: 1 | -1;
  onTabChange?: (tab: TajweedTabId) => void;
  onApplySubTabChange?: (sub: 'surah' | 'free') => void;
  playChime: (success?: boolean) => void;
  triggerConfetti: () => void;
}

const isCardTarget = isNoonMeemTargetTile;

export const NoonMeemSection: React.FC<NoonMeemSectionProps> = ({
  isActive = true,
  activeTab,
  tabDirection,
  onTabChange,
  onApplySubTabChange,
  playChime,
  triggerConfetti,
}) => {
  // Tab 1 audio state
  const [husaryAudioState, setHusaryAudioState] = useState<HusaryAudioPlaybackState>({
    activeKey: null,
    status: 'idle',
  });

  useEffect(() => {
    const unsubHusary = subscribeHusaryAudioState(setHusaryAudioState);
    return () => {
      unsubHusary();
      stopHusaryWordAudio();
    };
  }, []);

  useEffect(() => {
    stopHusaryWordAudio();
  }, [activeTab]);

  // Tab 2: Level 1 Countdown State
  const [level1Cards, setLevel1Cards] = useState<string[]>(() => buildNoonMeemLevel1Cards());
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
    buildNoonMeemUnifiedRound(NOON_MEEM_WORD_BANK)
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

  // Tab 3 - Mode 2: Balanced 8-Question Auditory Discrimination Round
  const [audioQuizSession, setAudioQuizSession] = useState<NoonMeemAudioQuizItem[]>(() =>
    buildNoonMeemUnifiedAudioRound()
  );
  const [audioQuizIdx, setAudioQuizIdx] = useState(0);
  const [audioQuizAnswers, setAudioQuizAnswers] = useState<Record<number, string>>({});
  const [audioQuizSummaryOpen, setAudioQuizSummaryOpen] = useState(false);
  const [isAudioRestartLocked, setIsAudioRestartLocked] = useState(false);

  // Tab 4: Application Sub-tabs ('surah' | 'free')
  const [activeSubTab, setActiveSubTab] = useState<'surah' | 'free'>(() => {
    if (typeof window === 'undefined') return 'surah';
    try {
      const raw = window.localStorage.getItem('talakah_tajweed_noon_meem_v2');
      if (raw === 'free') return 'free';
    } catch {
      // Ignore storage issues
    }
    return 'surah';
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('talakah_tajweed_noon_meem_v2', activeSubTab);
    } catch {
      // Ignore storage issues
    }
  }, [activeSubTab]);

  useEffect(() => {
    onApplySubTabChange?.(activeSubTab);
  }, [activeSubTab, onApplySubTabChange]);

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

  const startLevel1Round = () => {
    setLevel1Cards(buildNoonMeemLevel1Cards());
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
      setLevel1Cards(buildNoonMeemLevel1Cards());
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
      setLevel1Cards(buildNoonMeemLevel1Cards());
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
        const targetIndices = getNoonMeemTargetTokenIndices(tokenizeNoonMeem(targetItem.w));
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
    const nextRound = buildNoonMeemUnifiedRound(NOON_MEEM_WORD_BANK);
    const emptyCompleted = new Set<number>();
    setWordsSession(nextRound);
    setWordIdx(0);
    setWordsCompletedSet(emptyCompleted);
    setWordsHadMistakeSet(new Set());
    setWordsFirstTrySet(new Set());
    setWordsSummaryOpen(false);
    applyWordStateForIndex(0, nextRound, emptyCompleted);
  };

  const startAudioQuizSession = () => {
    stopHusaryWordAudio();
    setAudioQuizSession(buildNoonMeemUnifiedAudioRound());
    setAudioQuizIdx(0);
    setAudioQuizAnswers({});
    setAudioQuizSummaryOpen(false);
  };

  const currentWordItem = wordsSession[wordIdx] || NOON_MEEM_WORD_BANK[0];
  const currentWordTokens = tokenizeNoonMeem(currentWordItem.w);
  const currentWordTargetIndices = getNoonMeemTargetTokenIndices(currentWordTokens);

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

  const currentAudioQuizItem = audioQuizSession[audioQuizIdx] || audioQuizSession[0];
  const selectedAudioAnswer = audioQuizAnswers[audioQuizIdx] ?? null;
  const isAudioQuizAnswered = selectedAudioAnswer !== null;
  const audioQuizCorrectCount = audioQuizSession.reduce(
    (count, item, idx) => count + (audioQuizAnswers[idx] === item.spokenWord ? 1 : 0),
    0
  );
  const audioQuizAnsweredCount = Object.keys(audioQuizAnswers).length;
  const isAudioQuizFirst = audioQuizIdx === 0;
  const isAudioQuizLast = audioQuizSession.length > 0 && audioQuizIdx === audioQuizSession.length - 1;

  useEffect(() => {
    if (!isAudioQuizLast) {
      setIsAudioRestartLocked(false);
      return;
    }
    setIsAudioRestartLocked(true);
    const timerId = window.setTimeout(() => {
      setIsAudioRestartLocked(false);
    }, 1500);
    return () => window.clearTimeout(timerId);
  }, [isAudioQuizLast, audioQuizSession]);

  const handleAudioQuizSelect = (chosenWord: string) => {
    if (isAudioQuizAnswered || !currentAudioQuizItem) return;
    const isCorrect = chosenWord === currentAudioQuizItem.spokenWord;
    playChime(isCorrect);
    const activeQIdx = audioQuizIdx;
    const totalInRound = audioQuizSession.length;
    const nextAnswers = { ...audioQuizAnswers, [activeQIdx]: chosenWord };

    setAudioQuizAnswers(nextAnswers);

    if (Object.keys(nextAnswers).length === totalInRound) {
      triggerConfetti();
    }
  };

  const handleAudioQuizPrev = () => {
    if (isAudioQuizFirst) return;
    stopHusaryWordAudio();
    setAudioQuizIdx(audioQuizIdx - 1);
  };

  const handleAudioQuizNext = () => {
    if (isAudioQuizLast && isAudioRestartLocked) return;
    stopHusaryWordAudio();
    if (!isAudioQuizLast) {
      const nextIdx = audioQuizIdx + 1;
      if (nextIdx === audioQuizSession.length - 1) {
        setIsAudioRestartLocked(true);
      }
      setAudioQuizIdx(nextIdx);
    } else {
      setIsAudioRestartLocked(false);
      startAudioQuizSession();
    }
  };

  const freeTokens = tokenizeMushafText(appliedFreeText, ['ن', 'م'], 'noon_meem_shaddah');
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
      setFreeStatus({ msg: 'أحسنت! هذا حرف غنة مشدد ✓', kind: 'ok' });
      if (next.size === freeTotalTargets && freeTotalTargets > 0) {
        setFreeStatus({ msg: 'أحسنت! وجدت كل النون والميم المشددتين ✓', kind: 'ok' });
        triggerConfetti();
      }
    } else {
      playChime(false);
      setFreeWrongIdx(idx);
      setFreeStatus({ msg: 'حاول مرة أخرى، هذا ليس نونًا أو ميمًا مشددة', kind: 'bad' });
      window.setTimeout(() => setFreeWrongIdx(null), 450);
    }
  };

  const handleLetterCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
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

    playChime(true);
  };

  return (
    <AnimatePresence initial={false} mode="wait" custom={tabDirection}>
      {/* TAB 1: EXPLANATION */}
      {activeTab === 'explain' && (
        <motion.section
          key="explain-noon-meem"
          className="panel active"
          id="panel-explain-noon-meem"
          custom={tabDirection}
          variants={panelVariants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          {/* 1. Top Card: Explanation (Right) & Nose-Pinch Experiment (Left) side by side */}
          <div className="card explain-card" id="card-explain-overview">
            <div className="explain-grid" id="explain-main-grid">
              {/* Column 1: Letter Cards, Definition & Matn */}
              <motion.div variants={staggerItemVariants} className="explain-col-letters" id="explain-col-letters">
                <header className="explain-col-header" id="col-header-letters">
                  <h2 className="intro-subheading subheading-prominent theme-emerald">
                    <span className="subheading-accent-bar" aria-hidden="true" />
                    <span className="subheading-text">حكم النون والميم المشددتين</span>
                  </h2>
                </header>

                <div className="letters-trio duo-grid" id="letters-duo-showcase">
                  {/* Card 1: Noon Mushaddadah (Emerald Theme) */}
                  <div className="card-glow-wrap">
                    <div
                      className="letter-card c1"
                      id="letter-card-noon"
                      onClick={handleLetterCardClick}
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
                        e.currentTarget.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px) scale(1.012)`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = '';
                        e.currentTarget.style.removeProperty('--mouse-x');
                        e.currentTarget.style.removeProperty('--mouse-y');
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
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
                      <div className="glyph glyph-noon">نّ</div>
                      <div className="glyph-name">النون المشددة</div>
                    </div>
                  </div>

                  {/* Card 2: Meem Mushaddadah (Amber Theme) */}
                  <div className="card-glow-wrap">
                    <div
                      className="letter-card c2"
                      id="letter-card-meem"
                      onClick={handleLetterCardClick}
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
                        e.currentTarget.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px) scale(1.012)`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = '';
                        e.currentTarget.style.removeProperty('--mouse-x');
                        e.currentTarget.style.removeProperty('--mouse-y');
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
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
                      <div className="glyph glyph-meem">مّ</div>
                      <div className="glyph-name">الميم المشددة</div>
                    </div>
                  </div>
                </div>

                <div className="letters-definition-card" id="letters-def-card">
                  <div className="nm-def-rows" id="def-part-intro">
                    <div className="nm-def-row">
                      <span className="nm-def-label">التعريف</span>
                      <p className="nm-def-value">
                        أي نون (<span className="nm-def-glyph">نّ</span>) أو ميم (<span className="nm-def-glyph">مّ</span>) عليها <strong>شدّة</strong>
                      </p>
                    </div>

                    <div className="nm-def-row-divider" aria-hidden="true" />

                    <div className="nm-def-row">
                      <span className="nm-def-label is-rule">الحكم</span>
                      <p className="nm-def-value is-rule">
                        نُطيل صوت <strong>الغُنّة</strong> بمقدار <strong>حركتين</strong>
                      </p>
                    </div>
                  </div>

                  <div className="nm-inline-matn-box" id="matn-quote-banner">
                    <span className="nm-inline-matn-label">من تحفة الأطفال</span>
                    <div className="nm-inline-matn-bayt" dir="rtl">
                      <span className="nm-inline-matn-text">وَغُنَّ مِيمًا ثُمَّ نُونًا شُدِّدَا</span>
                      <span className="nm-inline-matn-sep" aria-hidden="true">❖</span>
                      <span className="nm-inline-matn-text">وَسَمِّ كُلاًّ حَرْفَ غُنَّةٍ بَدَا</span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Column 2: Interactive Nose-Pinch Experiment */}
              <motion.div variants={staggerItemVariants} className="explain-col-makhraj" id="explain-col-nose">
                <header className="explain-col-header" id="col-header-nose">
                  <h2 className="intro-subheading subheading-prominent theme-emerald" id="nose-exp-title">
                    <span className="subheading-accent-bar" aria-hidden="true" />
                    <span className="subheading-text">تجربة إغلاق الأنف</span>
                  </h2>
                </header>

                <NosePinchExperiment
                  embedded
                  playChime={playChime}
                  triggerConfetti={triggerConfetti}
                />
              </motion.div>
            </div>
          </div>

          {/* 2. Ghunnah Timing Trainer (Listen & Imitate with the Sheikh) */}
          <motion.div
            variants={staggerItemVariants}
            className="card explain-card nm-trainer-section-card"
            id="card-ghunnah-trainer-section"
          >
            <div className="explain-col-makhraj nm-trainer-centered-wrap" id="explain-col-makhraj">
              <header className="explain-col-header nm-explain-centered-header" id="col-header-makhraj">
                <h2 className="intro-subheading subheading-prominent theme-amber">
                  <span className="subheading-accent-bar" aria-hidden="true" />
                  <span className="subheading-text">التدرب على زمن الغُنَّة الصحيح</span>
                </h2>
              </header>

              <div className="nm-trainer-stage-width">
                <InteractiveGhunnahMakhraj playChime={playChime} />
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
                <span className="ih-text">ابحث عن النون والميم المشددتين</span>
                <span className="ih-diamond"></span>
                <span className="ih-line ih-line-r"></span>
              </span>
            </motion.h2>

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
              pillLayoutId="noonMeemDurationPill"
            />

            <motion.div variants={staggerItemVariants} className="letter-grid" id="letters-grid">
              {level1Cards.map((ch, idx) => {
                const isCorrect = level1CorrectSet.has(idx);
                const isRevealed = level1Revealed && isCardTarget(ch) && !isCorrect;
                const isWrong = level1WrongIndex === idx;

                return (
                  <div
                    key={idx}
                    className={`tile-slot ${isCorrect ? 'is-correct' : ''} ${isRevealed ? 'is-revealed' : ''} ${isWrong ? 'is-wrong' : ''}`}
                  >
                    <div
                      id={`letter-tile-${idx}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`بطاقة ${toArabicDigits(idx + 1)}: حرف ${ch}`}
                      className={`tile-btn ${isCorrect ? 'correct' : ''} ${isRevealed ? 'revealed' : ''} ${isWrong ? 'wrong' : ''}`}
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
                <span className="ih-text">ابحث عن النون والميم المشددتين داخل الكلمة</span>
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
                <h3 className="words-summary-title">أحسنت! أتممت تدريب استخراج الحرف</h3>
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
                    المرحلة التالية: التمييز السمعي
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
                      <span className="word-extract-done-badge" aria-label="تم تحديد حرف الغنة المشدد الصحيح">
                        <Check className="w-4 h-4" strokeWidth={2.8} />
                      </span>
                    )}
                    {wordsCompletedSet.has(wordIdx) && !currentWordItem.has && (
                      <span className="word-extract-none-badge" aria-label="الكلمة خالية من النون والميم المشددتين">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                        <span>خالية من المشددتين</span>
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
                      const wordAudioKey = `nm-word:${wordIdx}:${currentWordItem.w}`;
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
                    aria-label="لا يوجد حرف غنة مشدد"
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

      {/* TAB 4: AUDITORY DISCRIMINATION */}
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
                  <Headphones className="ih-badge-icon" />
                </span>
                <span className="ih-text">ميّز النون والميم المشددتين بالسمع</span>
                <span className="ih-diamond"></span>
                <span className="ih-line ih-line-r"></span>
              </span>
            </motion.h2>

            {!audioQuizSummaryOpen && (
              <motion.div
                variants={staggerItemVariants}
                className="words-hud-bar"
                id="audio-stage-bar"
              >
                <div className="words-counter-stepper" id="audio-quiz-progress-row">
                  <span
                    className="words-counter-text"
                    aria-live="polite"
                    aria-label={`السؤال ${toArabicDigits(audioQuizIdx + 1)} من ${toArabicDigits(audioQuizSession.length)}`}
                  >
                    السؤال {toArabicDigits(audioQuizIdx + 1)} من {toArabicDigits(audioQuizSession.length)}
                  </span>
                </div>
              </motion.div>
            )}

            {audioQuizSummaryOpen ? (
              <motion.div
                variants={staggerItemVariants}
                className="words-summary-card"
                id="audio-quiz-summary"
              >
                <div className="words-summary-icon" aria-hidden="true">
                  <Check className="w-6 h-6" strokeWidth={2.8} />
                </div>
                <h3 className="words-summary-title">أتممت اختبار التمييز السمعي</h3>
                <div className="words-summary-metrics">
                  <div className="words-summary-metric">
                    <span className="words-summary-label">النتيجة</span>
                    <span className="words-summary-value">
                      {toArabicDigits(audioQuizCorrectCount)} / {toArabicDigits(audioQuizSession.length)}
                    </span>
                  </div>
                  {(['نّ', 'مّ'] as const).map((letter) => {
                    const group = audioQuizSession
                      .map((q, i) => ({ q, i }))
                      .filter(({ q }) => q.targetLetter === letter);
                    if (group.length === 0) return null;
                    const groupCorrect = group.filter(
                      ({ q, i }) => audioQuizAnswers[i] === q.spokenWord
                    ).length;
                    const pairLabel = letter === 'نّ' ? 'نّ / ن' : 'مّ / م';
                    return (
                      <React.Fragment key={letter}>
                        <span className="words-summary-divider" aria-hidden="true" />
                        <div className="words-summary-metric">
                          <span className="words-summary-label">{pairLabel}</span>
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
                    onClick={() => setAudioQuizSummaryOpen(false)}
                  >
                    مراجعة الإجابات
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => startAudioQuizSession()}
                  >
                    جولة سمعية جديدة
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
                <motion.div variants={staggerItemVariants} className="words-stage-nav-row" id="audio-stage-nav-row">
                  <button
                    type="button"
                    id="audio-quiz-prev-btn"
                    className="example-side-nav-btn is-prev"
                    onClick={handleAudioQuizPrev}
                    disabled={isAudioQuizFirst}
                    aria-label="السؤال السابق"
                    title={isAudioQuizFirst ? 'أنت على السؤال الأول' : 'السؤال السابق'}
                  >
                    <ChevronRight className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                  </button>

                  <div className="audio-quiz-stage words-stage-center" id="audio-quiz-stage">
                  <div className="audio-quiz-prompt-card">
                    {(() => {
                      const promptAudioKey = `nm-audio-quiz:prompt:${audioQuizIdx}:${currentAudioQuizItem.spokenWord}`;
                      const isPromptLoading =
                        husaryAudioState.activeKey === promptAudioKey && husaryAudioState.status === 'loading';
                      const isPromptPlaying =
                        husaryAudioState.activeKey === promptAudioKey && husaryAudioState.status === 'playing';
                      return (
                        <button
                          type="button"
                          id="audio-quiz-play-btn"
                          className={`word-extract-audio-btn audio-quiz-main-play ${isPromptLoading ? 'is-loading' : ''} ${
                            isPromptPlaying ? 'is-playing' : ''
                          }`}
                          onClick={() => playHusaryWordAudio(currentAudioQuizItem.spokenWord, promptAudioKey)}
                          aria-pressed={isPromptLoading || isPromptPlaying}
                        >
                          {isPromptLoading ? (
                            <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {isPromptLoading
                              ? 'جارٍ التحميل...'
                              : isPromptPlaying
                              ? 'جارٍ النطق...'
                              : 'استمع للكلمة'}
                          </span>
                        </button>
                      );
                    })()}
                  </div>

                  <div className="audio-quiz-options" role="group" aria-label="خيارات الكلمة">
                    {currentAudioQuizItem.options.map((opt, optIdx) => {
                      const isSelected = selectedAudioAnswer === opt.word;
                      const isRightChoice = opt.word === currentAudioQuizItem.spokenWord;
                      const isOptionCorrect = isAudioQuizAnswered && isRightChoice;
                      const isOptionWrong = isAudioQuizAnswered && isSelected && !isRightChoice;
                      const replayKey = `nm-audio-quiz:opt:${audioQuizIdx}:${opt.word}`;
                      const isOptLoading =
                        husaryAudioState.activeKey === replayKey && husaryAudioState.status === 'loading';
                      const isOptPlaying =
                        husaryAudioState.activeKey === replayKey && husaryAudioState.status === 'playing';

                      return (
                        <div
                          key={`${audioQuizIdx}-${opt.word}`}
                          id={`audio-choice-${optIdx}`}
                          role="button"
                          tabIndex={0}
                          aria-pressed={isSelected}
                          className={`tile-btn audio-quiz-choice-card ${isOptionCorrect ? 'is-correct' : ''} ${
                            isOptionWrong ? 'is-wrong' : ''
                          } ${isAudioQuizAnswered ? 'is-answered' : ''}`}
                          onClick={() => {
                            if (!isAudioQuizAnswered) {
                              handleAudioQuizSelect(opt.word);
                            } else {
                              playHusaryWordAudio(opt.word, replayKey);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (!isAudioQuizAnswered) {
                                handleAudioQuizSelect(opt.word);
                              } else {
                                playHusaryWordAudio(opt.word, replayKey);
                              }
                            }
                          }}
                        >
                          {isOptionCorrect && (
                            <span className="word-extract-done-badge" aria-label="الإجابة الصحيحة">
                              <Check className="w-4 h-4" strokeWidth={2.8} />
                            </span>
                          )}
                          {isOptionWrong && (
                            <span className="word-extract-wrong-badge" aria-label="اختيار خاطئ">
                              <X className="w-4 h-4" strokeWidth={2.8} />
                            </span>
                          )}
                          <span className="audio-quiz-choice-word" dir="rtl">
                            {opt.word}
                          </span>
                          <span
                            className={`audio-quiz-choice-compare ${isAudioQuizAnswered ? '' : 'is-placeholder'}`}
                            aria-hidden={!isAudioQuizAnswered}
                          >
                            {isOptLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{isOptPlaying ? 'جارٍ النطق...' : 'اسمع للمقارنة'}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  </div>

                  <button
                    type="button"
                    id="audio-quiz-next"
                    className={`example-side-nav-btn is-next ${isAudioQuizLast ? 'is-restart-end' : ''}`}
                    onClick={handleAudioQuizNext}
                    disabled={isAudioQuizLast && isAudioRestartLocked}
                    aria-label={isAudioQuizLast ? 'بدء جولة جديدة من الأول' : 'السؤال التالي'}
                    title={
                      isAudioQuizLast
                        ? isAudioRestartLocked
                          ? 'انتظر لحظة لتجنب الإعادة بالخطأ'
                          : 'بدء جولة جديدة من الأول'
                        : 'السؤال التالي'
                    }
                  >
                    {isAudioQuizLast ? (
                      <RotateCcw className="w-[18px] h-[18px]" strokeWidth={2.4} aria-hidden="true" />
                    ) : (
                      <ChevronLeft className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                    )}
                  </button>
                </motion.div>

                {audioQuizAnsweredCount === audioQuizSession.length && (
                  <motion.div
                    variants={staggerItemVariants}
                    className="controls-row words-unified-controls"
                    id="audio-quiz-controls"
                  >
                    <button
                      type="button"
                      className="btn primary"
                      id="audio-quiz-summary-btn"
                      onClick={() => setAudioQuizSummaryOpen(true)}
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
                    layoutId="applySubTabPill"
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
                    layoutId="applySubTabPill"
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
                initialTajweed={true}
                practiceConfig={{
                  targetLetters: ['ن', 'م'],
                  targetMode: 'noon_meem_shaddah',
                  targetLabel: 'النون والميم المشددتين',
                  hitMessage: 'أحسنت! هذا حرف غنة مشدد ✓',
                  missMessage: 'حاول مرة أخرى، هذا ليس نونًا أو ميمًا مشددة',
                  completeSingleMessage: 'ممتاز! وجدت كل النون والميم المشددتين في هذه الصفحة ✓',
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
                  placeholder="مثال: ثُمَّ لَتُسْأَلُنَّ يَوْمَئِذٍ عَنِ النَّعِيمِ"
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
                      اضغط على <span className="apply-instruction-accent">النون والميم المشددتين</span> في النص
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
