import { TAJWEED_QURAN_ONLY_POLICY } from '../data/tajweedContentPolicy';
import {
  DIACRITIC_RE,
  arrangeProgressiveUnifiedRound,
  pickFromComplexityTier,
  shuffleItems,
  type LetterUnit,
  type WordBankItem,
  type WordsStageNumber,
} from './lathawiyaChallenge';

export const QALQALAH_TARGETS = ['ق', 'ط', 'ب', 'ج', 'د'] as const;
export type QalqalahLetter = (typeof QALQALAH_TARGETS)[number];

export const QALQALAH_SAKIN_TILES: readonly string[] = ['قْ', 'طْ', 'بْ', 'جْ', 'دْ'];

const VOWELIZED_QALQALAH_DISTRACTORS: readonly string[] = [
  'قَ',
  'طُ',
  'بِ',
  'جَ',
  'دُ',
  'قِ',
  'طَ',
  'بُ',
];

const OTHER_SAKIN_DISTRACTORS: readonly string[] = [
  'فْ',
  'كْ',
  'تْ',
  'صْ',
  'حْ',
  'سْ',
  'ذْ',
  'لْ',
];

export const QALQALAH_LEVEL1_CARD_COUNT = 14;

export function isQalqalahSakinTile(ch: string): boolean {
  const base = ch.charAt(0) as QalqalahLetter;
  return (QALQALAH_TARGETS as readonly string[]).includes(base) && ch.includes('\u0652');
}

/**
 * يبني شبكة من ١٤ بطاقة تحتوي على حروف القلقلة الساكنة الخمسة (قْ طْ بْ جْ دْ)
 * مع مشتتات من نفس الحروف متحركة (لا قلقلة فيها) وحروف أخرى ساكنة.
 */
export function buildQalqalahLevel1Cards(rng: () => number = Math.random): string[] {
  const targets = shuffleItems(QALQALAH_SAKIN_TILES, rng);
  const extraTarget = rng() < 0.5 ? [shuffleItems(QALQALAH_SAKIN_TILES, rng)[0]] : [];
  const chosenTargets = [...targets, ...extraTarget];

  const remaining = Math.max(0, QALQALAH_LEVEL1_CARD_COUNT - chosenTargets.length);
  const vowelCount = Math.min(5, Math.ceil(remaining / 2));
  const otherCount = Math.max(0, remaining - vowelCount);

  const chosenVowel = shuffleItems(VOWELIZED_QALQALAH_DISTRACTORS, rng).slice(0, vowelCount);
  const chosenOther = shuffleItems(OTHER_SAKIN_DISTRACTORS, rng).slice(0, otherCount);

  return shuffleItems([...chosenTargets, ...chosenVowel, ...chosenOther], rng);
}

export { TAJWEED_QURAN_ONLY_POLICY };

/**
 * بنك كلمات درس القلقلة (استخراج حرف القلقلة):
 * جميع الكلمات التالية مأخوذة حصرياً من القرآن الكريم ومتطابقة مع خريطة الصوت الحقيقية.
 */
export const QALQALAH_EXTRACT_WORD_BANK: WordBankItem[] = [
  // ق (3 كلمات)
  { w: 'الْفَلَقِ', has: true, surah: 'الفلق: ١' },
  { w: 'تَقْوِيمٍ', has: true, surah: 'التين: ٤' },
  { w: 'وَيَقْطَعُونَ', has: true, surah: 'البقرة: ٢٧' },

  // ط (3 كلمات)
  { w: 'مُحِيطٌ', has: true, surah: 'البروج: ٢٠' },
  { w: 'يَطْمَعُ', has: true, surah: 'المدثر: ١٥' },
  { w: 'بَطْشَ', has: true, surah: 'البروج: ١٢' },

  // ب (3 كلمات)
  { w: 'كَسَبَ', has: true, surah: 'المسد: ٢' },
  { w: 'حَبْلٌ', has: true, surah: 'المسد: ٥' },
  { w: 'وَقَبَ', has: true, surah: 'الفلق: ٣' },

  // ج (3 كلمات)
  { w: 'بَهِيجٍ', has: true, surah: 'ق: ٧' },
  { w: 'يَجْعَلْ', has: true, surah: 'الفيل: ٢' },
  { w: 'الْبُرُوجِ', has: true, surah: 'البروج: ١' },

  // د (3 كلمات)
  { w: 'أَحَدٌ', has: true, surah: 'الإخلاص: ١' },
  { w: 'يَدْخُلُونَ', has: true, surah: 'النصر: ٢' },
  { w: 'قَدْحًا', has: true, surah: 'العاديات: ٢' },

  // كلمات قرآنية خالية من القلقلة (5 كلمات)
  { w: 'قَالُوا', has: false, surah: 'البقرة: ٢٥' },
  { w: 'طَعَامِ', has: false, surah: 'الماعون: ٣' },
  { w: 'بِسْمِ', has: false, surah: 'الفاتحة: ١' },
  { w: 'جَاءَ', has: false, surah: 'النصر: ١' },
  { w: 'تَبَارَكَ', has: false, surah: 'الملك: ١' },
  { w: 'الْعَالَمِينَ', has: false, surah: 'الفاتحة: ٢' },
];

