import { TAJWEED_QURAN_ONLY_POLICY } from '../data/tajweedContentPolicy';

export const LATHAWIYA_TARGETS = ['ث', 'ذ', 'ظ'] as const;

export const DIACRITIC_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640]/;

export const LATHAWIYA_SESSION_TARGETS_PER_LETTER = 5;
export const LATHAWIYA_SESSION_DISTRACTORS = 5;
export const LATHAWIYA_SESSION_SIZE =
  LATHAWIYA_SESSION_TARGETS_PER_LETTER * LATHAWIYA_TARGETS.length +
  LATHAWIYA_SESSION_DISTRACTORS; // 20 مثالاً قرآنياً في كل جلسة

export interface WordBankItem {
  w: string;
  has: boolean;
  /** مرجع الكلمة من القرآن الكريم (الالتزام بقاعدة TAJWEED_QURAN_ONLY_POLICY) */
  surah: string;
}

export interface LetterUnit {
  type: 'letter' | 'space';
  base: string;
  extra: string;
  isTarget: boolean;
}

/**
 * بنك كلمات درس الحروف اللثوية:
 * جميع الكلمات التالية مأخوذة حصرياً من القرآن الكريم وفق TAJWEED_QURAN_ONLY_POLICY.
 */
export const LATHAWIYA_WORD_BANK: WordBankItem[] = [
  // كلمات قرآنية بحرف الثاء (ث) — ١٦ كلمة
  { w: 'مَثَلُ', has: true, surah: 'البقرة: ٢٦١' },
  { w: 'كَثِيرًا', has: true, surah: 'البقرة: ٢٦' },
  { w: 'بَثَّ', has: true, surah: 'البقرة: ١٦٤' },
  { w: 'ثَلَاثَةٍ', has: true, surah: 'المجادلة: ٧' },
  { w: 'حَدِيثُ', has: true, surah: 'الغاشية: ١' },
  { w: 'ثَابِتٌ', has: true, surah: 'إبراهيم: ٢٤' },
  { w: 'أَثْقَالَهَا', has: true, surah: 'الزلزلة: ٢' },
  { w: 'الْغَيْثَ', has: true, surah: 'الشورى: ٢٨' },
  { w: 'الْكَوْثَرَ', has: true, surah: 'الكوثر: ١' },
  { w: 'التَّكَاثُرُ', has: true, surah: 'التكاثر: ١' },
  { w: 'الْمَبْثُوثِ', has: true, surah: 'القارعة: ٤' },
  { w: 'ثَمَرَاتٍ', has: true, surah: 'فصلت: ٤٧' },
  { w: 'ثَقُلَتْ', has: true, surah: 'القارعة: ٦' },
  { w: 'مَثْوَاهُ', has: true, surah: 'يوسف: ٢١' },
  { w: 'يَبْعَثُ', has: true, surah: 'الحج: ٧' },
  { w: 'ثِيَابًا', has: true, surah: 'الكهف: ٣١' },

  // كلمات قرآنية بحرف الذال (ذ) — ١٦ كلمة
  { w: 'ذَهَبَ', has: true, surah: 'هود: ٧٤' },
  { w: 'عَذَابٌ', has: true, surah: 'البقرة: ٧' },
  { w: 'أَخَذَ', has: true, surah: 'آل عمران: ٨١' },
  { w: 'ذِكْرٌ', has: true, surah: 'الأنبياء: ٥٠' },
  { w: 'ذَرْعًا', has: true, surah: 'هود: ٧٧' },
  { w: 'وَتُذِلُّ', has: true, surah: 'آل عمران: ٢٦' },
  { w: 'لَذَّةٍ', has: true, surah: 'محمد: ١٥' },
  { w: 'ذَرَّةٍ', has: true, surah: 'الزلزلة: ٧' },
  { w: 'ذُرِّيَّةً', has: true, surah: 'آل عمران: ٣٨' },
  { w: 'يَذْكُرُونَ', has: true, surah: 'آل عمران: ١٩١' },
  { w: 'يُكَذِّبُونَ', has: true, surah: 'المطففين: ١١' },
  { w: 'ذِي', has: true, surah: 'التكوير: ٢٠' },
  { w: 'الَّذِي', has: true, surah: 'الناس: ٥' },
  { w: 'يُعَذِّبُ', has: true, surah: 'المائدة: ٤٠' },
  { w: 'تَذْكِرَةً', has: true, surah: 'طه: ٣' },
  { w: 'إِذَا', has: true, surah: 'الفلق: ٣' },

  // كلمات قرآنية بحرف الظاء (ظ) — ١٦ كلمة
  { w: 'عَظِيمٌ', has: true, surah: 'البقرة: ٧' },
  { w: 'ظَلَّ', has: true, surah: 'النحل: ٥٨' },
  { w: 'نَاظِرَةٌ', has: true, surah: 'القيامة: ٢٣' },
  { w: 'حَفِيظٌ', has: true, surah: 'سبأ: ٢١' },
  { w: 'ظِلٍّ', has: true, surah: 'المرسلات: ٣٠' },
  { w: 'ظُلُمَاتٍ', has: true, surah: 'البقرة: ١٧' },
  { w: 'نَظَرَ', has: true, surah: 'المدثر: ٢١' },
  { w: 'يَنظُرُونَ', has: true, surah: 'الغاشية: ١٧' },
  { w: 'ظَالِمِينَ', has: true, surah: 'القلم: ٢٩' },
  { w: 'كَظِيمٌ', has: true, surah: 'النحل: ٥٨' },
  { w: 'ظَهْرَكَ', has: true, surah: 'الشرح: ٣' },
  { w: 'حَافِظِينَ', has: true, surah: 'الأنبياء: ٨٢' },
  { w: 'مَوْعِظَةٌ', has: true, surah: 'يونس: ٥٧' },
  { w: 'مَحْفُوظٍ', has: true, surah: 'البروج: ٢٢' },
  { w: 'ظَاهِرَةً', has: true, surah: 'لقمان: ٢٠' },
  { w: 'يُحَافِظُونَ', has: true, surah: 'المعارج: ٣٤' },

  // كلمات قرآنية خالية من الحروف اللثوية — ١٦ كلمة
  { w: 'أَمَرَ', has: false, surah: 'البقرة: ٢٧' },
  { w: 'سَأَلَ', has: false, surah: 'المعارج: ١' },
  { w: 'بَطْشَ', has: false, surah: 'البروج: ١٢' },
  { w: 'خَلَقَ', has: false, surah: 'العلق: ٢' },
  { w: 'كَتَبَ', has: false, surah: 'الأنعام: ١٢' },
  { w: 'سَلَامٌ', has: false, surah: 'القدر: ٥' },
  { w: 'كِتَابٌ', has: false, surah: 'الأنعام: ٩٢' },
  { w: 'الْقَمَرُ', has: false, surah: 'القمر: ١' },
  { w: 'عِلْمًا', has: false, surah: 'طه: ١١٤' },
  { w: 'حَكِيمٌ', has: false, surah: 'الحجر: ٢٥' },
  { w: 'بَسًّا', has: false, surah: 'الواقعة: ٥' },
  { w: 'زَرْعًا', has: false, surah: 'السجدة: ٢٧' },
  { w: 'ضَلَّ', has: false, surah: 'البقرة: ١٠٨' },
  { w: 'نَاضِرَةٌ', has: false, surah: 'القيامة: ٢٢' },
  { w: 'مَسَّهُ', has: false, surah: 'المعارج: ٢٠' },
  { w: 'صِرَاطٍ', has: false, surah: 'الشورى: ٥٢' },
];

