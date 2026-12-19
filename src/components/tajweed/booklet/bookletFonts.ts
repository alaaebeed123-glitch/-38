const BOOKLET_FONT_SAMPLE = 'حق تلاوته الحروف اللثوية ثُمَّ لَتُسْـَٔلُنَّ نَاظِرَةٌ ذَرَّةٍ ث ذ ظ';

const BOOKLET_FONT_DESCRIPTORS: ReadonlyArray<string> = [
  '400 20px "IBM Plex Sans Arabic"',
  '700 24px "IBM Plex Sans Arabic"',
  '400 20px "Noto Naskh Arabic"',
  '700 20px "Noto Naskh Arabic"',
  '400 24px "Amiri"',
  '700 58px "Amiri"',
  '400 20px "UthmanicHafs"',
  '400 20px "Amiri Quran"',
  '600 14px "Cairo"',
  '700 14px "Cairo"',
  '800 16px "Cairo"',
  '900 20px "Cairo"',
  '900 28px "Zain"',
  '900 28px "Kufam"',
];

export async function ensureTajweedBookletFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;

  try {
    if (typeof document.fonts.load === 'function') {
      await Promise.all(
        BOOKLET_FONT_DESCRIPTORS.map((descriptor) =>
          document.fonts.load(descriptor, BOOKLET_FONT_SAMPLE).catch(() => undefined)
        )
      );
    }
    await document.fonts.ready;
  } catch {
    // Proceed even if a remote font fails offline
  }
}
