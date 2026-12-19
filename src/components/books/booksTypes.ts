export type PdfBookCategoryFilter =
  | 'all'
  | 'tajweed'
  | 'noor_bayan'
  | 'mutoon'
  | 'worksheets'
  | 'general';

export type PdfBookCategory = Exclude<PdfBookCategoryFilter, 'all'>;

export type PdfBookDirection = 'rtl' | 'ltr';

export type PdfViewMode = 'continuous' | 'single' | 'spread';

export type PdfPaperTheme = 'white' | 'sepia' | 'night';

export type PdfFitMode = 'width' | 'page';

export type PdfRotation = 0 | 90 | 180 | 270;

export interface PdfBookMeta {
  id: string;
  title: string;
  category: PdfBookCategory;
  pageCount: number;
  lastPage: number;
  direction: PdfBookDirection;
  viewMode: PdfViewMode;
  paperTheme: PdfPaperTheme;
  fitMode?: PdfFitMode;
  rotation?: PdfRotation;
  zoom: number;
  bookmarks: number[];
  bookmarkNotes?: Record<number, string>;
  coverDataUrl: string | null;
  fileName: string;
  fileSize: number;
  addedAt: number;
  lastOpenedAt: number;
}

export interface PdfSearchMatch {
  id: string;
  pageNumber: number;
  snippet: string;
  matchCount: number;
}

export interface PdfOutlineItem {
  id: string;
  title: string;
  pageNumber: number | null;
  items: PdfOutlineItem[];
}

export interface PdfBooksSummaryCache {
  count: number;
  lastBookId?: string;
  lastBookTitle?: string;
  lastBookPage?: number;
  lastBookPages?: number;
}

export const PDF_CATEGORY_OPTIONS: ReadonlyArray<{ id: PdfBookCategoryFilter; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'tajweed', label: 'التجويد' },
  { id: 'noor_bayan', label: 'نور البيان والتأسيس' },
  { id: 'mutoon', label: 'المتون والكتب' },
  { id: 'worksheets', label: 'أوراق العمل' },
  { id: 'general', label: 'مراجع عامة' },
];

export function getPdfCategoryLabel(category: PdfBookCategory): string {
  const found = PDF_CATEGORY_OPTIONS.find((item) => item.id === category);
  return found ? found.label : 'مراجع عامة';
}

export function formatPdfFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ك.ب';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

export function inferPdfBookCategory(title: string): PdfBookCategory {
  const normalized = title.toLowerCase();
  if (/تجويد|تحفة|جزرية|أحكام|مخارج|صفات|tajweed/.test(normalized)) return 'tajweed';
  if (/نور|بيان|فتح|تأسيس|حروف|قراءة|بغدادية|قاعدة|noor|qaida/.test(normalized)) {
    return 'noor_bayan';
  }
  if (/متن|متون|أصول|عقيدة|فقه|حديث|تفسير|شرح/.test(normalized)) return 'mutoon';
  if (/ورقة|تدريب|تمرين|نشاط|اختبار|واجب|worksheet/.test(normalized)) return 'worksheets';
  return 'general';
}

export function inferPdfBookDirection(title: string): PdfBookDirection {
  const hasArabic = /[\u0600-\u06FF]/.test(title);
  return hasArabic ? 'rtl' : 'ltr';
}