export { TAJWEED_QURAN_ONLY_POLICY };

export function tokenizeLathawiya(text: string): LetterUnit[] {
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
      isTarget: (LATHAWIYA_TARGETS as readonly string[]).includes(ch),
    });
  }
  return units;
}

export function shuffleItems<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Builds an 8-card word round containing exactly 3 target words (one each for ث, ذ, ظ)
 * and 5 non-target distractor words, shuffled for the 4x2 word challenge grid.
 */
export function buildWordsRound(
  bank: readonly WordBankItem[] = LATHAWIYA_WORD_BANK,
  distractorCount = 5,
  rng: () => number = Math.random
): WordBankItem[] {
  const chosenTargets: WordBankItem[] = [];

  for (const targetLetter of LATHAWIYA_TARGETS) {
    const matching = bank.filter(
      (item) => item.has && item.w.includes(targetLetter) && !chosenTargets.includes(item)
    );
    if (matching.length > 0) {
      const picked = shuffleItems(matching, rng)[0];
      chosenTargets.push(picked);
    }
  }

  const distractors = shuffleItems(
    bank.filter((item) => !item.has),
    rng
  ).slice(0, distractorCount);

  return shuffleItems([...chosenTargets, ...distractors], rng);
}

export function getTargetTokenIndices(units: readonly LetterUnit[]): number[] {
  const indices: number[] = [];
  units.forEach((unit, idx) => {
    if (unit.type === 'letter' && unit.isTarget) {
      indices.push(idx);
    }
  });
  return indices;
}

