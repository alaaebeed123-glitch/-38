import type { HusaryWordSegmentRef } from './lathawiyaHusaryAudioMap';

/**
 * خريطة صوتية لجميع أمثلة درس القلقلة من القرآن الكريم، مضبوطة بمواضع الكلمات الحقيقية
 * لتشغيل التسجيل الصوتي المنفرد لكل كلمة (Word-by-Word) بنطق واضح.
 */
export const QALQALAH_HUSARY_AUDIO_MAP: Record<string, HusaryWordSegmentRef> = {
  // أمثلة القلقلة الكبرى (عند الوقف)
  'الْفَلَقِ': { s: 113, a: 1, p: 4, t0: 0, t1: 1400, ayahEnd: true, surah: 'الفلق: ١' },
  'الْفَلَقْ': { s: 113, a: 1, p: 4, t0: 0, t1: 1400, ayahEnd: true, surah: 'الفلق: ١' },
  'خَلَقَ': { s: 113, a: 2, p: 4, t0: 0, t1: 1300, ayahEnd: true, surah: 'الفلق: ٢' },
  'مُحِيطٌ': { s: 85, a: 20, p: 4, t0: 0, t1: 1500, ayahEnd: true, surah: 'البروج: ٢٠' },
  'مُحِيطْ': { s: 85, a: 20, p: 4, t0: 0, t1: 1500, ayahEnd: true, surah: 'البروج: ٢٠' },
  'كَسَبَ': { s: 111, a: 2, p: 6, t0: 0, t1: 1300, ayahEnd: true, surah: 'المسد: ٢' },
  'كَسَبْ': { s: 111, a: 2, p: 6, t0: 0, t1: 1300, ayahEnd: true, surah: 'المسد: ٢' },
  'وَقَبَ': { s: 113, a: 3, p: 5, t0: 0, t1: 1300, ayahEnd: true, surah: 'الفلق: ٣' },
  'بَهِيجٍ': { s: 50, a: 7, p: 11, t0: 0, t1: 1500, ayahEnd: true, surah: 'ق: ٧' },
  'بَهِيجْ': { s: 50, a: 7, p: 11, t0: 0, t1: 1500, ayahEnd: true, surah: 'ق: ٧' },
  'الْبُرُوجِ': { s: 85, a: 1, p: 3, t0: 0, t1: 1600, ayahEnd: true, surah: 'البروج: ١' },
  'أَحَدٌ': { s: 112, a: 1, p: 4, t0: 0, t1: 1300, ayahEnd: true, surah: 'الإخلاص: ١' },
  'أَحَدْ': { s: 112, a: 1, p: 4, t0: 0, t1: 1300, ayahEnd: true, surah: 'الإخلاص: ١' },
  'الصَّمَدُ': { s: 112, a: 2, p: 2, t0: 0, t1: 1400, ayahEnd: true, surah: 'الإخلاص: ٢' },
  'يُولَدْ': { s: 112, a: 3, p: 4, t0: 0, t1: 1400, ayahEnd: true, surah: 'الإخلاص: ٣' },
  'وَتَبَّ': { s: 111, a: 1, p: 5, t0: 0, t1: 1300, ayahEnd: true, surah: 'المسد: ١' },

  // أمثلة القلقلة الصغرى (في وسط الكلمة / الوصل)
  'وَيَقْطَعُونَ': { s: 2, a: 27, p: 8, t0: 0, t1: 1700, ayahEnd: false, surah: 'البقرة: ٢٧' },
  'تَقْوِيمٍ': { s: 95, a: 4, p: 6, t0: 0, t1: 1500, ayahEnd: true, surah: 'التين: ٤' },
  'اقْرَأْ': { s: 96, a: 1, p: 1, t0: 0, t1: 1300, ayahEnd: false, surah: 'العلق: ١' },
  'يَطْمَعُ': { s: 74, a: 15, p: 2, t0: 0, t1: 1300, ayahEnd: false, surah: 'المدثر: ١٥' },
  'بَطْشَ': { s: 85, a: 12, p: 2, t0: 0, t1: 1200, ayahEnd: false, surah: 'البروج: ١٢' },
  'أَطْعَمَهُمْ': { s: 106, a: 4, p: 2, t0: 0, t1: 1500, ayahEnd: false, surah: 'قريش: ٤' },
  'حَبْلٌ': { s: 111, a: 5, p: 3, t0: 0, t1: 1300, ayahEnd: false, surah: 'المسد: ٥' },
  'أَبْصَارِهِمْ': { s: 2, a: 7, p: 8, t0: 0, t1: 1700, ayahEnd: false, surah: 'البقرة: ٧' },
  'ضَبْحًا': { s: 100, a: 1, p: 2, t0: 0, t1: 1400, ayahEnd: true, surah: 'العاديات: ١' },
  'يَجْعَلْ': { s: 105, a: 2, p: 2, t0: 0, t1: 1300, ayahEnd: false, surah: 'الفيل: ٢' },
  'تَجْرِي': { s: 85, a: 11, p: 8, t0: 0, t1: 1300, ayahEnd: false, surah: 'البروج: ١١' },
  'الْفَجْرِ': { s: 89, a: 1, p: 1, t0: 0, t1: 1400, ayahEnd: true, surah: 'الفجر: ١' },
  'قَدْ': { s: 91, a: 9, p: 1, t0: 0, t1: 1100, ayahEnd: false, surah: 'الشمس: ٩' },
  'يَدْخُلُونَ': { s: 110, a: 2, p: 3, t0: 0, t1: 1500, ayahEnd: false, surah: 'النصر: ٢' },
  'قَدْحًا': { s: 100, a: 2, p: 2, t0: 0, t1: 1400, ayahEnd: true, surah: 'العاديات: ٢' },
  'الْقَدْرِ': { s: 97, a: 1, p: 5, t0: 0, t1: 1400, ayahEnd: true, surah: 'القدر: ١' },
  'يَلِدْ': { s: 112, a: 3, p: 2, t0: 0, t1: 1200, ayahEnd: false, surah: 'الإخلاص: ٣' },

  // كلمات قرآنية خالية من القلقلة (حروف قطب جد متحركة غير موقوف عليها)
  'قَالُوا': { s: 2, a: 25, p: 19, t0: 0, t1: 1200, ayahEnd: false, surah: 'البقرة: ٢٥' },
  'طَعَامِ': { s: 107, a: 3, p: 4, t0: 0, t1: 1300, ayahEnd: false, surah: 'الماعون: ٣' },
  'بِسْمِ': { s: 1, a: 1, p: 1, t0: 0, t1: 1100, ayahEnd: false, surah: 'الفاتحة: ١' },
  'جَاءَ': { s: 110, a: 1, p: 2, t0: 0, t1: 1400, ayahEnd: false, surah: 'النصر: ١' },
  'تَبَارَكَ': { s: 67, a: 1, p: 1, t0: 0, t1: 1400, ayahEnd: false, surah: 'الملك: ١' },
  'الْعَالَمِينَ': { s: 1, a: 2, p: 4, t0: 0, t1: 1600, ayahEnd: true, surah: 'الفاتحة: ٢' },
};
