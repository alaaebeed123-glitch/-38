import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  HelpCircle,
  RotateCcw,
} from 'lucide-react';

import nosePinchBoyImg from '../assets/images/nose_pinch_boy_1797461260449.jpg';

interface NosePinchExperimentProps {
  playChime: (success?: boolean) => void;
  triggerConfetti?: () => void;
  embedded?: boolean;
}

interface SukoonSyllable {
  word: string;
  before: string;
  target: string;
  theme: 'emerald' | 'amber' | 'contrast';
}

const GHUNNAH_SYLLABLES: SukoonSyllable[] = [
  { word: 'أَنَّ', before: 'أَ', target: 'نَّ', theme: 'emerald' },
  { word: 'أَمَّ', before: 'أَ', target: 'مَّ', theme: 'amber' },
];

const ORAL_SYLLABLES: SukoonSyllable[] = [
  { word: 'أَوَّ', before: 'أَ', target: 'وَّ', theme: 'contrast' },
  { word: 'أَتَّ', before: 'أَ', target: 'تَّ', theme: 'contrast' },
  { word: 'أَسَّ', before: 'أَ', target: 'سَّ', theme: 'contrast' },
  { word: 'أَلَّ', before: 'أَ', target: 'لَّ', theme: 'contrast' },
];

type ObservationChoiceId = 'correct' | 'all_easy' | 'all_blocked';

const OBSERVATION_OPTIONS: { id: ObservationChoiceId; label: React.ReactNode }[] = [
  {
    id: 'correct',
    label: (
      <span>
        انحبس الصوت في{' '}
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-black align-middle mx-0.5">
          1
        </span>
        ، وخرج بسهولة في{' '}
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-600 text-white text-[11px] font-black align-middle mx-0.5">
          2
        </span>
      </span>
    ),
  },
  {
    id: 'all_easy',
    label: 'خرج الصوت بسهولة في كل الأمثلة',
  },
  {
    id: 'all_blocked',
    label: 'انحبس الصوت في كل الأمثلة',
  },
];

