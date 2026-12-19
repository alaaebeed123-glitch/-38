export interface HusaryWordSegmentRef {
  /** Surah number (1..114) */
  s: number;
  /** Ayah number */
  a: number;
  /** 1-based real word position inside the ayah (matches QuranCDN wbw/{sss}_{aaa}_{ppp}.mp3) */
  p: number;
  /** Calibrated start timestamp (ms) reference */
  t0: number;
  /** Calibrated end timestamp (ms) reference */
  t1: number;
  /** True when word ends a verse or natural pause */
  ayahEnd: boolean;
  /** Human-readable Surah:Ayah label */
  surah?: string;
}

/**
 * خريطة صوتية لجميع أمثلة درس الحروف اللثوية من القرآن الكريم، مضبوطة بمواضع الكلمات
 * لتشغيل التسجيل الصوتي المنفرد لكل كلمة (Word-by-Word) بنطق واضح من غير أي اقتطاع.
 */
export const LATHAWIYA_HUSARY_AUDIO_MAP: Record<string, HusaryWordSegmentRef> = {
  // أمثلة المقارنة الصوتية في صفحة الشرح (١٢ كلمة)
  'بَثَّ': { s: 42, a: 29, p: 7, t0: 9430, t1: 10395, ayahEnd: true, surah: 'الشورى: ٢٩' },
  'بَسًّا': { s: 56, a: 5, p: 3, t0: 4340, t1: 5840, ayahEnd: true, surah: 'الواقعة: ٥' },
  'مَثَلُ': { s: 2, a: 261, p: 1, t0: 920, t1: 1645, ayahEnd: false, surah: 'البقرة: ٢٦١' },
  'مَسَّهُ': { s: 70, a: 20, p: 2, t0: 980, t1: 2270, ayahEnd: false, surah: 'المعارج: ٢٠' },
  'ذَرْعًا': { s: 11, a: 77, p: 9, t0: 12670, t1: 14420, ayahEnd: false, surah: 'هود: ٧٧' },
  'زَرْعًا': { s: 32, a: 27, p: 11, t0: 14990, t1: 16980, ayahEnd: false, surah: 'السجدة: ٢٧' },
  'تَذَرُ': { s: 74, a: 28, p: 4, t0: 3680, t1: 4830, ayahEnd: true, surah: 'المدثر: ٢٨' },
  'تَزِرُ': { s: 6, a: 164, p: 17, t0: 26120, t1: 27325, ayahEnd: false, surah: 'الأنعام: ١٦٤' },
  'ظَلَّ': { s: 16, a: 58, p: 5, t0: 6320, t1: 7210, ayahEnd: false, surah: 'النحل: ٥٨' },
  'ضَلَّ': { s: 2, a: 108, p: 16, t0: 21170, t1: 22210, ayahEnd: false, surah: 'البقرة: ١٠٨' },
  'نَاظِرَةٌ': { s: 75, a: 23, p: 3, t0: 2980, t1: 4720, ayahEnd: true, surah: 'القيامة: ٢٣' },
  'نَاضِرَةٌ': { s: 75, a: 22, p: 3, t0: 5144, t1: 6900, ayahEnd: true, surah: 'القيامة: ٢٢' },
  'يَلْبَثُونَ': { s: 17, a: 76, p: 10, t0: 0, t1: 1500, ayahEnd: false, surah: 'الإسراء: ٧٦' },
  'يَلْبِسُونَ': { s: 6, a: 9, p: 9, t0: 0, t1: 1500, ayahEnd: true, surah: 'الأنعام: ٩' },

  // بقية بنك الكلمات القرآنية في تدريب الكلمات
  'كَثِيرًا': { s: 2, a: 26, p: 31, t0: 54550, t1: 56110, ayahEnd: false, surah: 'البقرة: ٢٦' },
  'ثَلَاثَةٍ': { s: 58, a: 7, p: 16, t0: 19190, t1: 21380, ayahEnd: false, surah: 'المجادلة: ٧' },
  'حَدِيثُ': { s: 88, a: 1, p: 3, t0: 2740, t1: 4280, ayahEnd: false, surah: 'الغاشية: ١' },
  'ثَابِتٌ': { s: 14, a: 24, p: 12, t0: 17560, t1: 19892, ayahEnd: false, surah: 'إبراهيم: ٢٤' },
  'أَثْقَالَهَا': { s: 99, a: 2, p: 3, t0: 3670, t1: 6240, ayahEnd: true, surah: 'الزلزلة: ٢' },
  'الْغَيْثَ': { s: 42, a: 28, p: 4, t0: 4330, t1: 5610, ayahEnd: false, surah: 'الشورى: ٢٨' },
  'الْكَوْثَرَ': { s: 108, a: 1, p: 3, t0: 5730, t1: 8530, ayahEnd: true, surah: 'الكوثر: ١' },
  'التَّكَاثُرُ': { s: 102, a: 1, p: 2, t0: 2390, t1: 4620, ayahEnd: true, surah: 'التكاثر: ١' },
  'الْمَبْثُوثِ': { s: 101, a: 4, p: 5, t0: 7050, t1: 10070, ayahEnd: true, surah: 'القارعة: ٤' },
  'ثَمَرَاتٍ': { s: 41, a: 47, p: 8, t0: 11368, t1: 13782, ayahEnd: false, surah: 'فصلت: ٤٧' },
  'ثَقُلَتْ': { s: 101, a: 6, p: 3, t0: 3764, t1: 5305, ayahEnd: true, surah: 'القارعة: ٦' },
  'مَثْوَاهُ': { s: 12, a: 21, p: 8, t0: 12010, t1: 13670, ayahEnd: false, surah: 'يوسف: ٢١' },
  'يَبْعَثُ': { s: 22, a: 7, p: 9, t0: 12400, t1: 13880, ayahEnd: false, surah: 'الحج: ٧' },
  'ثِيَابًا': { s: 18, a: 31, p: 16, t0: 36010, t1: 37855, ayahEnd: false, surah: 'الكهف: ٣١' },

  'ذَهَبَ': { s: 11, a: 74, p: 2, t0: 1910, t1: 2920, ayahEnd: false, surah: 'هود: ٧٤' },
  'عَذَابٌ': { s: 2, a: 7, p: 11, t0: 19720, t1: 21260, ayahEnd: false, surah: 'البقرة: ٧' },
  'أَخَذَ': { s: 3, a: 81, p: 2, t0: 1610, t1: 2540, ayahEnd: false, surah: 'آل عمران: ٨١' },
  'ذِكْرٌ': { s: 21, a: 50, p: 2, t0: 2500, t1: 4270, ayahEnd: false, surah: 'الأنبياء: ٥٠' },
  'وَتُذِلُّ': { s: 3, a: 26, p: 16, t0: 21340, t1: 22580, ayahEnd: false, surah: 'آل عمران: ٢٦' },
  'لَذَّةٍ': { s: 47, a: 15, p: 21, t0: 43348, t1: 45025, ayahEnd: false, surah: 'محمد: ١٥' },
  'ذَرَّةٍ': { s: 99, a: 7, p: 4, t0: 5360, t1: 7415, ayahEnd: true, surah: 'الزلزلة: ٧' },
  'ذُرِّيَّةً': { s: 3, a: 38, p: 11, t0: 11420, t1: 14035, ayahEnd: true, surah: 'آل عمران: ٣٨' },
  'يَذْكُرُونَ': { s: 3, a: 191, p: 2, t0: 2470, t1: 4540, ayahEnd: false, surah: 'آل عمران: ١٩١' },
  'يُكَذِّبُونَ': { s: 83, a: 11, p: 2, t0: 2040, t1: 4540, ayahEnd: false, surah: 'المطففين: ١١' },
  'ذِي': { s: 81, a: 20, p: 1, t0: 240, t1: 1090, ayahEnd: false, surah: 'التكوير: ٢٠' },
  'الَّذِي': { s: 114, a: 5, p: 1, t0: 550, t1: 2500, ayahEnd: false, surah: 'الناس: ٥' },
  'يُعَذِّبُ': { s: 5, a: 40, p: 9, t0: 12830, t1: 14630, ayahEnd: false, surah: 'المائدة: ٤٠' },
  'تَذْكِرَةً': { s: 20, a: 3, p: 2, t0: 1190, t1: 2801, ayahEnd: false, surah: 'طه: ٣' },
  'إِذَا': { s: 113, a: 3, p: 4, t0: 4650, t1: 5865, ayahEnd: false, surah: 'الفلق: ٣' },

  'عَظِيمٌ': { s: 2, a: 7, p: 12, t0: 21260, t1: 24210, ayahEnd: true, surah: 'البقرة: ٧' },
  'حَفِيظٌ': { s: 34, a: 21, p: 21, t0: 22810, t1: 26340, ayahEnd: true, surah: 'سبأ: ٢١' },
  'ظِلٍّ': { s: 77, a: 30, p: 3, t0: 5010, t1: 7060, ayahEnd: false, surah: 'المرسلات: ٣٠' },
  'ظُلُمَاتٍ': { s: 2, a: 17, p: 15, t0: 22320, t1: 24083, ayahEnd: false, surah: 'البقرة: ١٧' },
  'نَظَرَ': { s: 74, a: 21, p: 2, t0: 1670, t1: 3180, ayahEnd: true, surah: 'المدثر: ٢١' },
  'يَنظُرُونَ': { s: 88, a: 17, p: 2, t0: 2110, t1: 4720, ayahEnd: false, surah: 'الغاشية: ١٧' },
  'ظَالِمِينَ': { s: 68, a: 29, p: 6, t0: 10380, t1: 13590, ayahEnd: true, surah: 'القلم: ٢٩' },
  'كَظِيمٌ': { s: 16, a: 58, p: 9, t0: 11590, t1: 13890, ayahEnd: true, surah: 'النحل: ٥٨' },
  'ظَهْرَكَ': { s: 94, a: 3, p: 3, t0: 4700, t1: 6610, ayahEnd: true, surah: 'الشرح: ٣' },
  'حَافِظِينَ': { s: 21, a: 82, p: 12, t0: 16190, t1: 19190, ayahEnd: true, surah: 'الأنبياء: ٨٢' },
  'مَوْعِظَةٌ': { s: 10, a: 57, p: 5, t0: 9959, t1: 11560, ayahEnd: false, surah: 'يونس: ٥٧' },
  'مَحْفُوظٍ': { s: 85, a: 22, p: 3, t0: 2907, t1: 6510, ayahEnd: true, surah: 'البروج: ٢٢' },
  'ظَاهِرَةً': { s: 31, a: 20, p: 16, t0: 20840, t1: 23830, ayahEnd: false, surah: 'لقمان: ٢٠' },
  'يُحَافِظُونَ': { s: 70, a: 34, p: 5, t0: 5190, t1: 8330, ayahEnd: true, surah: 'المعارج: ٣٤' },

  'أَمَرَ': { s: 2, a: 27, p: 10, t0: 17146, t1: 18060, ayahEnd: false, surah: 'البقرة: ٢٧' },
  'سَأَلَ': { s: 70, a: 1, p: 1, t0: 360, t1: 1340, ayahEnd: false, surah: 'المعارج: ١' },
  'بَطْشَ': { s: 85, a: 12, p: 2, t0: 1420, t1: 2530, ayahEnd: false, surah: 'البروج: ١٢' },
  'خَلَقَ': { s: 96, a: 2, p: 1, t0: 230, t1: 1200, ayahEnd: false, surah: 'العلق: ٢' },
  'كَتَبَ': { s: 6, a: 12, p: 9, t0: 13880, t1: 14755, ayahEnd: false, surah: 'الأنعام: ١٢' },
  'سَلَامٌ': { s: 97, a: 5, p: 1, t0: 270, t1: 1940, ayahEnd: false, surah: 'القدر: ٥' },
  'كِتَابٌ': { s: 6, a: 92, p: 2, t0: 2200, t1: 4115, ayahEnd: true, surah: 'الأنعام: ٩٢' },
  'الْقَمَرُ': { s: 54, a: 1, p: 4, t0: 6960, t1: 8670, ayahEnd: true, surah: 'القمر: ١' },
  'عِلْمًا': { s: 20, a: 114, p: 17, t0: 26110, t1: 27590, ayahEnd: true, surah: 'طه: ١١٤' },
  'حَكِيمٌ': { s: 15, a: 25, p: 6, t0: 8770, t1: 10530, ayahEnd: false, surah: 'الحجر: ٢٥' },
  'صِرَاطٍ': { s: 42, a: 52, p: 26, t0: 47790, t1: 50550, ayahEnd: false, surah: 'الشورى: ٥٢' },
};