export type WordsStageNumber = 1 | 2 | 3;

export const WORDS_STAGE_ORDER: readonly WordsStageNumber[] = [1, 2, 3];

export interface WordsStageMeta {
  stage: WordsStageNumber;
  arabicNumeral: '١' | '٢' | '٣';
  title: string;
  badge: string;
  extractCount: number;
  audioCount: number;
}

export const WORDS_STAGE_META: Record<WordsStageNumber, WordsStageMeta> = {
  1: {
    stage: 1,
    arabicNumeral: '١',
    title: 'المرحلة ١',
    badge: 'التأسيس',
    extractCount: 6,
    audioCount: 4,
  },
  2: {
    stage: 2,
    arabicNumeral: '٢',
    title: 'المرحلة ٢',
    badge: 'التثبيت',
    extractCount: 6,
    audioCount: 4,
  },
  3: {
    stage: 3,
    arabicNumeral: '٣',
    title: 'المرحلة ٣',
    badge: 'الإتقان',
    extractCount: 8,
    audioCount: 4,
  },
};

export function getWordComplexityScore(word: string): number {
  let baseCount = 0;
  let diacriticCount = 0;
  let hasShaddah = false;
  for (const ch of word) {
    if (ch === ' ') continue;
    if (DIACRITIC_RE.test(ch)) {
      diacriticCount += 1;
      if (ch === '\u0651') hasShaddah = true;
    } else {
      baseCount += 1;
    }
  }
  const hasAlPrefix = word.startsWith('ال') || word.startsWith('وَال');
  return baseCount * 10 + (hasShaddah ? 7 : 0) + (hasAlPrefix ? 5 : 0) + diacriticCount * 0.25;
}

export function pickFromComplexityTier(
  items: readonly WordBankItem[],
  stage: WordsStageNumber,
  count: number,
  excludedWords: ReadonlySet<string>,
  rng: () => number
): WordBankItem[] {
  const available = items.filter((item) => !excludedWords.has(item.w));
  if (available.length <= count) {
    return shuffleItems(available, rng);
  }

  const sorted = available.slice().sort((a, b) => {
    const diff = getWordComplexityScore(a.w) - getWordComplexityScore(b.w);
    return diff !== 0 ? diff : rng() - 0.5;
  });

  const n = sorted.length;
  const split1 = Math.max(1, Math.floor(n / 3));
  const split2 = Math.max(split1 + 1, Math.floor((n * 2) / 3));

  const tierSlice =
    stage === 1
      ? sorted.slice(0, split1)
      : stage === 2
      ? sorted.slice(split1, split2)
      : sorted.slice(split2);

  const picked = shuffleItems(tierSlice, rng).slice(0, count);
  if (picked.length < count) {
    const pickedWords = new Set(picked.map((p) => p.w));
    const fallbackPool = sorted.filter((item) => !pickedWords.has(item.w));
    picked.push(...shuffleItems(fallbackPool, rng).slice(0, count - picked.length));
  }
  return picked;
}

const LATHAWIYA_STAGE_QUOTAS: Record<
  WordsStageNumber,
  { targets: Record<(typeof LATHAWIYA_TARGETS)[number], number>; distractors: number }
> = {
  1: { targets: { ث: 1, ذ: 1, ظ: 2 }, distractors: 2 }, // 6
  2: { targets: { ث: 2, ذ: 2, ظ: 1 }, distractors: 1 }, // 6
  3: { targets: { ث: 2, ذ: 2, ظ: 2 }, distractors: 2 }, // 8
};

/**
 * Builds a single stage (Stage 1: 6 words, Stage 2: 6 words, Stage 3: 8 words)
 * from the corresponding complexity tier, avoiding any words in `excludedWords`.
 */
