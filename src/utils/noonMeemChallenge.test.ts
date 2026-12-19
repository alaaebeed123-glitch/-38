import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NOON_MEEM_AUDIO_PAIRS,
  NOON_MEEM_WORD_BANK,
  buildNoonMeemAudioQuizSession,
  buildNoonMeemAudioStages,
  buildNoonMeemUnifiedAudioRound,
  buildNoonMeemUnifiedRound,
  buildNoonMeemWordsSession,
  buildNoonMeemWordsStages,
  getNoonMeemTargetTokenIndices,
  tokenizeNoonMeem,
} from './noonMeemChallenge';
import { getWordComplexityScore } from './lathawiyaChallenge';
import { NOON_MEEM_HUSARY_AUDIO_MAP } from '../data/noonMeemHusaryAudioMap';

test('tokenizeNoonMeem detects only Noon and Meem with Shaddah', () => {
  const units = tokenizeNoonMeem('أَنَّا أَنَا عَمَّ عَمَلَ');
  const targets = units.filter((u) => u.type === 'letter' && u.isTarget).map((u) => u.base);
  assert.deepEqual(targets, ['ن', 'م']);

  const indices = getNoonMeemTargetTokenIndices(tokenizeNoonMeem('ثُمَّ لَتُسْأَلُنَّ'));
  assert.deepEqual(indices, [1, 8]);
});

test('NOON_MEEM_WORD_BANK has accurate has flags, Quranic citations, and Husary audio entries', () => {
  assert.ok(NOON_MEEM_WORD_BANK.length >= 48);
  for (const item of NOON_MEEM_WORD_BANK) {
    const hasTarget = tokenizeNoonMeem(item.w).some((u) => u.type === 'letter' && u.isTarget);
    assert.equal(hasTarget, item.has, `Mismatch for word ${item.w}`);
    assert.ok(item.surah.trim().length > 0, `Missing Quranic citation for ${item.w}`);
    const seg = NOON_MEEM_HUSARY_AUDIO_MAP[item.w];
    assert.ok(seg, `Missing Husary audio segment for ${item.w}`);
    assert.ok(seg.t1 > seg.t0, `Invalid Husary audio timestamps for ${item.w}`);
  }
});

test('buildNoonMeemWordsSession builds 20 balanced Quranic examples (7 نّ, 7 مّ, 6 distractors)', () => {
  const session = buildNoonMeemWordsSession();
  assert.equal(session.length, 20);
  const targets = session.filter((i) => i.has);
  const distractors = session.filter((i) => !i.has);
  assert.equal(targets.length, 14);
  assert.equal(distractors.length, 6);
});

test('NOON_MEEM_AUDIO_PAIRS and buildNoonMeemAudioQuizSession cover all 6 pairs in both directions', () => {
  assert.equal(NOON_MEEM_AUDIO_PAIRS.length, 6);
  for (const pair of NOON_MEEM_AUDIO_PAIRS) {
    assert.ok(NOON_MEEM_HUSARY_AUDIO_MAP[pair.targetWord], `Missing audio for ${pair.targetWord}`);
    assert.ok(NOON_MEEM_HUSARY_AUDIO_MAP[pair.contrastWord], `Missing audio for ${pair.contrastWord}`);
    assert.equal(tokenizeNoonMeem(pair.targetWord).some((u) => u.isTarget), true);
    assert.equal(tokenizeNoonMeem(pair.contrastWord).some((u) => u.isTarget), false);
  }

  const quiz = buildNoonMeemAudioQuizSession();
  assert.equal(quiz.length, 12);
  assert.equal(quiz.filter((q) => q.spokenHasTarget).length, 6);
  assert.equal(quiz.filter((q) => !q.spokenHasTarget).length, 6);
  for (const q of quiz) {
    assert.equal(q.options.length, 2);
    assert.ok(q.options.some((o) => o.word === q.spokenWord));
    assert.ok(q.options.some((o) => o.word === q.contrastWord));
  }
});

test('buildNoonMeemWordsStages splits 20 unique progressive words into 6 / 6 / 8 stages', () => {
  const stages = buildNoonMeemWordsStages(NOON_MEEM_WORD_BANK);
  assert.equal(stages[1].length, 6);
  assert.equal(stages[2].length, 6);
  assert.equal(stages[3].length, 8);

  const allWords = [...stages[1], ...stages[2], ...stages[3]].map((item) => item.w);
  assert.equal(new Set(allWords).size, 20);

  const avgComplexity = (items: typeof stages[1]) =>
    items.reduce((sum, item) => sum + getWordComplexityScore(item.w), 0) / items.length;
  assert.ok(avgComplexity(stages[1]) < avgComplexity(stages[2]));
  assert.ok(avgComplexity(stages[2]) < avgComplexity(stages[3]));
});

test('buildNoonMeemAudioStages splits 12 unique items into 3 stages of 4 balanced questions', () => {
  const stages = buildNoonMeemAudioStages(NOON_MEEM_AUDIO_PAIRS);
  assert.equal(stages[1].length, 4);
  assert.equal(stages[2].length, 4);
  assert.equal(stages[3].length, 4);

  for (const s of [1, 2, 3] as const) {
    const items = stages[s];
    assert.equal(items.filter((q) => q.spokenHasTarget).length, 2);
    assert.equal(items.filter((q) => !q.spokenHasTarget).length, 2);
    assert.equal(new Set(items.map((q) => q.pairId)).size, 4);
  }

  const allIds = [...stages[1], ...stages[2], ...stages[3]].map((q) => q.id);
  assert.equal(new Set(allIds).size, 12);
});

test('buildNoonMeemUnifiedRound builds 10 progressive examples (7 targets + 3 distractors)', () => {
  const round = buildNoonMeemUnifiedRound(NOON_MEEM_WORD_BANK);
  assert.equal(round.length, 10);
  assert.equal(new Set(round.map((i) => i.w)).size, 10);
  assert.equal(round.filter((i) => i.has).length, 7);
  assert.equal(round.filter((i) => !i.has).length, 3);

  const avg = (slice: typeof round) =>
    slice.reduce((sum, item) => sum + getWordComplexityScore(item.w), 0) / slice.length;
  assert.ok(avg(round.slice(0, 3)) < avg(round.slice(7, 10)));
});

test('buildNoonMeemUnifiedAudioRound builds 8 balanced questions (4 نّ/ن + 4 مّ/م; 4 targets + 4 contrasts)', () => {
  const round = buildNoonMeemUnifiedAudioRound(NOON_MEEM_AUDIO_PAIRS);
  assert.equal(round.length, 8);
  assert.equal(new Set(round.map((q) => q.id)).size, 8);
  assert.equal(round.filter((q) => q.spokenHasTarget).length, 4);
  assert.equal(round.filter((q) => !q.spokenHasTarget).length, 4);
  assert.equal(round.filter((q) => q.targetLetter === 'نّ').length, 4);
  assert.equal(round.filter((q) => q.targetLetter === 'مّ').length, 4);
});
