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

export const NOON_MEEM_TARGETS = ['نّ', 'مّ'] as const;

export const NOON_SHADDAH_VARIANTS = ['نَّ', 'نِّ', 'نُّ'] as const;
export const MEEM_SHADDAH_VARIANTS = ['مَّ', 'مِّ', 'مُّ'] as const;

const NON_SHADDAH_NOON_MEEM_DISTRACTORS = ['نْ', 'مْ', 'نَ', 'مُ', 'نِ', 'مَ'] as const;
const OTHER_SHADDAH_DISTRACTORS = [
  'لَّ',
  'رِّ',
  'بُّ',
  'كَّ',
  'سِّ',
  'تُّ',
  'دَّ',
  'صِّ',
  'قُّ',
  'فَّ',
] as const;

export const NOON_MEEM_LEVEL1_CARD_COUNT = 14;

export function isNoonShaddahTile(ch: string): boolean {
  return ch.startsWith('ن') && ch.includes('\u0651');
}

export function isMeemShaddahTile(ch: string): boolean {
  return ch.startsWith('م') && ch.includes('\u0651');
}

export function isNoonMeemTargetTile(ch: string): boolean {
  return isNoonShaddahTile(ch) || isMeemShaddahTile(ch);
}

export const NOON_MEEM_LETTER_POOL: readonly string[] = [
  'نَّ', 'نِّ', 'مَّ', 'مُّ', 'نْ', 'مْ', 'نَ', 'مُ', 'لَّ', 'رِّ', 'بُّ', 'كَّ', 'سِّ', 'تُّ',
];

/**
 * يبني شبكة من ١٤ بطاقة بحيث تحتوي كل جولة على الأقل على حرفين نون مشددة وحرفين ميم مشددة
 * بحركات متنوّعة (فتحة، كسرة، ضمة)، مع حروف مشددة أخرى محركة ومشتتات دون شدة.
 */
export function buildNoonMeemLevel1Cards(rng: () => number = Math.random): string[] {
  const noonCount = rng() < 0.65 ? 2 : 3;
  const meemCount = rng() < 0.65 ? 2 : 3;

  const chosenNoon = shuffleItems([...NOON_SHADDAH_VARIANTS], rng).slice(0, noonCount);
  const chosenMeem = shuffleItems([...MEEM_SHADDAH_VARIANTS], rng).slice(0, meemCount);

  const remainingSlots = Math.max(0, NOON_MEEM_LEVEL1_CARD_COUNT - chosenNoon.length - chosenMeem.length);
  const nonShaddahPickCount = Math.min(4, remainingSlots);
  const chosenNonShaddah = shuffleItems([...NON_SHADDAH_NOON_MEEM_DISTRACTORS], rng).slice(
    0,
    nonShaddahPickCount
  );

  const otherShaddahCount = Math.max(0, remainingSlots - chosenNonShaddah.length);
  const chosenOtherShaddah = shuffleItems([...OTHER_SHADDAH_DISTRACTORS], rng).slice(
    0,
    otherShaddahCount
  );

  return shuffleItems(
    [...chosenNoon, ...chosenMeem, ...chosenNonShaddah, ...chosenOtherShaddah],
    rng
  );
}

export const NOON_MEEM_SESSION_TARGETS_PER_LETTER = 7;
export const NOON_MEEM_SESSION_DISTRACTORS = 6;
export const NOON_MEEM_SESSION_SIZE =
  NOON_MEEM_SESSION_TARGETS_PER_LETTER * NOON_MEEM_TARGETS.length +
  NOON_MEEM_SESSION_DISTRACTORS; // 20 مثالاً قرآنياً في كل جلسة

export { TAJWEED_QURAN_ONLY_POLICY };

/**
 * بنك كلمات درس النون والميم المشددتين:
 * جميع الكلمات التالية مأخوذة حصرياً من القرآن الكريم وفق TAJWEED_QURAN_ONLY_POLICY.
 */