export const NosePinchExperiment: React.FC<NosePinchExperimentProps> = ({
  playChime,
  triggerConfetti,
  embedded = false,
}) => {
  const [selectedChoice, setSelectedChoice] = useState<ObservationChoiceId | null>(null);
  const [lastTestedWord, setLastTestedWord] = useState<string | null>(null);

  const handleChipClick = (word: string) => {
    setLastTestedWord(word);
  };

  const handleSelectObservation = (choiceId: ObservationChoiceId) => {
    setSelectedChoice(choiceId);
    if (choiceId === 'correct') {
      playChime(true);
      if (triggerConfetti) {
        triggerConfetti();
      }
    } else {
      playChime(false);
    }
  };

  const renderSyllableChip = (item: SukoonSyllable, hasGhunnah: boolean) => {
    const isRecentlyTested = lastTestedWord === item.word;

    const baseBg =
      item.theme === 'emerald'
        ? 'bg-[#F4FDF7] border-[#BBF7D0] text-[#064E3B] hover:border-emerald-400'
        : item.theme === 'amber'
        ? 'bg-[#FFFDF4] border-[#FDE68A] text-[#78350F] hover:border-amber-400'
        : 'bg-white border-slate-200 text-slate-800 hover:border-sky-300 hover:bg-sky-50/40';

    const activeRing = isRecentlyTested
      ? hasGhunnah
        ? 'ring-2 ring-emerald-400/50 border-emerald-500'
        : 'ring-2 ring-sky-400/50 border-sky-400'
      : '';

    const targetColor =
      item.theme === 'emerald'
        ? 'text-[#059669]'
        : item.theme === 'amber'
        ? 'text-[#D97706]'
        : 'text-[#E11D48]';

    return (
      <button
        key={item.word}
        type="button"
        onClick={() => handleChipClick(item.word)}
        title={`جرّب نطق «${item.word}» وأنفك مغلق`}
        aria-pressed={isRecentlyTested}
        className={`group relative w-full h-full ${
          embedded ? 'min-h-[48px] px-2.5' : 'min-h-[62px] px-3'
        } inline-flex items-center justify-center rounded-xl border transition-all duration-150 cursor-pointer hover:-translate-y-0.5 hover:shadow-sm ${baseBg} ${activeRing}`}
        dir="rtl"
      >
        <span
          className={`${
            embedded ? 'text-[24px] sm:text-[26px]' : 'text-[28px] sm:text-[32px]'
          } font-bold leading-none select-none`}
          style={{
            fontFamily: "'Noto Naskh Arabic', 'IBM Plex Sans Arabic', sans-serif",
            fontFeatureSettings: '"liga" 1, "calt" 1, "kern" 1, "curs" 1, "mark" 1, "mkmk" 1',
          }}
        >
          {item.before}
          <span className={targetColor}>{item.target}</span>
        </span>
      </button>
    );
  };

  return (
    <section
      id="noon-meem-nose-experiment"
      aria-labelledby="nose-exp-title"
      className={
        embedded
          ? 'is-embedded flex-1 flex flex-col justify-between rounded-[20px] border border-emerald-500/[0.22] bg-white p-4 sm:px-5 sm:py-4 shadow-[0_4px_20px_-2px_rgba(16,185,129,0.08),0_2px_6px_rgba(15,23,42,0.03)]'
          : 'mt-6 rounded-[20px] border-[1.5px] border-[#E2E8F0] bg-white px-5 py-5 sm:px-6 sm:py-6 shadow-[0_10px_30px_-5px_rgba(0,20,80,0.05),0_2px_6px_rgba(0,0,0,0.02)]'
      }
    >
      {/* Header + Instruction */}
      {embedded ? (
        <div className="flex items-center gap-3.5 pb-3.5 mb-3.5 border-b border-slate-100">
          <div className="w-[66px] h-[66px] sm:w-[70px] sm:h-[70px] rounded-[16px] overflow-hidden border-2 border-emerald-100 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.14)] bg-teal-50 shrink-0">
            <img
              src={nosePinchBoyImg}
              alt="طفل يغلق أنفه بإصبعه بلطف لتجربة مخرج الغنة"
              className="w-full h-full object-cover"
              loading="lazy"
            />
          </div>
          <div
            className="nose-embedded-instruction text-right flex-1 min-w-0 font-semibold text-slate-700"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            أغلق أنفك بإصبعك، وجرّب نطق{' '}
            <strong className="text-emerald-700 font-extrabold">المجموعة 1</strong>{' '}
            ثم{' '}
            <strong className="text-slate-800 font-extrabold">المجموعة 2</strong>
            ، ولاحظ الفرق في خروج الصوت.
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center gap-2.5 mb-5">
          <div className="subheading-prominent theme-emerald !mb-0">
            <span className="subheading-accent-bar" aria-hidden="true" />
            <h3 id="nose-exp-title" className="subheading-text m-0">
              تجربة إغلاق الأنف
            </h3>
          </div>
          <p
            className="text-sm sm:text-[16px] font-bold text-slate-700 m-0 max-w-2xl leading-loose"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            أغلق أنفك بإصبعك، وجرّب نطق{' '}
            <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-0.5 leading-snug align-middle">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-black shrink-0">
                1
              </span>
              <span>أمثلة النون والميم</span>
            </span>{' '}
            و
            <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-0.5 leading-snug align-middle">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-600 text-white text-[11px] font-black shrink-0">
                2
              </span>
              <span>الحروف الأخرى</span>
            </span>
            ، ولاحظ الفرق!
          </p>
        </div>
      )}

      {/* Stage: Portrait (full mode only) + 2 Ghunnah + 4 Oral */}
      <div
        className={
          embedded
            ? 'grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch'
            : 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch'
        }
      >
        {!embedded && (
          <div className="lg:col-span-3 rounded-2xl border border-slate-200/90 bg-gradient-to-b from-teal-50/60 to-[#F8FAFC] p-3 flex items-center justify-center">
            <div className="w-32 h-32 sm:w-36 sm:h-36 lg:w-40 lg:h-40 rounded-[22px] overflow-hidden border-[3px] border-white shadow-[0_10px_24px_-6px_rgba(15,23,42,0.14)] bg-teal-50 shrink-0">
              <img
                src={nosePinchBoyImg}
                alt="طفل يغلق أنفه بإصبعه بلطف لتجربة مخرج الغنة"
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
          </div>
        )}

        {/* Group 1: 2 Ghunnah Syllables (أَنَّ, أَمَّ) */}
        <div
          className={
            embedded
              ? 'sm:col-span-5 rounded-2xl bg-[#F3FAF6] p-2.5 flex flex-col gap-2'
              : 'lg:col-span-4 rounded-2xl border border-emerald-200/80 bg-[#F8FAFC] p-4 flex flex-col gap-3'
          }
        >
          {embedded ? (
            <div className="flex items-center justify-center gap-1.5 text-[12px] font-extrabold text-emerald-800">
              <span className="inline-flex items-center justify-center w-4.5 h-4.5 rounded-full bg-emerald-600 text-white text-[10px] font-black shrink-0">
                1
              </span>
              <span>النون والميم</span>
            </div>
          ) : (
            <div className="flex items-center justify-center pb-2 border-b border-dashed border-emerald-200">
              <span
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black shadow-xs"
                aria-label="المجموعة 1"
              >
                1
              </span>
            </div>
          )}

          <div
            className={`grid ${
              embedded ? 'grid-cols-2 sm:grid-cols-1' : 'grid-cols-2 lg:grid-cols-1'
            } gap-2 flex-1`}
          >
            {GHUNNAH_SYLLABLES.map((item) => renderSyllableChip(item, true))}
          </div>
        </div>

        {/* Group 2: 4 Oral Syllables in 2x2 Grid */}
        <div
          className={
            embedded
              ? 'sm:col-span-7 rounded-2xl bg-[#F8FAFC] p-2.5 flex flex-col gap-2'
              : 'lg:col-span-5 rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-4 flex flex-col gap-3'
          }
        >
          {embedded ? (
            <div className="flex items-center justify-center gap-1.5 text-[12px] font-extrabold text-slate-700">
              <span className="inline-flex items-center justify-center w-4.5 h-4.5 rounded-full bg-slate-600 text-white text-[10px] font-black shrink-0">
                2
              </span>
              <span>حروف أخرى</span>
            </div>
          ) : (
            <div className="flex items-center justify-center pb-2 border-b border-dashed border-slate-300">
              <span
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-600 text-white text-xs font-black shadow-xs"
                aria-label="المجموعة 2"
              >
                2
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 flex-1">
            {ORAL_SYLLABLES.map((item) => renderSyllableChip(item, false))}
          </div>
        </div>
      </div>

      {/* Bottom Interactive Observation Check */}
      <div className={embedded ? 'mt-3.5 pt-3 border-t border-slate-100' : 'mt-6 pt-6 border-t border-slate-200/80'}>
        <div className={`flex flex-col items-center text-center gap-2 ${embedded ? 'mb-2.5' : 'mb-5'}`}>
          {embedded ? (
            <h4
              className="text-[14.5px] sm:text-[15px] font-extrabold text-slate-800 m-0"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              ماذا لاحظت عند إغلاق أنفك؟
            </h4>
          ) : (
            <div className="inline-flex items-center justify-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center shrink-0 shadow-2xs">
                <HelpCircle className="w-4.5 h-4.5" aria-hidden="true" />
              </span>
              <h4
                className="text-base sm:text-[18px] font-black text-slate-900 m-0"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                ماذا لاحظت عندما أغلقت أنفك؟
              </h4>
            </div>
          )}
        </div>

        <div
          className={
            embedded
              ? 'grid grid-cols-1 gap-1.5 items-stretch'
              : 'grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4 items-stretch'
          }
        >
          {OBSERVATION_OPTIONS.map((opt) => {
            const isSelected = selectedChoice === opt.id;
            const isCorrect = opt.id === 'correct';

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectObservation(opt.id)}
                className={`w-full rounded-xl border font-bold transition-all cursor-pointer flex items-center gap-2.5 ${
                  embedded
                    ? 'min-h-[40px] text-right justify-start px-3 py-2 text-[13px] leading-snug'
                    : 'min-h-[68px] text-center justify-center px-5 py-4 rounded-2xl text-sm sm:text-[14.5px] leading-relaxed'
                } ${
                  isSelected
                    ? isCorrect
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500/30 shadow-2xs'
                      : 'border-amber-400 bg-amber-50 text-amber-950 ring-1 ring-amber-400/30'
                    : embedded
                    ? 'border-slate-200/80 bg-[#F8FAFC] hover:bg-white hover:border-emerald-300 text-slate-700'
                    : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-xs text-slate-800'
                }`}
              >
                <span
                  className={`w-4.5 h-4.5 rounded-full border shrink-0 flex items-center justify-center transition-colors ${
                    isSelected
                      ? isCorrect
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-amber-500 bg-amber-500 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isSelected && <CheckCircle2 className="w-3 h-3" />}
                </span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {selectedChoice === 'correct' && (
            <motion.div
              key="feedback-correct"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-4 rounded-2xl bg-gradient-to-l from-emerald-600 to-teal-600 text-white px-5 py-3.5 flex items-center justify-center gap-3 shadow-sm text-center"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-100" />
              <p className="text-xs sm:text-[14px] font-extrabold m-0 leading-relaxed">
                أحسنت يا بطل! هذا يثبت أن الغُنّة تخرج من{' '}
                <span className="underline decoration-amber-300 decoration-2 underline-offset-4">
                  الخيشوم (الأنف)
                </span>
                ؛ ولذلك انحبس الصوت في «أَنَّ» و«أَمَّ»، بينما خرج في الحروف الأخرى من الفم بسهولة.
              </p>
            </motion.div>
          )}

          {selectedChoice === 'all_easy' && (
            <motion.div
              key="feedback-easy"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 px-5 py-3 text-xs sm:text-[13.5px] font-bold text-center"
            >
              جرّب إغلاق أنفك بإحكام وأطِل الوقوف على الشدّة في أمثلة (1)، وستلاحظ انحباس الصوت فوراً!
            </motion.div>
          )}

          {selectedChoice === 'all_blocked' && (
            <motion.div
              key="feedback-blocked"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-4 rounded-2xl bg-sky-50 border border-sky-200 text-sky-950 px-5 py-3 text-xs sm:text-[13.5px] font-bold text-center"
            >
              جرّب الآن أمثلة (2) وأنفك ما زال مغلقاً — ستجد أن الصوت يخرج من الفم بوضوح!
            </motion.div>
          )}
        </AnimatePresence>

        {selectedChoice !== null && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setSelectedChoice(null)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة الاختيار</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