export function buildLathawiyaWordsStage(
  stage: WordsStageNumber,
  excludedWords: ReadonlySet<string> = new Set(),
  bank: readonly WordBankItem[] = LATHAWIYA_WORD_BANK,
  rng: () => number = Math.random
): WordBankItem[] {
  const quota = LATHAWIYA_STAGE_QUOTAS[stage];
  const chosen: WordBankItem[] = [];
  const localExcluded = new Set(excludedWords);

  for (const letter of LATHAWIYA_TARGETS) {
    const pool = bank.filter((item) => item.has && item.w.includes(letter));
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

/**
 * Splits the 20-example word extraction session into 3 progressive stages (6 / 6 / 8)
 * with zero overlap across stages and balanced target/distractor coverage.
 */
export function buildLathawiyaWordsStages(
  bank: readonly WordBankItem[] = LATHAWIYA_WORD_BANK,
  rng: () => number = Math.random
): Record<WordsStageNumber, WordBankItem[]> {
  const usedWords = new Set<string>();
  const stage1 = buildLathawiyaWordsStage(1, usedWords, bank, rng);
  stage1.forEach((item) => usedWords.add(item.w));

  const stage2 = buildLathawiyaWordsStage(2, usedWords, bank, rng);
  stage2.forEach((item) => usedWords.add(item.w));

  const stage3 = buildLathawiyaWordsStage(3, usedWords, bank, rng);

  return { 1: stage1, 2: stage2, 3: stage3 };
}

/**
 * Arranges 7 target words + 3 distractors into a single 10-item progressive round:
 * - Examples 1–3: easiest short targets (warm-up)
 * - Examples 4–7: medium targets + 1–2 distractors
 * - Examples 8–10: longer/challenging targets + remaining distractors
 */
export function arrangeProgressiveUnifiedRound(
  targets: readonly WordBankItem[],
  distractors: readonly WordBankItem[],
  rng: () => number = Math.random
): WordBankItem[] {
  const sortedTargets = targets.slice().sort((a, b) => {
    const diff = getWordComplexityScore(a.w) - getWordComplexityScore(b.w);
    return diff !== 0 ? diff : rng() - 0.5;
  });
  const sortedDistractors = distractors.slice().sort((a, b) => {
    const diff = getWordComplexityScore(a.w) - getWordComplexityScore(b.w);
    return diff !== 0 ? diff : rng() - 0.5;
  });

  const easyTargets = shuffleItems(sortedTargets.slice(0, 3), rng);
  const mediumTargets = shuffleItems(sortedTargets.slice(3, 5), rng);
  const hardTargets = shuffleItems(sortedTargets.slice(5), rng);

  const midDistractors = sortedDistractors.slice(0, 2);
  const hardDistractors = sortedDistractors.slice(2);

  // Interleave distractors gently inside middle & late bands so none are adjacent
  const midBand: WordBankItem[] = [];
  if (mediumTargets[0]) midBand.push(mediumTargets[0]);
  if (midDistractors[0]) midBand.push(midDistractors[0]);
  if (mediumTargets[1]) midBand.push(mediumTargets[1]);
  if (midDistractors[1]) midBand.push(midDistractors[1]);

  const lateBand: WordBankItem[] = [];
  if (hardTargets[0]) lateBand.push(hardTargets[0]);
  if (hardDistractors[0]) lateBand.push(hardDistractors[0]);
  for (let i = 1; i < hardTargets.length; i++) {
    lateBand.push(hardTargets[i]);
  }
  for (let i = 1; i < hardDistractors.length; i++) {
    lateBand.push(hardDistractors[i]);
  }

  return [...easyTargets, ...midBand, ...lateBand];
}

/**
 * Builds a unified 10-example progressive extraction round for الحروف اللثوية:
 * 7 target words (at least 2 each of ث, ذ, ظ) + 3 distractor words, ordered from easiest to hardest.
 */
export function buildLathawiyaUnifiedRound(
  bank: readonly WordBankItem[] = LATHAWIYA_WORD_BANK,
  rng: () => number = Math.random
): WordBankItem[] {
  const extraLetter = shuffleItems(LATHAWIYA_TARGETS, rng)[0];
  const localExcluded = new Set<string>();
  const chosenTargets: WordBankItem[] = [];

  for (const letter of LATHAWIYA_TARGETS) {
    const count = letter === extraLetter ? 3 : 2;
    const pool = bank.filter((item) => item.has && item.w.includes(letter));
    const easyPick = pickFromComplexityTier(pool, 1, 1, localExcluded, rng);
    easyPick.forEach((item) => {
      chosenTargets.push(item);
      localExcluded.add(item.w);
    });

    const upperTier: WordsStageNumber = rng() < 0.5 ? 2 : 3;
    const secondPick = pickFromComplexityTier(pool, upperTier, 1, localExcluded, rng);
    secondPick.forEach((item) => {
      chosenTargets.push(item);
      localExcluded.add(item.w);
    });

    if (count === 3) {
      const thirdTier: WordsStageNumber = upperTier === 2 ? 3 : 2;
      const thirdPick = pickFromComplexityTier(pool, thirdTier, 1, localExcluded, rng);
      thirdPick.forEach((item) => {
        chosenTargets.push(item);
        localExcluded.add(item.w);
      });
    }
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
 * Builds a 20-example sequential session by default: 15 target words (5 each for ث, ذ, ظ)
 * plus 5 distractor words without Lathawiya letters, shuffled in random order.
 */
export function buildSequentialWordsSession(
  bank: readonly WordBankItem[] = LATHAWIYA_WORD_BANK,
  targetsPerLetter = LATHAWIYA_SESSION_TARGETS_PER_LETTER,
  distractorCount = LATHAWIYA_SESSION_DISTRACTORS,
  rng: () => number = Math.random
): WordBankItem[] {
  const chosenTargets: WordBankItem[] = [];

  for (const targetLetter of LATHAWIYA_TARGETS) {
    const matching = shuffleItems(
      bank.filter(
        (item) => item.has && item.w.includes(targetLetter) && !chosenTargets.includes(item)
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

export interface LathawiyaAudioPairDefinition {
  pairId: string;
  targetLetter: 'ث' | 'ذ' | 'ظ';
  contrastLetter: 'س' | 'ز' | 'ض';
  targetWord: string;
  targetSurah: string;
  contrastWord: string;
  contrastSurah: string;
}

export interface LathawiyaAudioQuizItem {
  id: string;
  pairId: string;
  targetLetter: 'ث' | 'ذ' | 'ظ';
  contrastLetter: 'س' | 'ز' | 'ض';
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
 * أزواج قرآنية متقابلة في المخرج والصوت لاختبار التمييز السمعي في درس الحروف اللثوية.
 * جميع الكلمات مسجّلة ومطابقة لخريطة الصوت المنفرد في LATHAWIYA_HUSARY_AUDIO_MAP.
 */
export const LATHAWIYA_AUDIO_PAIRS: readonly LathawiyaAudioPairDefinition[] = [
  {
    pairId: 'tha-baththa',
    targetLetter: 'ث',
    contrastLetter: 'س',
    targetWord: 'بَثَّ',
    targetSurah: 'الشورى: ٢٩',
    contrastWord: 'بَسًّا',
    contrastSurah: 'الواقعة: ٥',
  },
  {
    pairId: 'tha-mathalu',
    targetLetter: 'ث',
    contrastLetter: 'س',
    targetWord: 'مَثَلُ',
    targetSurah: 'البقرة: ٢٦١',
    contrastWord: 'مَسَّهُ',
    contrastSurah: 'المعارج: ٢٠',
  },
  {
    pairId: 'thal-dharan',
    targetLetter: 'ذ',
    contrastLetter: 'ز',
    targetWord: 'ذَرْعًا',
    targetSurah: 'هود: ٧٧',
    contrastWord: 'زَرْعًا',
    contrastSurah: 'السجدة: ٢٧',
  },
  {
    pairId: 'thal-tadharu',
    targetLetter: 'ذ',
    contrastLetter: 'ز',
    targetWord: 'تَذَرُ',
    targetSurah: 'المدثر: ٢٨',
    contrastWord: 'تَزِرُ',
    contrastSurah: 'الأنعام: ١٦٤',
  },
  {
    pairId: 'zha-zhalla',
    targetLetter: 'ظ',
    contrastLetter: 'ض',
    targetWord: 'ظَلَّ',
    targetSurah: 'النحل: ٥٨',
    contrastWord: 'ضَلَّ',
    contrastSurah: 'البقرة: ١٠٨',
  },
  {
    pairId: 'zha-nazirah',
    targetLetter: 'ظ',
    contrastLetter: 'ض',
    targetWord: 'نَاظِرَةٌ',
    targetSurah: 'القيامة: ٢٣',
    contrastWord: 'نَاضِرَةٌ',
    contrastSurah: 'القيامة: ٢٢',
  },
];

function makeLathawiyaAudioItem(
  pair: LathawiyaAudioPairDefinition,
  spokenHasTarget: boolean,
  rng: () => number
): LathawiyaAudioQuizItem {
  const targetOpt = { word: pair.targetWord, surah: pair.targetSurah, hasTarget: true };
  const contrastOpt = { word: pair.contrastWord, surah: pair.contrastSurah, hasTarget: false };
  const flip = rng() >= 0.5;
  const options: LathawiyaAudioQuizItem['options'] = flip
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
 * Each stage covers 4 distinct minimal pairs (2 spoken targets, 2 spoken contrasts),
 * ensuring every stage tests all 3 letter pairs (ث/س, ذ/ز, ظ/ض) and all 12 items are covered.
 */
export function buildAudioQuizStages(
  pairs: readonly LathawiyaAudioPairDefinition[] = LATHAWIYA_AUDIO_PAIRS,
  rng: () => number = Math.random
): Record<WordsStageNumber, LathawiyaAudioQuizItem[]> {
  const byId = new Map(pairs.map((p) => [p.pairId, p]));
  const hasDefaultPairs =
    byId.has('tha-baththa') &&
    byId.has('tha-mathalu') &&
    byId.has('thal-tadharu') &&
    byId.has('thal-dharan') &&
    byId.has('zha-zhalla') &&
    byId.has('zha-nazirah');

  if (!hasDefaultPairs) {
    const flat = buildAudioQuizSession(pairs, rng);
    return {
      1: flat.slice(0, 4),
      2: flat.slice(4, 8),
      3: flat.slice(8, 12),
    };
  }

  const stageSpecs: Record<WordsStageNumber, Array<[string, boolean]>> = {
    1: [
      ['tha-baththa', true],
      ['zha-zhalla', true],
      ['thal-tadharu', false],
      ['tha-mathalu', false],
    ],
    2: [
      ['tha-mathalu', true],
      ['thal-dharan', true],
      ['zha-zhalla', false],
      ['zha-nazirah', false],
    ],
    3: [
      ['thal-tadharu', true],
      ['zha-nazirah', true],
      ['tha-baththa', false],
      ['thal-dharan', false],
    ],
  };

  return {
    1: shuffleItems(
      stageSpecs[1].map(([id, isTarget]) => makeLathawiyaAudioItem(byId.get(id)!, isTarget, rng)),
      rng
    ),
    2: shuffleItems(
      stageSpecs[2].map(([id, isTarget]) => makeLathawiyaAudioItem(byId.get(id)!, isTarget, rng)),
      rng
    ),
    3: shuffleItems(
      stageSpecs[3].map(([id, isTarget]) => makeLathawiyaAudioItem(byId.get(id)!, isTarget, rng)),
      rng
    ),
  };
}

function separateAdjacentPairIds<T extends { pairId: string }>(items: T[]): T[] {
  const result = items.slice();
  for (let i = 1; i < result.length; i++) {
    if (result[i].pairId === result[i - 1].pairId) {
      const swapIdx = result.findIndex(
        (candidate, idx) =>
          idx > i &&
          candidate.pairId !== result[i - 1].pairId &&
          (idx + 1 >= result.length || candidate.pairId !== result[idx + 1].pairId)
      );
      if (swapIdx !== -1) {
        [result[i], result[swapIdx]] = [result[swapIdx], result[i]];
      }
    }
  }
  return result;
}

/**
 * Builds a balanced 8-question unified auditory discrimination round
 * (4 spoken target words + 4 spoken contrast words covering ث/س, ذ/ز, ظ/ض).
 */
export function buildLathawiyaUnifiedAudioRound(
  pairs: readonly LathawiyaAudioPairDefinition[] = LATHAWIYA_AUDIO_PAIRS,
  rng: () => number = Math.random
): LathawiyaAudioQuizItem[] {
  const groups = LATHAWIYA_TARGETS.map((letter) =>
    shuffleItems(
      pairs.filter((p) => p.targetLetter === letter),
      rng
    )
  );

  if (groups.some((g) => g.length < 2)) {
    return buildAudioQuizSession(pairs, rng).slice(0, 8);
  }

  const chosen: LathawiyaAudioQuizItem[] = [];
  // For every letter group: 1 pair as target, 1 pair as contrast (6 items)
  groups.forEach((groupPairs) => {
    chosen.push(makeLathawiyaAudioItem(groupPairs[0], true, rng));
    chosen.push(makeLathawiyaAudioItem(groupPairs[1], false, rng));
  });

  // Pick 2 distinct letter groups for 1 extra target + 1 extra contrast = 8 total
  const extraGroupOrder = shuffleItems([0, 1, 2], rng);
  chosen.push(makeLathawiyaAudioItem(groups[extraGroupOrder[0]][1], true, rng));
  chosen.push(makeLathawiyaAudioItem(groups[extraGroupOrder[1]][0], false, rng));

  return separateAdjacentPairIds(shuffleItems(chosen, rng));
}

/**
 * Builds a 12-question auditory discrimination session covering all 6 minimal pairs
 * in both directions (6 target Lathawiya words + 6 contrast non-Lathawiya words),
 * shuffling options and avoiding back-to-back questions from the same minimal pair.
 */
export function buildAudioQuizSession(
  pairs: readonly LathawiyaAudioPairDefinition[] = LATHAWIYA_AUDIO_PAIRS,
  rng: () => number = Math.random
): LathawiyaAudioQuizItem[] {
  const rawItems: LathawiyaAudioQuizItem[] = [];

  for (const pair of pairs) {
    rawItems.push(makeLathawiyaAudioItem(pair, true, rng));
    rawItems.push(makeLathawiyaAudioItem(pair, false, rng));
  }

  return separateAdjacentPairIds(shuffleItems(rawItems, rng));
}

export const LATHAWIYA_LEVEL1_CARD_COUNT = 14;

const LATHAWIYA_THA_VARIANTS = ['ثَ', 'ثِ', 'ثُ', 'ثْ'] as const;
const LATHAWIYA_THAL_VARIANTS = ['ذَ', 'ذِ', 'ذُ', 'ذْ'] as const;
const LATHAWIYA_DHA_VARIANTS = ['ظَ', 'ظِ', 'ظُ', 'ظْ'] as const;

const LATHAWIYA_CONFUSING_DISTRACTORS = [
  'سَ', 'سِ', 'سُ',
  'زَ', 'زِ', 'زُ',
  'ضَ', 'ضِ', 'ضُ',
  'تَ', 'تِ', 'دَ', 'دِ', 'صَ', 'طَ',
] as const;

const LATHAWIYA_OTHER_DISTRACTORS = ['بَ', 'لِ', 'رُ', 'نَ', 'مِ', 'كَ'] as const;

export function isLathawiyaTargetTile(ch: string): boolean {
  const base = ch.charAt(0);
  return (LATHAWIYA_TARGETS as readonly string[]).includes(base);
}

/**
 * يبني شبكة من ١٤ بطاقة تحتوي على ٥ أو ٦ حروف لثوية بحركات متنوعة (تشمل الثاء والذال والظاء)
 * مع مشتتات قريبة صوتيًا وشكليًا (س، ز، ض، ت، د، ص، ط) بحركات مختلفة لمنع الحفظ الشكلي.
 */
export function buildLathawiyaLevel1Cards(rng: () => number = Math.random): string[] {
  const groups = shuffleItems(
    [
      [...LATHAWIYA_THA_VARIANTS],
      [...LATHAWIYA_THAL_VARIANTS],
      [...LATHAWIYA_DHA_VARIANTS],
    ],
    rng
  );

  // 2 + 2 + (1 or 2) = always 5 or 6 Lathawiya target tiles covering all three letters
  const thirdCount = rng() < 0.5 ? 1 : 2;
  const chosenTargets = [
    ...shuffleItems(groups[0], rng).slice(0, 2),
    ...shuffleItems(groups[1], rng).slice(0, 2),
    ...shuffleItems(groups[2], rng).slice(0, thirdCount),
  ];

  const remaining = Math.max(0, LATHAWIYA_LEVEL1_CARD_COUNT - chosenTargets.length);
  const confusingCount = Math.min(remaining, Math.max(6, remaining - 2));
  const otherCount = Math.max(0, remaining - confusingCount);

  const chosenConfusing = shuffleItems([...LATHAWIYA_CONFUSING_DISTRACTORS], rng).slice(0, confusingCount);
  const chosenOther = shuffleItems([...LATHAWIYA_OTHER_DISTRACTORS], rng).slice(0, otherCount);

  return shuffleItems([...chosenTargets, ...chosenConfusing, ...chosenOther], rng);
}
