import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LATHAWIYA_AUDIO_PAIRS,
  LATHAWIYA_TARGETS,
  LATHAWIYA_WORD_BANK,
  buildAudioQuizSession,
  buildAudioQuizStages,
  buildLathawiyaUnifiedAudioRound,
  buildLathawiyaUnifiedRound,
  buildLathawiyaWordsStages,
  buildSequentialWordsSession,
  buildWordsRound,
  getTargetTokenIndices,
  getWordComplexityScore,
  tokenizeLathawiya,
} from './lathawiyaChallenge';
import { LATHAWIYA_HUSARY_AUDIO_MAP } from '../data/lathawiyaHusaryAudioMap';

test('tokenizeLathawiya attaches diacritics and marks ث ذ ظ as targets', () => {
  const units = tokenizeLathawiya('ذَهَب');
  assert.equal(units.length, 3);
  assert.equal(units[0].base, 'ذ');
  assert.equal(units[0].extra, 'َ');
  assert.equal(units[0].isTarget, true);
  assert.equal(units[1].isTarget, false);
  assert.equal(units[2].isTarget, false);
});

test('LATHAWIYA_WORD_BANK has accurate has flags, Quranic citations, Husary audio segments, and >=15 words per category', () => {
  assert.ok(LATHAWIYA_WORD_BANK.length >= 60);
  for (const item of LATHAWIYA_WORD_BANK) {
    const hasTargetLetter = tokenizeLathawiya(item.w).some((u) => u.isTarget);
    assert.equal(hasTargetLetter, item.has, `Mismatch for word ${item.w}`);
    assert.ok(item.surah.trim().length > 0, `Missing Quranic citation for ${item.w}`);
    const seg = LATHAWIYA_HUSARY_AUDIO_MAP[item.w];
    assert.ok(seg, `Missing Husary audio segment for ${item.w}`);
    assert.ok(seg.t1 > seg.t0, `Invalid Husary audio timestamps for ${item.w}`);
  }
  for (const letter of LATHAWIYA_TARGETS) {
    const count = LATHAWIYA_WORD_BANK.filter((item) => item.has && item.w.includes(letter)).length;
    assert.ok(count >= 15, `Expected at least 15 Quranic words for ${letter}, got ${count}`);
  }
});

test('buildWordsRound produces 8 cards with 3 target words (one per ث/ذ/ظ) and 5 distractors', () => {
  const round = buildWordsRound(LATHAWIYA_WORD_BANK, 5);
  assert.equal(round.length, 8);

  const targets = round.filter((item) => item.has);
  const distractors = round.filter((item) => !item.has);
  assert.equal(targets.length, 3);
  assert.equal(distractors.length, 5);

  for (const letter of LATHAWIYA_TARGETS) {
    assert.ok(
      targets.some((t) => t.w.includes(letter)),
      `Round should include a word with ${letter}`
    );
  }
});

test('getTargetTokenIndices and buildSequentialWordsSession produce 20 balanced Quranic examples by default', () => {
  const defaultSession = buildSequentialWordsSession(LATHAWIYA_WORD_BANK);
  assert.equal(defaultSession.length, 20);
  assert.equal(defaultSession.filter((item) => item.has).length, 15);
  assert.equal(defaultSession.filter((item) => !item.has).length, 5);
  for (const letter of LATHAWIYA_TARGETS) {
    assert.ok(
      defaultSession.filter((item) => item.has && item.w.includes(letter)).length >= 5,
      `Default 20-example session should include at least 5 words with ${letter}`
    );
  }

  const compactSession = buildSequentialWordsSession(LATHAWIYA_WORD_BANK, 2, 2);
  assert.equal(compactSession.length, 8);
  assert.equal(compactSession.filter((item) => item.has).length, 6);
  assert.equal(compactSession.filter((item) => !item.has).length, 2);

  const units = tokenizeLathawiya('لَذِيذ');
  assert.deepEqual(getTargetTokenIndices(units), [1, 3]);
  assert.deepEqual(getTargetTokenIndices(tokenizeLathawiya('قَمَر')), []);
});

test('LATHAWIYA_AUDIO_PAIRS and buildAudioQuizSession cover all minimal pairs with valid audio entries', () => {
  assert.equal(LATHAWIYA_AUDIO_PAIRS.length, 6);
  for (const pair of LATHAWIYA_AUDIO_PAIRS) {
    assert.ok(LATHAWIYA_HUSARY_AUDIO_MAP[pair.targetWord], `Missing audio for ${pair.targetWord}`);
    assert.ok(LATHAWIYA_HUSARY_AUDIO_MAP[pair.contrastWord], `Missing audio for ${pair.contrastWord}`);
    assert.equal(tokenizeLathawiya(pair.targetWord).some((u) => u.isTarget), true);
    assert.equal(tokenizeLathawiya(pair.contrastWord).some((u) => u.isTarget), false);
  }

  const session = buildAudioQuizSession(LATHAWIYA_AUDIO_PAIRS);
  assert.equal(session.length, 12);
  assert.equal(session.filter((q) => q.spokenHasTarget).length, 6);
  assert.equal(session.filter((q) => !q.spokenHasTarget).length, 6);
  for (const q of session) {
    assert.equal(q.options.length, 2);
    assert.ok(q.options.some((o) => o.word === q.spokenWord));
    assert.ok(q.options.some((o) => o.word === q.contrastWord));
  }
});

test('buildLathawiyaWordsStages splits 20 unique progressive words into 6 / 6 / 8 stages', () => {
  const stages = buildLathawiyaWordsStages(LATHAWIYA_WORD_BANK);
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

test('buildAudioQuizStages splits 12 unique items into 3 stages of 4 balanced questions', () => {
  const stages = buildAudioQuizStages(LATHAWIYA_AUDIO_PAIRS);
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

test('buildLathawiyaUnifiedRound produces 10 progressive examples (7 balanced targets + 3 distractors)', () => {
  const round = buildLathawiyaUnifiedRound(LATHAWIYA_WORD_BANK);
  assert.equal(round.length, 10);
  assert.equal(new Set(round.map((item) => item.w)).size, 10);
  assert.equal(round.filter((item) => item.has).length, 7);
  assert.equal(round.filter((item) => !item.has).length, 3);
  for (const letter of LATHAWIYA_TARGETS) {
    assert.ok(round.filter((item) => item.has && item.w.includes(letter)).length >= 2);
  }

  const avg = (slice: typeof round) =>
    slice.reduce((sum, item) => sum + getWordComplexityScore(item.w), 0) / slice.length;
  assert.ok(avg(round.slice(0, 3)) < avg(round.slice(7, 10)));
});

test('buildLathawiyaUnifiedAudioRound produces 8 balanced audio questions (4 targets + 4 contrasts)', () => {
  const round = buildLathawiyaUnifiedAudioRound(LATHAWIYA_AUDIO_PAIRS);
  assert.equal(round.length, 8);
  assert.equal(new Set(round.map((q) => q.id)).size, 8);
  assert.equal(round.filter((q) => q.spokenHasTarget).length, 4);
  assert.equal(round.filter((q) => !q.spokenHasTarget).length, 4);
  for (const letter of LATHAWIYA_TARGETS) {
    assert.ok(round.filter((q) => q.targetLetter === letter).length >= 2);
  }
});