/**
 * تفكيك الكلمة القرآنية وتحديد مواضع القلقلة الدقيقة:
 * حرف من (ق ط ب ج د) ساكن (ۡ أو ْ) أو موقوف عليه في آخر الكلمة عند الوقف.
 */
export function tokenizeQalqalahWord(text: string): LetterUnit[] {
  const units: LetterUnit[] = [];
  for (const ch of text) {
    if (ch === ' ') {
      units.push({ type: 'space', base: ' ', extra: '', isTarget: false });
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
      isTarget: false,
    });
  }

  let lastLetterIdx = -1;
  units.forEach((u, idx) => {
    if (u.type === 'letter') lastLetterIdx = idx;
  });

  units.forEach((unit, idx) => {
    if (unit.type !== 'letter') return;
    if (!(QALQALAH_TARGETS as readonly string[]).includes(unit.base)) return;
    const hasSukun = unit.extra.includes('\u06E1') || unit.extra.includes('\u0652');
    const isFinalStoppedLetter = idx === lastLetterIdx;
    unit.isTarget = hasSukun || isFinalStoppedLetter;
  });

  return units;
}

export function getQalqalahTargetTokenIndices(units: readonly LetterUnit[]): number[] {
  const indices: number[] = [];
  units.forEach((unit, idx) => {
    if (unit.type === 'letter' && unit.isTarget) {
      indices.push(idx);
    }
  });
  return indices;
}

function wordHasQalqalahLetter(word: string, letter: QalqalahLetter): boolean {
  return tokenizeQalqalahWord(word).some(
    (u) => u.type === 'letter' && u.isTarget && u.base === letter
  );
}

const QALQALAH_STAGE_QUOTAS: Record<
  WordsStageNumber,
  { targets: Record<QalqalahLetter, number>; distractors: number }
> = {
  1: { targets: { ق: 1, ط: 1, ب: 1, ج: 1, د: 1 }, distractors: 1 }, // 6
  2: { targets: { ق: 1, ط: 1, ب: 1, ج: 1, د: 1 }, distractors: 1 }, // 6
  3: { targets: { ق: 1, ط: 1, ب: 1, ج: 1, د: 1 }, distractors: 3 }, // 8
};

export function buildQalqalahWordsStage(
  stage: WordsStageNumber,
  excludedWords: ReadonlySet<string> = new Set(),
  bank: readonly WordBankItem[] = QALQALAH_EXTRACT_WORD_BANK,
  rng: () => number = Math.random
): WordBankItem[] {
  const quota = QALQALAH_STAGE_QUOTAS[stage];
  const localExcluded = new Set(excludedWords);
  const chosen: WordBankItem[] = [];

  for (const letter of QALQALAH_TARGETS) {
    const pool = bank.filter((item) => item.has && wordHasQalqalahLetter(item.w, letter));
    const picked = pickFromComplexityTier(pool, stage, quota.targets[letter], localExcluded, rng);
    for (const item of picked) {
      chosen.push(item);
      localExcluded.add(item.w);
    }
  }

  const distractorPool = bank.filter((item) => !item.has);
  const pickedDistractors = pickFromComplexityTier(
    distractorPool,
    stage,
    quota.distractors,
    localExcluded,
    rng
  );
  chosen.push(...pickedDistractors);

  return shuffleItems(chosen, rng);
}