export const NOON_MEEM_WORD_BANK: WordBankItem[] = [
  // كلمات قرآنية بنون مشددة (نّ) — ١٦ كلمة
  { w: 'إِنَّ', has: true, surah: 'الكوثر: ٣' },
  { w: 'النَّاسِ', has: true, surah: 'الناس: ١' },
  { w: 'الْخَنَّاسِ', has: true, surah: 'الناس: ٤' },
  { w: 'الْجِنَّةِ', has: true, surah: 'الناس: ٦' },
  { w: 'النَّعِيمِ', has: true, surah: 'التكاثر: ٨' },
  { w: 'جَهَنَّمَ', has: true, surah: 'النبإ: ٢١' },
  { w: 'لَتُسْأَلُنَّ', has: true, surah: 'التكاثر: ٨' },
  { w: 'أَنَّا', has: true, surah: 'عبس: ٢٥' },
  { w: 'مَنَّ', has: true, surah: 'آل عمران: ١٦٤' },
  { w: 'النَّارَ', has: true, surah: 'آل عمران: ١٣١' },
  { w: 'جَنَّةٍ', has: true, surah: 'الحاقة: ٢٢' },
  { w: 'إِنَّهُمْ', has: true, surah: 'البقرة: ١٢' },
  { w: 'إِنِّي', has: true, surah: 'البقرة: ٣٠' },
  { w: 'وَلَكِنَّ', has: true, surah: 'البقرة: ١٠٢' },
  { w: 'إِنَّا', has: true, surah: 'الكوثر: ١' },
  { w: 'فَإِنَّ', has: true, surah: 'البقرة: ٢٥٨' },

  // كلمات قرآنية بميم مشددة (مّ) — ١٦ كلمة
  { w: 'ثُمَّ', has: true, surah: 'التكاثر: ٤' },
  { w: 'عَمَّ', has: true, surah: 'النبإ: ١' },
  { w: 'مُحَمَّدٌ', has: true, surah: 'آل عمران: ١٤٤' },
  { w: 'أُمَّةٍ', has: true, surah: 'آل عمران: ١١٠' },
  { w: 'مِمَّا', has: true, surah: 'البقرة: ٣٦' },
  { w: 'إِمَّا', has: true, surah: 'الأعراف: ٣٥' },
  { w: 'حَمَّالَةَ', has: true, surah: 'المسد: ٤' },
  { w: 'فَأَمَّا', has: true, surah: 'القارعة: ٦' },
  { w: 'لَمَّا', has: true, surah: 'الأنعام: ٥' },
  { w: 'جَمًّا', has: true, surah: 'الفجر: ٢٠' },
  { w: 'عَمَّا', has: true, surah: 'البقرة: ١٣٤' },
  { w: 'أَمَّا', has: true, surah: 'الأنعام: ١٤٣' },
  { w: 'أُمَّةٌ', has: true, surah: 'البقرة: ١٣٤' },
  { w: 'وَأَمَّا', has: true, surah: 'القارعة: ٨' },
  { w: 'وَلَمَّا', has: true, surah: 'البقرة: ٨٩' },
  { w: 'هَمَّ', has: true, surah: 'المائدة: ١١' },

  // كلمات قرآنية خالية من النون والميم المشددتين — ١٨ كلمة
  { w: 'أَنْعَمْتَ', has: false, surah: 'الفاتحة: ٧' },
  { w: 'نَعْبُدُ', has: false, surah: 'الفاتحة: ٥' },
  { w: 'نَصْرُ', has: false, surah: 'النصر: ١' },
  { w: 'نُورًا', has: false, surah: 'النساء: ١٧٤' },
  { w: 'سَمِيعٌ', has: false, surah: 'البقرة: ١٨١' },
  { w: 'الْقَمَرُ', has: false, surah: 'القمر: ١' },
  { w: 'عَمَلًا', has: false, surah: 'التوبة: ١٠٢' },
  { w: 'يَعْمَلُونَ', has: false, surah: 'البقرة: ٩٦' },
  { w: 'شَجَرَةِ', has: false, surah: 'طه: ١٢٠' },
  { w: 'الْكَوْثَرَ', has: false, surah: 'الكوثر: ١' },
  { w: 'وَالْقَلَمِ', has: false, surah: 'القلم: ١' },
  { w: 'سَلَامٌ', has: false, surah: 'القدر: ٥' },
  { w: 'لَمْ', has: false, surah: 'الإخلاص: ٣' },
  { w: 'أَنَا', has: false, surah: 'الكهف: ٣٤' },
  { w: 'جَمَعَ', has: false, surah: 'الهمزة: ٢' },
  { w: 'عَمَلَ', has: false, surah: 'آل عمران: ١٩٥' },
  { w: 'مَنْ', has: false, surah: 'غافر: ٤٠' },
  { w: 'نَارًا', has: false, surah: 'الليل: ١٤' },
];

