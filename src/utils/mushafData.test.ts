import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TOTAL_MUSHAF_PAGES, toArabicDigits, tokenizeMushafText } from './mushafData';
import {
  CONSTRAINED_WEBKIT_CAPTURE_LIMITS,
  DESKTOP_CAPTURE_LIMITS,
  resolveCaptureScale,
} from './captureScale';

interface QuranAyahJson {
  p: number;
  j: number;
  t: string;
}

interface QuranSurahJson {
  id: number;
  name: string;
  rev: string;
  startPage: number;
  ayat: QuranAyahJson[];
}

test('toArabicDigits converts ASCII digits while leaving punctuation intact', () => {
  assert.equal(toArabicDigits(0), '٠');
  assert.equal(toArabicDigits(604), '٦٠٤');
  assert.equal(toArabicDigits('٢٢–23'), '٢٢–٢٣');
});

test('tokenizeMushafText attaches Uthmani diacritics, handles symbols, and highlights target letters', () => {
  const units = tokenizeMushafText('قُلۡ ۞ هُوَ ٱللَّهُ', ['ق', 'ه']);
  const bases = units.filter((u) => u.type === 'letter').map((u) => u.base);
  assert.deepEqual(bases, ['ق', 'ل', 'ه', 'و', 'ٱ', 'ل', 'ل', 'ه']);
  assert.equal(units[0].extra, '\u064F');
  assert.equal(units[0].isTarget, true);
  assert.equal(units[1].extra, '\u06E1');
  assert.equal(units[3].type, 'symbol');
  assert.equal(units[3].base, '\u06DE');

  const nmUnits = tokenizeMushafText('إِنَّا أَنْعَمْتَ عَمَّ', ['ن', 'م'], 'noon_meem_shaddah');
  const nmTargets = nmUnits.filter((u) => u.type === 'letter' && u.isTarget).map((u) => u.base);
  assert.deepEqual(nmTargets, ['ن', 'م']);

  const qalqalahUnits = tokenizeMushafText(
    'قُلۡ هُوَ ٱللَّهُ أَحَدٌ',
    ['ق', 'ط', 'ب', 'ج', 'د'],
    'qalqalah',
    { allowTrailingWaqf: true }
  );
  const qTargets = qalqalahUnits.filter((u) => u.type === 'letter' && u.isTarget).map((u) => u.base);
  assert.deepEqual(qTargets, ['د']);

  const qMidUnits = tokenizeMushafText(
    'وَيَقۡطَعُونَ مَا أَمَرَ',
    ['ق', 'ط', 'ب', 'ج', 'د'],
    'qalqalah',
    { allowTrailingWaqf: true }
  );
  const qMidTargets = qMidUnits.filter((u) => u.type === 'letter' && u.isTarget).map((u) => u.base);
  assert.deepEqual(qMidTargets, ['ق']);
});

test('resolveCaptureScale enforces WebKit/iOS 4096px and 16M px limits while keeping A4 desktop crisp', () => {
  // Standard A4 capture size (~794x1123 CSS px)
  assert.equal(resolveCaptureScale(794, 1123, false), DESKTOP_CAPTURE_LIMITS.desired);
  assert.equal(resolveCaptureScale(794, 1123, true), CONSTRAINED_WEBKIT_CAPTURE_LIMITS.desired);

  // Oversized tall surface on constrained mobile/Safari must stay strictly <= 4096 and <= 16M px
  const constrainedScale = resolveCaptureScale(1200, 4200, true);
  assert.ok(1200 * constrainedScale <= CONSTRAINED_WEBKIT_CAPTURE_LIMITS.maxDim);
  assert.ok(4200 * constrainedScale <= CONSTRAINED_WEBKIT_CAPTURE_LIMITS.maxDim);
  assert.ok(1200 * 4200 * constrainedScale * constrainedScale <= CONSTRAINED_WEBKIT_CAPTURE_LIMITS.maxPixels);
});

test('quran_hafs_v18.json and mushaf_pages_v18.json hold complete authentic data', () => {
  const quranPath = path.resolve(process.cwd(), 'public/data/quran_hafs_v18.json');
  const pagesPath = path.resolve(process.cwd(), 'public/data/mushaf_pages_v18.json');

  const quran = JSON.parse(fs.readFileSync(quranPath, 'utf8')) as QuranSurahJson[];
  const mushafPages = JSON.parse(fs.readFileSync(pagesPath, 'utf8')) as {
    surahs: unknown[];
    pages: unknown[];
  };

  assert.equal(quran.length, 114);
  assert.equal(mushafPages.surahs.length, 114);
  assert.equal(mushafPages.pages.length, TOTAL_MUSHAF_PAGES);
  assert.equal(quran[0].startPage, 1);

  // Verify the exact verses displayed in the Lathawiya Tajweed booklet
  assert.equal(quran[98].ayat[6].t, 'فَمَن يَعۡمَلۡ مِثۡقَالَ ذَرَّةٍ خَيۡرٗا يَرَهُۥ');
  assert.equal(quran[74].ayat[21].t, 'وُجُوهٞ يَوۡمَئِذٖ نَّاضِرَةٌ');
  assert.equal(quran[74].ayat[22].t, 'إِلَىٰ رَبِّهَا نَاظِرَةٞ');
  assert.equal(quran[101].ayat[7].t, 'ثُمَّ لَتُسۡـَٔلُنَّ يَوۡمَئِذٍ عَنِ ٱلنَّعِيمِ');

  // Verify the exact verses displayed in the Noon & Meem Mushaddadah Tajweed booklet
  assert.equal(quran[113].ayat[5].t, 'مِنَ ٱلۡجِنَّةِ وَٱلنَّاسِ');
  assert.equal(quran[77].ayat[0].t, 'عَمَّ يَتَسَآءَلُونَ');
  assert.equal(quran[110].ayat[3].t, 'وَٱمۡرَأَتُهُۥ حَمَّالَةَ ٱلۡحَطَبِ');
});
