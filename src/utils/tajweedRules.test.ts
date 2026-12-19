import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeMushafText } from './mushafData';
import { analyzeWordTajweed } from './tajweedRules';

function tokensFor(word: string) {
  return tokenizeMushafText(word);
}

test('analyzeWordTajweed highlights Long Madd (U+0653) and excludes 2-count Badal on أٓ', () => {
  const samaa = tokensFor('ٱلسَّمَآءِ');
  const samaaRules = analyzeWordTajweed(samaa);
  const maddAlifIdx = samaa.findIndex((t) => t.base === 'ا' && t.extra.includes('\u0653'));
  assert.ok(maddAlifIdx >= 0);
  assert.equal(samaaRules[maddAlifIdx], 'maddLong');

  const aanzartahum = tokensFor('ءَأٓنذَرۡتَهُمۡ');
  const badalRules = analyzeWordTajweed(aanzartahum);
  const badalHamzaIdx = aanzartahum.findIndex((t) => t.base === 'أ' && t.extra.includes('\u0653'));
  assert.ok(badalHamzaIdx >= 0);
  assert.equal(badalRules[badalHamzaIdx], undefined);
});

test('analyzeWordTajweed detects Ghunnah Mushaddadah, Iqlab, and Qalqalah', () => {
  const inna = tokensFor('إِنَّ');
  const innaRules = analyzeWordTajweed(inna);
  assert.equal(innaRules[1], 'ghunnah');

  const thumma = tokensFor('ثُمَّ');
  const thummaRules = analyzeWordTajweed(thumma);
  assert.equal(thummaRules[1], 'ghunnah');

  const iqlab = tokensFor('أَنۢبِئۡهُم');
  const iqlabRules = analyzeWordTajweed(iqlab);
  assert.equal(iqlabRules[1], 'ghunnah');

  const khalaqna = tokensFor('خَلَقۡنَا');
  const qalqalahRules = analyzeWordTajweed(khalaqna);
  const qafIdx = khalaqna.findIndex((t) => t.base === 'ق');
  assert.equal(qalqalahRules[qafIdx], 'qalqalah');
});

test('analyzeWordTajweed handles cross-word Nun and Meem Sakinah Idgham and Ikhfa', () => {
  const man = tokensFor('مَن');
  const yaqulu = tokensFor('يَقُولُ');
  const manRules = analyzeWordTajweed(man, { nextWordTokens: yaqulu });
  const yaquluRules = analyzeWordTajweed(yaqulu, { prevWordTokens: man });
  assert.equal(manRules[1], 'idgham');
  assert.equal(yaquluRules[0], 'ghunnah');

  const min = tokensFor('مِن');
  const sharr = tokensFor('شَرِّ');
  const ikhfaRules = analyzeWordTajweed(min, { nextWordTokens: sharr });
  assert.equal(ikhfaRules[1], 'ghunnah');

  const lahum = tokensFor('لَهُم');
  const maghfira = tokensFor('مَّغۡفِرَةٞ');
  const shafawiIdgham = analyzeWordTajweed(lahum, { nextWordTokens: maghfira });
  assert.equal(shafawiIdgham[2], 'idgham');

  const tarmihim = tokensFor('تَرۡمِيهِم');
  const bihijara = tokensFor('بِحِجَارَةٖ');
  const shafawiIkhfa = analyzeWordTajweed(tarmihim, { nextWordTokens: bihijara });
  assert.equal(shafawiIkhfa[tarmihim.length - 1], 'ghunnah');
});

test('analyzeWordTajweed marks silent letters, preserves Lafz al-Jalalah & Sajdah, and unifies Lam-Alif', () => {
  const qalu = tokensFor('قَالُواْ');
  const qaluRules = analyzeWordTajweed(qalu);
  assert.equal(qaluRules[qalu.length - 1], 'idgham');

  const allah = tokensFor('ٱللَّهُ');
  const allahRules = analyzeWordTajweed(allah);
  assert.deepEqual(allahRules, {});

  const sajdahWord = tokensFor('فَٱسۡجُدُواْۤ');
  assert.deepEqual(analyzeWordTajweed(sajdahWord), {});

  const alaa = tokensFor('أَلَآ');
  const alaaRules = analyzeWordTajweed(alaa);
  assert.equal(alaaRules[1], 'maddLong');
  assert.equal(alaaRules[2], 'maddLong');

  const rasulaa = tokensFor('ٱلرَّسُولَا۠');
  const rasulaaRules = analyzeWordTajweed(rasulaa);
  assert.equal(rasulaaRules[rasulaa.length - 2], undefined);
  assert.equal(rasulaaRules[rasulaa.length - 1], undefined);
});

test('analyzeWordTajweed stops cross-word assimilation across Waqf Lazim (U+06D8)', () => {
  const waqfWord = tokensFor('مِنۢۘ');
  const nextYaa = tokensFor('يَوۡمِ');
  const nextRules = analyzeWordTajweed(nextYaa, { prevWordTokens: waqfWord });
  assert.equal(nextRules[0], undefined);

  const bareNunWaqf = tokensFor('مِنۘ');
  const bareRules = analyzeWordTajweed(bareNunWaqf, { nextWordTokens: nextYaa });
  assert.equal(bareRules[1], undefined);
});