export function buildQalqalahWordsStages(
  bank: readonly WordBankItem[] = QALQALAH_EXTRACT_WORD_BANK,
  rng: () => number = Math.random
): Record<WordsStageNumber, WordBankItem[]> {
  const used = new Set<string>();
  const stage1 = buildQalqalahWordsStage(1, used, bank, rng);
  stage1.forEach((item) => used.add(item.w));

  const stage2 = buildQalqalahWordsStage(2, used, bank, rng);
  stage2.forEach((item) => used.add(item.w));

  const stage3 = buildQalqalahWordsStage(3, used, bank, rng);

  return { 1: stage1, 2: stage2, 3: stage3 };
}

/**
 * Builds a unified 10-example progressive extraction round for القلقلة:
 * 7 target words covering all 5 letters (ق ط ب ج د) + 3 distractor words, ordered from easiest to hardest.
 */
export function buildQalqalahUnifiedRound(
  bank: readonly WordBankItem[] = QALQALAH_EXTRACT_WORD_BANK,
  rng: () => number = Math.random
): WordBankItem[] {
  const localExcluded = new Set<string>();
  const chosenTargets: WordBankItem[] = [];
  const shuffledLetters = shuffleItems(QALQALAH_TARGETS, rng);

  // Assign each of the 5 letters a complexity preference so we cover easy, medium, and hard words
  const letterTiers: readonly WordsStageNumber[] = [1, 1, 2, 2, 3];
  shuffledLetters.forEach((letter, idx) => {
    const pool = bank.filter((item) => item.has && wordHasQalqalahLetter(item.w, letter));
    const picked = pickFromComplexityTier(pool, letterTiers[idx], 1, localExcluded, rng);
    picked.forEach((item) => {
      chosenTargets.push(item);
      localExcluded.add(item.w);
    });
  });

  // Pick 2 extra targets from 2 distinct Qalqalah letters (one easy/medium, one harder)
  for (const [extraIdx, tier] of [
    [0, 2 as WordsStageNumber],
    [1, 3 as WordsStageNumber],
  ] as const) {
    const letter = shuffledLetters[extraIdx];
    const pool = bank.filter((item) => item.has && wordHasQalqalahLetter(item.w, letter));
    const picked = pickFromComplexityTier(pool, tier, 1, localExcluded, rng);
    picked.forEach((item) => {
      chosenTargets.push(item);
      localExcluded.add(item.w);
    });
  }

  const distractorPool = bank.filter((item) => !item.has);
  const pickedDistractors: WordBankItem[] = [];
  for (const tier of [1, 2, 3] as const) {
    const dPick = pickFromComplexityTier(distractorPool, tier, 1, localExcluded, rng);
    dPick.forEach((item) => {
      pickedDistractors.push(item);
      localExcluded.add(item.w);
    });
  }

  return arrangeProgressiveUnifiedRound(chosenTargets, pickedDistractors, rng);
}

export interface QalqalahDegreeQuizItem {
  word: string;
  letter: QalqalahLetter;
  degree: 'كبرى' | 'صغرى';
  surah: string;
  ayah: string;
  explanation: string;
}

export function buildQalqalahDegreeStages(
  bank: readonly QalqalahDegreeQuizItem[],
  rng: () => number = Math.random
): Record<WordsStageNumber, QalqalahDegreeQuizItem[]> {
  const kubra = bank.filter((i) => i.degree === 'كبرى');
  const sughra = bank.filter((i) => i.degree === 'صغرى');

  // Ensure each stage of 4 questions balances 2 Kubra + 2 Sughra
  return {
    1: shuffleItems([kubra[0], kubra[2], sughra[0], sughra[1]].filter(Boolean), rng),
    2: shuffleItems([kubra[1], kubra[4], sughra[2], sughra[3]].filter(Boolean), rng),
    3: shuffleItems([kubra[3], kubra[5], sughra[4], sughra[5]].filter(Boolean), rng),
  };
}

/**
 * Builds a unified 8-question Qalqalah degree discrimination round (4 كبرى + 4 صغرى).
 */
export function buildQalqalahUnifiedDegreeRound(
  bank: readonly QalqalahDegreeQuizItem[],
  rng: () => number = Math.random
): QalqalahDegreeQuizItem[] {
  const kubra = shuffleItems(
    bank.filter((i) => i.degree === 'كبرى'),
    rng
  ).slice(0, 4);
  const sughra = shuffleItems(
    bank.filter((i) => i.degree === 'صغرى'),
    rng
  ).slice(0, 4);

  return shuffleItems([...kubra, ...sughra], rng);
}
