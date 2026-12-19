export const BOOKLET_A4_WIDTH = 794;
export const BOOKLET_A4_HEIGHT = 1123;
export const MAX_SINGLE_PAGE_HOMEWORK_AYAHS = 4;
export const MAX_QURAN_AYAH_LINES = 2;

export type BookletOverflowCode =
  | 'VERTICAL_OVERFLOW'
  | 'HORIZONTAL_OVERFLOW'
  | 'ELEMENT_CLIPPED'
  | 'AYAH_TOO_LONG';

export interface BookletLayoutIssue {
  pageNumber: number;
  code: BookletOverflowCode;
  message: string;
}

export interface BookletLayoutValidationResult {
  valid: boolean;
  issues: BookletLayoutIssue[];
}

function getPageScale(pageEl: HTMLElement): { scaleX: number; scaleY: number } {
  const rect = pageEl.getBoundingClientRect();
  const offsetW = pageEl.offsetWidth || BOOKLET_A4_WIDTH;
  const offsetH = pageEl.offsetHeight || BOOKLET_A4_HEIGHT;
  const scaleX = rect.width > 0 && offsetW > 0 ? rect.width / offsetW : 1;
  const scaleY = rect.height > 0 && offsetH > 0 ? rect.height / offsetH : 1;
  return {
    scaleX: scaleX > 0 ? scaleX : 1,
    scaleY: scaleY > 0 ? scaleY : 1,
  };
}

function countRenderedTextLines(el: HTMLElement): number {
  if (typeof document === 'undefined') return 1;
  const textTarget = el.querySelector<HTMLElement>('.tajweed-bk-hl-text') ?? el;
  const firstNode = textTarget.firstChild;
  if (!firstNode || firstNode.nodeType !== Node.TEXT_NODE) {
    const computed = window.getComputedStyle(el);
    const lh = parseFloat(computed.lineHeight) || 28;
    return Math.max(1, Math.round(el.getBoundingClientRect().height / lh));
  }

  try {
    const range = document.createRange();
    range.selectNodeContents(firstNode);
    const rects = range.getClientRects();
    const linesTop: number[] = [];
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r.width <= 0.5 || r.height <= 0.5) continue;
      const existing = linesTop.find((top) => Math.abs(top - r.top) < r.height * 0.55);
      if (existing === undefined) {
        linesTop.push(r.top);
      }
    }
    return Math.max(1, linesTop.length);
  } catch {
    return 1;
  }
}

export function isBookletPageOverflowing(pageEl: HTMLElement): boolean {
  const { scaleY } = getPageScale(pageEl);
  const pageRect = pageEl.getBoundingClientRect();
  const pageLimitH = pageEl.clientHeight || BOOKLET_A4_HEIGHT;
  const innerEl = pageEl.querySelector<HTMLElement>('.tajweed-bk-page-inner');

  if (pageEl.scrollHeight > pageLimitH + 2) {
    return true;
  }
  if (innerEl && innerEl.scrollHeight > innerEl.clientHeight + 2) {
    return true;
  }

  const innerSections = innerEl
    ? Array.from(innerEl.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
    : [];

  for (const section of innerSections) {
    const secRect = section.getBoundingClientRect();
    const normalizedBottom = (secRect.bottom - pageRect.top) / scaleY;
    if (normalizedBottom > pageLimitH - 3) {
      return true;
    }
  }

  return false;
}

export function validateTajweedBookletPages(pages: HTMLElement[]): BookletLayoutValidationResult {
  const issues: BookletLayoutIssue[] = [];

  pages.forEach((pageEl, index) => {
    const pageNumber = Number(pageEl.dataset.bookletPage || index + 1);
    const { scaleY } = getPageScale(pageEl);
    const pageRect = pageEl.getBoundingClientRect();
    const pageLimitW = pageEl.clientWidth || BOOKLET_A4_WIDTH;
    const pageLimitH = pageEl.clientHeight || BOOKLET_A4_HEIGHT;
    const innerEl = pageEl.querySelector<HTMLElement>('.tajweed-bk-page-inner');

    if (pageEl.scrollWidth > pageLimitW + 2) {
      issues.push({
        pageNumber,
        code: 'HORIZONTAL_OVERFLOW',
        message: `يوجد تجاوز أفقي في محتوى الصفحة ${pageNumber} قد يسبب قصّ الحواف.`,
      });
    }

    const overflowPx = Math.max(
      pageEl.scrollHeight - pageLimitH,
      innerEl ? innerEl.scrollHeight - innerEl.clientHeight : 0
    );

    if (overflowPx > 2) {
      issues.push({
        pageNumber,
        code: 'VERTICAL_OVERFLOW',
        message: `محتوى الصفحة ${pageNumber} أطول من مقاس A4 بمقدار ${Math.round(overflowPx)} بكسل.`,
      });
    }

    const innerSections = innerEl
      ? Array.from(innerEl.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
      : [];

    for (const section of innerSections) {
      const secRect = section.getBoundingClientRect();
      const normalizedBottom = (secRect.bottom - pageRect.top) / scaleY;
      if (normalizedBottom > pageLimitH - 2) {
        const label = section.classList.contains('tajweed-bk-home-check')
          ? 'خانة التقييم وتوقيع المعلم'
          : section.classList.contains('tajweed-bk-footer')
            ? 'تذييل الصفحة'
            : 'أحد صناديق الصفحة';
        issues.push({
          pageNumber,
          code: 'ELEMENT_CLIPPED',
          message: `${label} في الصفحة ${pageNumber} يتجاوز الحد السفلي للطباعة.`,
        });
        break;
      }
    }

    const ayahTexts = Array.from(pageEl.querySelectorAll<HTMLElement>('.tajweed-bk-ayah-text'));
    for (const ayahEl of ayahTexts) {
      const lines = countRenderedTextLines(ayahEl);
      if (lines > MAX_QURAN_AYAH_LINES) {
        issues.push({
          pageNumber,
          code: 'AYAH_TOO_LONG',
          message: `إحدى الآيات في الصفحة ${pageNumber} امتدت إلى ${lines} أسطر (الحد المسموح سطران).`,
        });
        break;
      }
    }
  });

  return {
    valid: issues.length === 0,
    issues,
  };
}