export function tokenizeNoonMeem(text: string): LetterUnit[] {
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

  for (const unit of units) {
    if (unit.type === 'letter') {
      const isNoonOrMeem = unit.base === 'ن' || unit.base === 'م';
      const hasShaddah = unit.extra.includes('\u0651') || unit.base.includes('ّ');
      unit.isTarget = isNoonOrMeem && hasShaddah;
    }
  }

  return units;
}

export function getNoonMeemTargetTokenIndices(units: readonly LetterUnit[]): number[] {
  const indices: number[] = [];
  units.forEach((unit, idx) => {
    if (unit.type === 'letter' && unit.isTarget) {
      indices.push(idx);
    }
  });
  return indices;
}

function hasShaddahForBase(word: string, baseChar: 'ن' | 'م'): boolean {
  return tokenizeNoonMeem(word).some(
    (u) => u.type === 'letter' && u.isTarget && u.base === baseChar
  );
}

const NOON_MEEM_STAGE_QUOTAS: Record<
  WordsStageNumber,
  { noon: number; meem: number; distractors: number }
> = {
  1: { noon: 2, meem: 2, distractors: 2 }, // 6
  2: { noon: 2, meem: 2, distractors: 2 }, // 6
  3: { noon: 3, meem: 3, distractors: 2 }, // 8
};

/**
 * Builds a single stage (Stage 1: 6 words, Stage 2: 6 words, Stage 3: 8 words)
 * from the corresponding complexity tier, avoiding any words in `excludedWords`.
 */
