import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Infinity as InfinityIcon,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { staggerItemVariants } from './tajweedConfig';
import { toArabicDigits } from '../../utils/mushafData';

export type ChallengeTimerMode = 'countdown' | 'unlimited';
export type ChallengeTimerStatus = 'idle' | 'running' | 'paused' | 'finished';

interface ChallengeTimerDockProps {
  timerMode: ChallengeTimerMode;
  timerStatus: ChallengeTimerStatus;
  displaySeconds: number;
  initialDuration: number;
  correctCount: number;
  totalTargets: number;
  durationPopoverOpen: boolean;
  onTogglePopover: () => void;
  clockWrapperRef: React.RefObject<HTMLDivElement | null>;
  onStartOrPause: () => void;
  onReset: () => void;
  onSelectMode: (mode: ChallengeTimerMode) => void;
  onSelectDuration: (seconds: number) => void;
  pillLayoutId: string;
}

const PRESET_DURATIONS = [15, 30, 45, 60] as const;

export const ChallengeTimerDock: React.FC<ChallengeTimerDockProps> = ({
  timerMode,
  timerStatus,
  displaySeconds,
  initialDuration,
  correctCount,
  totalTargets,
  durationPopoverOpen,
  onTogglePopover,
  clockWrapperRef,
  onStartOrPause,
  onReset,
  onSelectMode,
  onSelectDuration,
  pillLayoutId,
}) => {
  const isUnlimited = timerMode === 'unlimited';
  const ratio = isUnlimited
    ? Math.max(0, Math.min(1, totalTargets > 0 ? correctCount / totalTargets : 0))
    : Math.max(0, Math.min(1, displaySeconds / initialDuration));
  const isWon = correctCount === totalTargets;
  const isExpired = !isUnlimited && timerStatus === 'finished' && !isWon;
  const isDanger = !isUnlimited && timerStatus === 'running' && displaySeconds <= 5;
  const isWarn =
    !isUnlimited &&
    timerStatus === 'running' &&
    displaySeconds <= 10 &&
    displaySeconds > 5;

  const urgencyClass = isWon
    ? 'won'
    : isExpired
    ? 'expired'
    : isDanger
    ? 'danger'
    : isWarn
    ? 'warning'
    : timerStatus;

  const isResetDisabled = isUnlimited
    ? displaySeconds === 0 && timerStatus === 'idle'
    : displaySeconds === initialDuration && timerStatus === 'idle';

  const minutesText = toArabicDigits(
    String(Math.floor(displaySeconds / 60)).padStart(2, '0')
  );
  const secondsText = toArabicDigits(String(displaySeconds % 60).padStart(2, '0'));

  const renderDigits = () => (
    <span className="challenge-timer-digits">
      {Array.from(minutesText).map((ch, idx) => (
        <span key={`m-${idx}`} className="challenge-timer-digit">
          {ch}
        </span>
      ))}
      <span className="challenge-timer-colon">:</span>
      {Array.from(secondsText).map((ch, idx) => (
        <span key={`s-${idx}`} className="challenge-timer-digit">
          {ch}
        </span>
      ))}
    </span>
  );

  return (
    <motion.div
      variants={staggerItemVariants}
      className="challenge-timer-row"
      id="letters-stats-row"
    >
      <div
        className={`challenge-timer-dock ${urgencyClass} ${
          isUnlimited ? 'is-unlimited' : ''
        }`.trim()}
        id="letters-pro-timer-dock"
      >
        <div className="challenge-timer-main">
          <div className="challenge-timer-wing is-start">
            <button
              type="button"
              className="challenge-timer-btn primary pill-action"
              onClick={onStartOrPause}
              title={
                timerStatus === 'running'
                  ? 'إيقاف مؤقت'
                  : timerStatus === 'finished'
                  ? 'جولة جديدة'
                  : timerStatus === 'paused'
                  ? 'استئناف المؤقت'
                  : 'بدء المؤقت'
              }
              aria-label={
                timerStatus === 'running'
                  ? 'إيقاف مؤقت'
                  : timerStatus === 'finished'
                  ? 'جولة جديدة'
                  : timerStatus === 'paused'
                  ? 'استئناف المؤقت'
                  : 'بدء المؤقت'
              }
            >
              {timerStatus === 'running' ? (
                <Pause className="w-3.5 h-3.5" fill="currentColor" strokeWidth={1.5} />
              ) : timerStatus === 'finished' ? (
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.4} />
              ) : (
                <Play className="w-3.5 h-3.5" fill="currentColor" strokeWidth={1.5} />
              )}
              <span className="challenge-timer-btn-text">
                {timerStatus === 'running'
                  ? 'إيقاف'
                  : timerStatus === 'finished'
                  ? 'جديد'
                  : timerStatus === 'paused'
                  ? 'استئناف'
                  : 'بدء'}
              </span>
            </button>
          </div>

          <div className="challenge-clock-anchor" ref={clockWrapperRef}>
            <button
              type="button"
              className={`challenge-timer-clock ${
                isUnlimited ? 'is-stopwatch' : ''
              } ${durationPopoverOpen ? 'open' : ''}`.trim()}
              id="letters-timer-value"
              onClick={onTogglePopover}
              aria-expanded={durationPopoverOpen}
              aria-haspopup="true"
              title={
                isUnlimited
                  ? 'عدّاد مفتوح — اضغط لاختيار المدة أو التبديل'
                  : `مؤقت محدد (${toArabicDigits(initialDuration)} ثانية) — اضغط للتغيير`
              }
            >
              {isUnlimited && (
                <span
                  className={`challenge-stopwatch-dot ${
                    timerStatus === 'running' ? 'live' : ''
                  }`.trim()}
                  aria-hidden="true"
                />
              )}
              {renderDigits()}
              <ChevronDown
                className={`challenge-clock-chevron ${durationPopoverOpen ? 'rotated' : ''}`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {durationPopoverOpen && (
                <div className="challenge-duration-popover-pos">
                  <motion.div
                    className="challenge-duration-popover"
                    role="group"
                    aria-label="اختيار نمط ومدة المؤقت"
                    style={{ transformOrigin: 'top center' }}
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                    }}
                    exit={{
                      opacity: 0,
                      y: -5,
                      scale: 0.96,
                      transition: { duration: 0.15, ease: [0.4, 0, 1, 1] },
                    }}
                  >
                    <div className="challenge-duration-group">
                      <motion.button
                        type="button"
                        className={`challenge-duration-btn is-open-mode ${
                          isUnlimited ? 'active' : ''
                        }`}
                        onClick={() => onSelectMode('unlimited')}
                        aria-pressed={isUnlimited}
                        aria-label="عدّاد مفتوح من الصفر"
                        whileTap={{ scale: 0.96 }}
                        transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <span className="challenge-duration-label">
                          <InfinityIcon className="w-3.5 h-3.5" strokeWidth={2.4} />
                          <span className="challenge-duration-open-text">مفتوح</span>
                        </span>
                        {isUnlimited && (
                          <motion.span
                            layoutId={pillLayoutId}
                            className="challenge-duration-pill"
                            transition={{
                              type: 'spring',
                              stiffness: 520,
                              damping: 41,
                              mass: 0.8,
                            }}
                            aria-hidden="true"
                          />
                        )}
                      </motion.button>

                      {PRESET_DURATIONS.map((sec) => {
                        const isSelected = !isUnlimited && initialDuration === sec;
                        return (
                          <motion.button
                            key={sec}
                            type="button"
                            className={`challenge-duration-btn ${
                              isSelected ? 'active' : ''
                            }`}
                            onClick={() => onSelectDuration(sec)}
                            aria-pressed={isSelected}
                            aria-label={`${toArabicDigits(sec)} ثانية`}
                            whileTap={{ scale: 0.96 }}
                            transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                          >
                            <span className="challenge-duration-label">
                              <span className="challenge-duration-num">
                                {toArabicDigits(sec)}
                              </span>
                            </span>
                            {isSelected && (
                              <motion.span
                                layoutId={pillLayoutId}
                                className="challenge-duration-pill"
                                transition={{
                                  type: 'spring',
                                  stiffness: 520,
                                  damping: 41,
                                  mass: 0.8,
                                }}
                                aria-hidden="true"
                              />
                            )}
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </div>

          <div className="challenge-timer-wing is-end">
            <button
              type="button"
              className="challenge-timer-btn pill-reset"
              onClick={onReset}
              title="إعادة ضبط المؤقت"
              aria-label="إعادة ضبط المؤقت"
              disabled={isResetDisabled}
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span className="challenge-timer-btn-text">إعادة</span>
            </button>
          </div>
        </div>

        <div className="challenge-progress-row">
          <div
            className={`challenge-timer-track ${isUnlimited ? 'is-unlimited' : ''}`.trim()}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={isUnlimited ? totalTargets : initialDuration}
            aria-valuenow={isUnlimited ? correctCount : displaySeconds}
            aria-label={isUnlimited ? 'نسبة الحروف المكتشفة' : 'الوقت المتبقي'}
          >
            <div
              className="challenge-timer-fill"
              style={{ transform: `scaleX(${ratio})` }}
            />
          </div>

          <div
            className={`challenge-found-nodes ${isWon ? 'complete' : ''}`}
            aria-live="polite"
            aria-label={`تم اكتشاف ${toArabicDigits(correctCount)} من ${toArabicDigits(
              totalTargets
            )} حروف`}
            title={`المكتشف: ${toArabicDigits(correctCount)} من ${toArabicDigits(
              totalTargets
            )}`}
          >
            {Array.from({ length: totalTargets }, (_, slotIdx) => {
              const isFound = slotIdx < correctCount;
              return (
                <span
                  key={slotIdx}
                  className={`challenge-found-node ${isFound ? 'found' : ''}`}
                  aria-hidden="true"
                />
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
};