export function buildNoonMeemWordsStage(
  stage: WordsStageNumber,
  excludedWords: ReadonlySet<string> = new Set(),
  bank: readonly WordBankItem[] = NOON_MEEM_WORD_BANK,
  rng: () => number = Math.random
): WordBankItem[] {
  const quota = NOON_MEEM_STAGE_QUOTAS[stage];
  const localExcluded = new Set(excludedWords);
  const chosen: WordBankItem[] = [];

  const noonPool = bank.filter((item) => item.has && hasShaddahForBase(item.w, 'ن'));
  const pickedNoon = pickFromComplexityTier(noonPool, stage, quota.noon, localExcluded, rng);
  for (const item of pickedNoon) {
    chosen.push(item);
    localExcluded.add(item.w);
  }

  const meemPool = bank.filter((item) => item.has && hasShaddahForBase(item.w, 'م'));
  const pickedMeem = pickFromComplexityTier(meemPool, stage, quota.meem, localExcluded, rng);
  for (const item of pickedMeem) {
    chosen.push(item);
    localExcluded.add(item.w);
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

/**
 * Splits the 20-example word extraction session into 3 progressive stages (6 / 6 / 8)
 * with zero overlap across stages and balanced نّ / مّ / distractor coverage.
 */
export function buildNoonMeemWordsStages(
  bank: readonly WordBankItem[] = NOON_MEEM_WORD_BANK,
  rng: () => number = Math.random
): Record<WordsStageNumber, WordBankItem[]> {
  const usedWords = new Set<string>();
  const stage1 = buildNoonMeemWordsStage(1, usedWords, bank, rng);
  stage1.forEach((item) => usedWords.add(item.w));

  const stage2 = buildNoonMeemWordsStage(2, usedWords, bank, rng);
  stage2.forEach((item) => usedWords.add(item.w));

  const stage3 = buildNoonMeemWordsStage(3, usedWords, bank, rng);

  return { 1: stage1, 2: stage2, 3: stage3 };
}

/**
 * Builds a unified 10-example progressive extraction round for النون والميم المشددتين:
 * 7 target words (3–4 نّ and 3–4 مّ) + 3 distractor words, ordered from easiest to hardest.
 */
export function buildNoonMeemUnifiedRound(
  bank: readonly WordBankItem[] = NOON_MEEM_WORD_BANK,
  rng: () => number = Math.random
): WordBankItem[] {
  const noonGetsFour = rng() < 0.5;
  const quotas: Record<'ن' | 'م', number> = {
    ن: noonGetsFour ? 4 : 3,
    م: noonGetsFour ? 3 : 4,
  };
  const localExcluded = new Set<string>();
  const chosenTargets: WordBankItem[] = [];

  for (const baseChar of ['ن', 'م'] as const) {
    const pool = bank.filter((item) => item.has && hasShaddahForBase(item.w, baseChar));
    const totalNeeded = quotas[baseChar];
    const tiers: WordsStageNumber[] =
      totalNeeded === 4 ? [1, 2, 3, 1] : [1, 2, 3];

    tiers.forEach((tier) => {
      const picked = pickFromComplexityTier(pool, tier, 1, localExcluded, rng);
      picked.forEach((item) => {
        chosenTargets.push(item);
        localExcluded.add(item.w);
      });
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

/**
 * Builds a 20-example sequential session by default: 14 target words (7 each for نّ and مّ)
 * plus 6 distractor words without Noon/Meem Mushaddadah, shuffled in random order.
 */
export function buildNoonMeemWordsSession(
  bank: readonly WordBankItem[] = NOON_MEEM_WORD_BANK,
  targetsPerLetter = NOON_MEEM_SESSION_TARGETS_PER_LETTER,
  distractorCount = NOON_MEEM_SESSION_DISTRACTORS,
  rng: () => number = Math.random
): WordBankItem[] {
  const chosenTargets: WordBankItem[] = [];

  for (const baseChar of ['ن', 'م'] as const) {
    const matching = shuffleItems(
      bank.filter(
        (item) => item.has && hasShaddahForBase(item.w, baseChar) && !chosenTargets.includes(item)
      ),
      rng
    );
    chosenTargets.push(...matching.slice(0, targetsPerLetter));
  }

  const distractors = shuffleItems(
    bank.filter((item) => !item.has),
    rng
  ).slice(0, distractorCount);

  return shuffleItems([...chosenTargets, ...distractors], rng);
}

export interface NoonMeemAudioPairDefinition {
  pairId: string;
  targetLetter: 'نّ' | 'مّ';
  contrastLetter: 'ن' | 'م';
  targetWord: string;
  targetSurah: string;
  contrastWord: string;
  contrastSurah: string;
}

export interface NoonMeemAudioQuizItem {
  id: string;
  pairId: string;
  targetLetter: 'نّ' | 'مّ';
  contrastLetter: 'ن' | 'م';
  spokenWord: string;
  spokenSurah: string;
  contrastWord: string;
  contrastSurah: string;
  spokenHasTarget: boolean;
  options: [
    { word: string; surah: string; hasTarget: boolean },
    { word: string; surah: string; hasTarget: boolean },
  ];
}

/**
 * أزواج قرآنية متقابلة في الغنة والشدة لاختبار التمييز السمعي في درس النون والميم المشددتين.
 * جميع الكلمات مسجّلة ومطابقة لخريطة الصوت المنفرد في NOON_MEEM_HUSARY_AUDIO_MAP.
 */
export const NOON_MEEM_AUDIO_PAIRS: readonly NoonMeemAudioPairDefinition[] = [
  {
    pairId: 'noon-anna',
    targetLetter: 'نّ',
    contrastLetter: 'ن',
    targetWord: 'أَنَّا',
    targetSurah: 'عبس: ٢٥',
    contrastWord: 'أَنَا',
    contrastSurah: 'الكهف: ٣٤',
  },
  {
    pairId: 'noon-manna',
    targetLetter: 'نّ',
    contrastLetter: 'ن',
    targetWord: 'مَنَّ',
    targetSurah: 'آل عمران: ١٦٤',
    contrastWord: 'مَنْ',
    contrastSurah: 'غافر: ٤٠',
  },
  {
    pairId: 'noon-annara',
    targetLetter: 'نّ',
    contrastLetter: 'ن',
    targetWord: 'النَّارَ',
    targetSurah: 'آل عمران: ١٣١',
    contrastWord: 'نَارًا',
    contrastSurah: 'الليل: ١٤',
  },
  {
    pairId: 'meem-amma',
    targetLetter: 'مّ',
    contrastLetter: 'م',
    targetWord: 'عَمَّ',
    targetSurah: 'النبإ: ١',
    contrastWord: 'عَمَلَ',
    contrastSurah: 'آل عمران: ١٩٥',
  },
  {
    pairId: 'meem-jamma',
    targetLetter: 'مّ',
    contrastLetter: 'م',
    targetWord: 'جَمًّا',
    targetSurah: 'الفجر: ٢٠',
    contrastWord: 'جَمَعَ',
    contrastSurah: 'الهمزة: ٢',
  },
  {
    pairId: 'meem-lamma',
    targetLetter: 'مّ',
    contrastLetter: 'م',
    targetWord: 'لَمَّا',
    targetSurah: 'الأنعام: ٥',
    contrastWord: 'لَمْ',
    contrastSurah: 'الإخلاص: ٣',
  },
];

function makeNoonMeemAudioItem(
  pair: NoonMeemAudioPairDefinition,
  spokenHasTarget: boolean,
  rng: () => number
): NoonMeemAudioQuizItem {
  const targetOpt = { word: pair.targetWord, surah: pair.targetSurah, hasTarget: true };
  const contrastOpt = { word: pair.contrastWord, surah: pair.contrastSurah, hasTarget: false };
  const flip = rng() >= 0.5;
  const options: NoonMeemAudioQuizItem['options'] = flip
    ? [contrastOpt, targetOpt]
    : [targetOpt, contrastOpt];

  if (spokenHasTarget) {
    return {
      id: `${pair.pairId}:target`,
      pairId: pair.pairId,
      targetLetter: pair.targetLetter,
      contrastLetter: pair.contrastLetter,
      spokenWord: pair.targetWord,
      spokenSurah: pair.targetSurah,
      contrastWord: pair.contrastWord,
      contrastSurah: pair.contrastSurah,
      spokenHasTarget: true,
      options,
    };
  }

  return {
    id: `${pair.pairId}:contrast`,
    pairId: pair.pairId,
    targetLetter: pair.targetLetter,
    contrastLetter: pair.contrastLetter,
    spokenWord: pair.contrastWord,
    spokenSurah: pair.contrastSurah,
    contrastWord: pair.targetWord,
    contrastSurah: pair.targetSurah,
    spokenHasTarget: false,
    options,
  };
}

/**
 * Builds 3 progressive 4-question auditory discrimination stages (12 questions total).
 * Each stage covers 4 distinct minimal pairs (2 نّ/ن, 2 مّ/م; 2 spoken targets, 2 spoken contrasts).
 */
export function buildNoonMeemAudioStages(
  pairs: readonly NoonMeemAudioPairDefinition[] = NOON_MEEM_AUDIO_PAIRS,
  rng: () => number = Math.random
): Record<WordsStageNumber, NoonMeemAudioQuizItem[]> {
  const byId = new Map(pairs.map((p) => [p.pairId, p]));
  const hasDefaultPairs =
    byId.has('noon-anna') &&
    byId.has('noon-manna') &&
    byId.has('noon-annara') &&
    byId.has('meem-amma') &&
    byId.has('meem-jamma') &&
    byId.has('meem-lamma');

  if (!hasDefaultPairs) {
    const flat = buildNoonMeemAudioQuizSession(pairs, rng);
    return {
      1: flat.slice(0, 4),
      2: flat.slice(4, 8),
      3: flat.slice(8, 12),
    };
  }

  const stageSpecs: Record<WordsStageNumber, Array<[string, boolean]>> = {
    1: [
      ['noon-anna', true],
      ['meem-amma', true],
      ['noon-manna', false],
      ['meem-lamma', false],
    ],
    2: [
      ['noon-annara', true],
      ['meem-lamma', true],
      ['noon-anna', false],
      ['meem-jamma', false],
    ],
    3: [
      ['noon-manna', true],
      ['meem-jamma', true],
      ['noon-annara', false],
      ['meem-amma', false],
    ],
  };

  return {
    1: shuffleItems(
      stageSpecs[1].map(([id, isTarget]) => makeNoonMeemAudioItem(byId.get(id)!, isTarget, rng)),
      rng
    ),
    2: shuffleItems(
      stageSpecs[2].map(([id, isTarget]) => makeNoonMeemAudioItem(byId.get(id)!, isTarget, rng)),
      rng
    ),
    3: shuffleItems(
      stageSpecs[3].map(([id, isTarget]) => makeNoonMeemAudioItem(byId.get(id)!, isTarget, rng)),
      rng
    ),
  };
}

/**
 * Builds a 12-question auditory discrimination session covering all 6 minimal pairs
 * in both directions (6 Noon/Meem Mushaddadah words + 6 non-shaddah contrast words),
 * shuffling options and avoiding back-to-back questions from the same minimal pair.
 */
export function buildNoonMeemAudioQuizSession(
  pairs: readonly NoonMeemAudioPairDefinition[] = NOON_MEEM_AUDIO_PAIRS,
  rng: () => number = Math.random
): NoonMeemAudioQuizItem[] {
  const rawItems: NoonMeemAudioQuizItem[] = [];

  for (const pair of pairs) {
    rawItems.push(makeNoonMeemAudioItem(pair, true, rng));
    rawItems.push(makeNoonMeemAudioItem(pair, false, rng));
  }

  const shuffled = shuffleItems(rawItems, rng);
  for (let i = 1; i < shuffled.length; i++) {
    if (shuffled[i].pairId === shuffled[i - 1].pairId) {
      const swapIdx = shuffled.findIndex(
        (candidate, idx) =>
          idx > i &&
          candidate.pairId !== shuffled[i - 1].pairId &&
          (idx + 1 >= shuffled.length || candidate.pairId !== shuffled[idx + 1].pairId)
      );
      if (swapIdx !== -1) {
        [shuffled[i], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[i]];
      }
    }
  }

  return shuffled;
}

/**
 * Builds a balanced 8-question unified auditory discrimination round for النون والميم المشددتين:
 * 4 نّ/ن + 4 مّ/م (4 spoken targets + 4 spoken contrasts), avoiding back-to-back identical pairs.
 */
export function buildNoonMeemUnifiedAudioRound(
  pairs: readonly NoonMeemAudioPairDefinition[] = NOON_MEEM_AUDIO_PAIRS,
  rng: () => number = Math.random
): NoonMeemAudioQuizItem[] {
  const noonPairs = shuffleItems(
    pairs.filter((p) => p.targetLetter === 'نّ'),
    rng
  );
  const meemPairs = shuffleItems(
    pairs.filter((p) => p.targetLetter === 'مّ'),
    rng
  );

  if (noonPairs.length < 3 || meemPairs.length < 3) {
    return buildNoonMeemAudioQuizSession(pairs, rng).slice(0, 8);
  }

  const chosen: NoonMeemAudioQuizItem[] = [
    makeNoonMeemAudioItem(noonPairs[0], true, rng),
    makeNoonMeemAudioItem(noonPairs[1], true, rng),
    makeNoonMeemAudioItem(noonPairs[2], false, rng),
    makeNoonMeemAudioItem(noonPairs[0], false, rng),
    makeNoonMeemAudioItem(meemPairs[0], true, rng),
    makeNoonMeemAudioItem(meemPairs[1], true, rng),
    makeNoonMeemAudioItem(meemPairs[2], false, rng),
    makeNoonMeemAudioItem(meemPairs[0], false, rng),
  ];

  const shuffled = shuffleItems(chosen, rng);
  for (let i = 1; i < shuffled.length; i++) {
    if (shuffled[i].pairId === shuffled[i - 1].pairId) {
      const swapIdx = shuffled.findIndex(
        (candidate, idx) =>
          idx > i &&
          candidate.pairId !== shuffled[i - 1].pairId &&
          (idx + 1 >= shuffled.length || candidate.pairId !== shuffled[idx + 1].pairId)
      );
      if (swapIdx !== -1) {
        [shuffled[i], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[i]];
      }
    }
  }

  return shuffled;
}
