import { jsPDF } from 'jspdf';
import { domToCanvas } from 'modern-screenshot';
import {
  drawAppleHighlighterStroke,
  drawApplePenStroke,
  type RenderTransform,
} from './strokeEngine';
import type { AnnotationStroke } from './types';
import { resolveCaptureScale } from '../../utils/captureScale';

export { resolveCaptureScale };

export type ExportFileFormat = 'pdf' | 'png';

export interface PdfExportTarget {
  surfaceId: string;
  strokes: ReadonlyArray<AnnotationStroke>;
  pageElement: HTMLElement | null;
  overlayElement: HTMLElement | null;
  isBounded: boolean;
  backgroundHex?: string;
  fallbackHlCanvas?: HTMLCanvasElement | null;
  fallbackPenCanvas?: HTMLCanvasElement | null;
  includeAnnotations?: boolean;
}

export interface SurfaceExportOptions {
  format?: ExportFileFormat;
  filename?: string;
  includeAnnotations?: boolean;
}

export interface MultiPagePdfExportOptions {
  totalPages: number;
  renderPage: (index: number) => Promise<PdfExportTarget | null>;
  filename: string;
  includeAnnotations?: boolean;
  onProgress?: (current: number, total: number) => void;
}

const EMBEDDABLE_FONT_FAMILIES = new Set([
  'cairo',
  'ibm plex sans arabic',
  'amiri',
  'amiri quran',
  'tajawal',
  'lemonada',
  'alyamama',
  'baloo bhaijaan 2',
  'scheherazade new',
  'noto naskh arabic',
  'reem kufi',
  'almarai',
  'zain',
  'kufam',
]);

let cachedFontsCssPromise: Promise<string> | null = null;
let cachedBookletFontsCssPromise: Promise<string> | null = null;

const BOOKLET_FONT_FAMILIES = new Set([
  'cairo',
  'noto naskh arabic',
  'zain',
  'kufam',
  'amiri',
  'amiri quran',
]);

function shouldKeepUnicodeRange(unicodeRange: string | undefined): boolean {
  if (!unicodeRange) return true;
  const upper = unicodeRange.toUpperCase();
  return (
    upper.includes('U+06') ||
    upper.includes('U+075') ||
    upper.includes('U+08A') ||
    upper.includes('U+FB5') ||
    upper.includes('U+FE7') ||
    upper.includes('U+0000') ||
    upper.includes('U+0020') ||
    upper.includes('U+0030') ||
    upper.includes('U+0041') ||
    upper.includes('U+0061') ||
    upper.includes('U+0-FF') ||
    upper.includes('U+200') ||
    upper.includes('U+201') ||
    upper.includes('U+202')
  );
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to convert font blob to data URL.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

async function fetchAsDataUrl(url: string, timeoutMs = 8000): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const blob = await response.blob();
    return await blobToDataUrl(blob);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchAsText(url: string, timeoutMs = 8000): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

interface ParsedFontFaceEntry {
  rawFamily: string;
  familyName: string;
  srcVal: string;
  fontWeight: string;
  fontStyle: string;
  unicodeRange: string;
  baseHref: string;
  rawCssText?: string;
}

function parseFontFaceBlocksFromCssText(cssText: string, baseHref: string): ParsedFontFaceEntry[] {
  const entries: ParsedFontFaceEntry[] = [];
  const blockRe = /@font-face\s*\{([^}]*)\}/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(cssText)) !== null) {
    const body = match[1];
    const familyMatch = body.match(/font-family\s*:\s*([^;]+)/i);
    const srcMatch = body.match(/src\s*:\s*([^;]+)/i);
    if (!familyMatch || !srcMatch) continue;
    const rawFamily = familyMatch[1].trim();
    const familyName = rawFamily.replace(/["']/g, '').trim().toLowerCase();
    const srcVal = srcMatch[1].trim();
    const weightMatch = body.match(/font-weight\s*:\s*([^;]+)/i);
    const styleMatch = body.match(/font-style\s*:\s*([^;]+)/i);
    const rangeMatch = body.match(/unicode-range\s*:\s*([^;]+)/i);
    entries.push({
      rawFamily,
      familyName,
      srcVal,
      fontWeight: weightMatch ? weightMatch[1].trim() : 'normal',
      fontStyle: styleMatch ? styleMatch[1].trim() : 'normal',
      unicodeRange: rangeMatch ? rangeMatch[1].trim() : '',
      baseHref,
      rawCssText: match[0],
    });
  }
  return entries;
}

async function buildEmbeddedFontsCss(allowedFamilies: ReadonlySet<string> = EMBEDDABLE_FONT_FAMILIES): Promise<string> {
  const rules: string[] = [];

  // Always embed local UthmanicHafs woff2 first so Quranic script never falls back to system fonts
  const hafsDataUrl = await fetchAsDataUrl('/fonts/hafs.18.woff2', 10000);
  if (hafsDataUrl) {
    rules.push(
      `@font-face { font-family: 'UthmanicHafs'; src: url('${hafsDataUrl}') format('woff2'); font-weight: 100 900; font-style: normal; }`
    );
  }

  const collectedEntries: ParsedFontFaceEntry[] = [];
  const styleSheets = Array.from(document.styleSheets);
  const blockedSheetFetches: Promise<void>[] = [];

  for (const sheet of styleSheets) {
    const baseHref = sheet.href || window.location.href;
    let cssRules: CSSRuleList | null = null;
    try {
      cssRules = sheet.cssRules;
    } catch {
      cssRules = null;
    }

    if (cssRules) {
      for (const rule of Array.from(cssRules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const rawFamily = rule.style.getPropertyValue('font-family');
        const familyName = rawFamily.replace(/["']/g, '').trim().toLowerCase();
        const srcVal = rule.style.getPropertyValue('src');
        if (!srcVal) continue;
        collectedEntries.push({
          rawFamily,
          familyName,
          srcVal,
          fontWeight: rule.style.getPropertyValue('font-weight') || 'normal',
          fontStyle: rule.style.getPropertyValue('font-style') || 'normal',
          unicodeRange: rule.style.getPropertyValue('unicode-range') || '',
          baseHref,
          rawCssText: rule.cssText,
        });
      }
    } else if (sheet.href) {
      const sheetUrl = sheet.href;
      blockedSheetFetches.push(
        fetchAsText(sheetUrl, 6000).then((text) => {
          if (!text) return;
          collectedEntries.push(...parseFontFaceBlocksFromCssText(text, sheetUrl));
        })
      );
    }
  }

  if (blockedSheetFetches.length > 0) {
    await Promise.all(blockedSheetFetches);
  }

  const fontTasks: Promise<void>[] = [];
  const seenKeys = new Set<string>();
  const embeddedFamilies = new Set<string>();

  for (const entry of collectedEntries) {
    if (!allowedFamilies.has(entry.familyName)) continue;
    if (!shouldKeepUnicodeRange(entry.unicodeRange)) continue;

    const urlMatches = Array.from(
      entry.srcVal.matchAll(/url\((['"]?)([^'")]+)\1\)(?:\s*format\((['"]?)([^'")]+)\3\))?/g)
    );
    if (urlMatches.length === 0) continue;

    const preferred =
      urlMatches.find((m) => (m[4] || '').toLowerCase() === 'woff2' || m[2].includes('.woff2')) ??
      urlMatches.find((m) => (m[4] || '').toLowerCase() === 'woff' || m[2].includes('.woff')) ??
      urlMatches[0];
    const rawUrl = preferred[2];
    const matchedFormat =
      preferred[4] || (rawUrl.includes('.woff2') ? 'woff2' : rawUrl.includes('.woff') ? 'woff' : '');
    if (!rawUrl) continue;

    if (rawUrl.startsWith('data:')) {
      if (entry.rawCssText) {
        rules.push(entry.rawCssText);
        embeddedFamilies.add(entry.familyName);
      }
      continue;
    }

    let resolvedUrl = rawUrl;
    try {
      resolvedUrl = new URL(rawUrl, entry.baseHref).toString();
    } catch {
      // keep rawUrl
    }

    const dedupeKey = `${entry.familyName}|${entry.fontWeight}|${entry.fontStyle}|${entry.unicodeRange}|${resolvedUrl}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const formatClause = matchedFormat ? ` format('${matchedFormat}')` : '';
    const rangeCss = entry.unicodeRange ? ` unicode-range: ${entry.unicodeRange};` : '';

    fontTasks.push(
      fetchAsDataUrl(resolvedUrl, 6000).then((dataUrl) => {
        if (!dataUrl) return;
        embeddedFamilies.add(entry.familyName);
        rules.push(
          `@font-face { font-family: ${entry.rawFamily}; src: url('${dataUrl}')${formatClause}; font-weight: ${entry.fontWeight}; font-style: ${entry.fontStyle};${rangeCss} }`
        );
      })
    );
  }

  await Promise.all(fontTasks);

  // Guarantee local Noto Naskh Arabic fallback if Google Fonts stylesheet failed or timed out
  if (allowedFamilies.has('noto naskh arabic') && !embeddedFamilies.has('noto naskh arabic')) {
    const [naskhReg, naskhBold] = await Promise.all([
      fetchAsDataUrl('/fonts/NotoNaskhArabic-Regular.ttf', 8000),
      fetchAsDataUrl('/fonts/NotoNaskhArabic-Bold.ttf', 8000),
    ]);
    if (naskhReg) {
      rules.push(
        `@font-face { font-family: 'Noto Naskh Arabic'; src: url('${naskhReg}') format('truetype'); font-weight: 400; font-style: normal; }`
      );
    }
    if (naskhBold) {
      rules.push(
        `@font-face { font-family: 'Noto Naskh Arabic'; src: url('${naskhBold}') format('truetype'); font-weight: 700; font-style: normal; }`
      );
    }
  }

  return rules.join('\n');
}

export function getEmbeddedFontsCssText(): Promise<string> {
  if (!cachedFontsCssPromise) {
    cachedFontsCssPromise = buildEmbeddedFontsCss(EMBEDDABLE_FONT_FAMILIES).catch(() => {
      cachedFontsCssPromise = null;
      return '';
    });
  }
  return cachedFontsCssPromise;
}

function getBookletEmbeddedFontsCssText(): Promise<string> {
  if (!cachedBookletFontsCssPromise) {
    cachedBookletFontsCssPromise = buildEmbeddedFontsCss(BOOKLET_FONT_FAMILIES).catch(() => {
      cachedBookletFontsCssPromise = null;
      return '';
    });
  }
  return cachedBookletFontsCssPromise;
}

function shouldIncludeDomNode(node: Node): boolean {
  if (!(node instanceof Element)) return true;
  if (node.hasAttribute('data-annotation-ui')) return false;
  const cl = node.classList;
  if (
    cl.contains('annotation-surface') ||
    cl.contains('annotation-tape-hotspot') ||
    cl.contains('global-annotation-stage') ||
    cl.contains('global-annotation-canvas') ||
    cl.contains('global-laser-canvas') ||
    cl.contains('annotation-tool-cursor') ||
    cl.contains('mushaf-liquid-lens-backdrop') ||
    cl.contains('apple-palette-anchor') ||
    cl.contains('audio-dock-portal')
  ) {
    return false;
  }
  return true;
}

export function buildExportFilename(surfaceId: string, format: ExportFileFormat = 'pdf'): string {
  const ext = format === 'png' ? 'png' : 'pdf';
  const mushafMatch = surfaceId.match(/^mushaf:page:(\d+)$/);
  if (mushafMatch) {
    return `safara-mushaf-page-${mushafMatch[1]}.${ext}`;
  }
  const wbMatch = surfaceId.match(/^whiteboard:page:(.+)$/);
  if (wbMatch) {
    const cleanId = wbMatch[1].replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'board';
    return `safara-whiteboard-${cleanId}.${ext}`;
  }
  const safeName =
    surfaceId
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'page';
  return `safara-${safeName}.${ext}`;
}

function ensureExtension(filename: string, ext: ExportFileFormat): string {
  const clean = filename.trim() || `safara-export.${ext}`;
  const lower = clean.toLowerCase();
  if (lower.endsWith(`.${ext}`)) return clean;
  return `${clean.replace(/\.(pdf|png)$/i, '')}.${ext}`;
}

export async function ensureBrowserFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  try {
    await document.fonts.ready;
  } catch {
    // Proceed even if a remote font failed to load
  }
}

export async function downloadCanvasAsPng(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((result) => resolve(result), 'image/png');
    } catch {
      resolve(null);
    }
  });

  const a = document.createElement('a');
  a.download = filename;
  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    return;
  }

  a.href = canvas.toDataURL('image/png');
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export interface CaptureElementExtraOptions {
  onCloneNode?: (cloned: Node) => void | Promise<void>;
  rootStyle?: Partial<CSSStyleDeclaration>;
}

const FIXED_GEOMETRY_BOOKLET_CLASSES = new Set([
  'tajweed-bk-page',
  'tajweed-bk-royal-sheen',
  'tajweed-bk-safara-brand',
  'safara-brand-container',
  'safara-brand-inner',
  'safara-book-symbol',
  'safara-book-svg-element',
  'safara-tashkeel-layer',
  'safara-gold-mark',
  'mark-fatha-svg',
  'mark-crown-svg',
  'tajweed-bk-sec-bar',
  'tajweed-bk-pair-badge',
  'tajweed-bk-pair-confused',
  'tajweed-bk-neq',
  'tajweed-bk-summary-num',
  'tajweed-bk-ex-num',
  'tajweed-bk-pool-tile',
  'tajweed-bk-word-check',
  'tajweed-bk-choice-circle',
  'tajweed-bk-count-slot',
  'tajweed-bk-hw-write-line',
  'tajweed-bk-write-line',
  'tajweed-bk-sign-dash',
  'tajweed-bk-notes-line',
  'tajweed-bk-student-box',
  'tajweed-bk-makhraj-frame',
  'tajweed-bk-hl-box',
  'tajweed-bk-solved-mark',
  'tajweed-bk-ih-diamond',
  'tajweed-bk-ih-line',
  'tajweed-bk-explain-divider',
  'tajweed-bk-compare-divider',
]);

function prepareTajweedBookletClone(clonedRoot: Node): void {
  if (!(clonedRoot instanceof HTMLElement)) return;

  clonedRoot.style.setProperty('width', '794px', 'important');
  clonedRoot.style.setProperty('height', '1123px', 'important');
  clonedRoot.style.setProperty('direction', 'rtl', 'important');
  clonedRoot.style.setProperty('text-align', 'right', 'important');
  clonedRoot.style.setProperty('box-sizing', 'border-box', 'important');

  // Unfreeze modern-screenshot's subpixel inline-size / block-size / width / height
  // on fluid layout containers and text blocks so SVG <foreignObject> never wraps or clips.
  const allHtml = Array.from(clonedRoot.querySelectorAll<HTMLElement>('*'));
  for (const node of allHtml) {
    if (node instanceof SVGElement) continue;
    if (node.closest('.tajweed-bk-safara-brand')) continue;
    const isFixedGeometry = Array.from(node.classList).some((cls) =>
      FIXED_GEOMETRY_BOOKLET_CLASSES.has(cls)
    );
    if (isFixedGeometry) continue;

    node.style.removeProperty('inline-size');
    node.style.removeProperty('block-size');
    node.style.removeProperty('min-inline-size');
    node.style.removeProperty('max-inline-size');
    node.style.removeProperty('min-block-size');
    node.style.removeProperty('max-block-size');

    const tag = node.tagName;
    if (
      tag === 'SPAN' ||
      tag === 'P' ||
      tag === 'H1' ||
      tag === 'H2' ||
      tag === 'H3' ||
      tag === 'STRONG' ||
      node.classList.contains('tajweed-bk-hl-wrap') ||
      node.classList.contains('tajweed-bk-hl-text') ||
      node.classList.contains('tajweed-bk-ex-head-text') ||
      node.classList.contains('tajweed-bk-rule-reminder') ||
      node.classList.contains('tajweed-bk-teacher-notes') ||
      node.classList.contains('tajweed-bk-rule-text') ||
      node.classList.contains('tajweed-bk-ayah-text') ||
      node.classList.contains('tajweed-bk-makhraj-caption') ||
      node.classList.contains('tajweed-bk-def-box') ||
      node.classList.contains('tajweed-bk-def-statement') ||
      node.classList.contains('tajweed-bk-def-makhraj-row') ||
      node.classList.contains('tajweed-bk-card') ||
      node.classList.contains('tajweed-bk-home-check') ||
      node.classList.contains('tajweed-bk-ayah-row') ||
      node.classList.contains('tajweed-bk-word-item') ||
      node.classList.contains('tajweed-bk-contrast-pair') ||
      node.classList.contains('tajweed-bk-contrast-opt') ||
      node.classList.contains('tajweed-bk-home-sign') ||
      node.classList.contains('tajweed-bk-footer')
    ) {
      node.style.setProperty('width', 'auto', 'important');
      node.style.setProperty('height', 'auto', 'important');
    }
  }

  // Keep single-line labels, badges, and isolated Arabic words on one line
  const nowrapAutoEls = clonedRoot.querySelectorAll<HTMLElement>(
    [
      '.safara-main-letters',
      '.safara-tashkeel-layer',
      '.tajweed-bk-doc-kicker',
      '.tajweed-bk-doc-meta',
      '.tajweed-bk-cont-title',
      '.tajweed-bk-cont-kicker',
      '.tajweed-bk-sec-heading',
      '.tajweed-bk-def-makhraj-tag',
      '.tajweed-bk-glyph-name',
      '.tajweed-bk-vowels-pill',
      '.tajweed-bk-pair-vs',
      '.tajweed-bk-pair-confused',
      '.tajweed-bk-subhead span',
      '.tajweed-bk-mode-tag',
      '.tajweed-bk-hw-student-inline',
      '.tajweed-bk-contrast-tag',
      '.tajweed-bk-surah-label',
      '.tajweed-bk-count-box',
      '.tajweed-bk-home-label',
      '.tajweed-bk-stars-row',
      '.tajweed-bk-sign-line',
      '.tajweed-bk-page-num',
      '.tajweed-bk-ayah-sep',
      '.tajweed-bk-pair-word',
      '.tajweed-bk-contrast-word',
    ].join(', ')
  );

  nowrapAutoEls.forEach((node) => {
    node.style.setProperty('white-space', 'nowrap', 'important');
  });

  // Preserve exact RTL bidi ordering & avoid font-kerning drift on Arabic script
  const rtlBidiEls = clonedRoot.querySelectorAll<HTMLElement>(
    [
      '.tajweed-bk-page-inner',
      '.tajweed-bk-ex-title',
      '.tajweed-bk-ex-inst',
      '.tajweed-bk-rule-text',
      '.tajweed-bk-ayah-text',
      '.tajweed-bk-hl-wrap',
      '.tajweed-bk-footer',
    ].join(', ')
  );
  rtlBidiEls.forEach((node) => {
    node.style.setProperty('direction', 'rtl', 'important');
    node.style.setProperty('unicode-bidi', 'embed', 'important');
  });

  const arabicScriptEls = clonedRoot.querySelectorAll<HTMLElement>(
    [
      '.tajweed-bk-pair-word',
      '.tajweed-bk-char-hl',
      '.tajweed-bk-word-text',
      '.tajweed-bk-contrast-word',
      '.tajweed-bk-ayah-text',
      '.tajweed-bk-hl-wrap',
      '.tajweed-bk-hl-text',
    ].join(', ')
  );
  arabicScriptEls.forEach((node) => {
    node.style.setProperty('font-kerning', 'auto', 'important');
  });
}

export async function captureElementCanvas(
  el: HTMLElement,
  width: number,
  height: number,
  scale: number,
  backgroundColor: string,
  filterFn?: (node: Node) => boolean,
  extraOptions?: CaptureElementExtraOptions
): Promise<HTMLCanvasElement> {
  const isTajweedBooklet = el.classList.contains('tajweed-bk-page');
  const isFlatBoundedStage =
    el.classList.contains('mushaf-page-sheet') ||
    el.classList.contains('wb-stage') ||
    el.classList.contains('report-sheet-paper') ||
    isTajweedBooklet;
  const fontsCss = isTajweedBooklet
    ? await getBookletEmbeddedFontsCssText()
    : await getEmbeddedFontsCssText();

  const mergedStyle: Record<string, string> = isFlatBoundedStage
    ? {
        margin: '0',
        borderRadius: '0',
        boxShadow: 'none',
      }
    : {
        margin: '0',
      };

  if (extraOptions?.rootStyle) {
    for (const [k, v] of Object.entries(extraOptions.rootStyle)) {
      if (typeof v === 'string') {
        mergedStyle[k] = v;
      }
    }
  }

  const composedOnCloneNode =
    isTajweedBooklet || extraOptions?.onCloneNode
      ? async (cloned: Node) => {
          if (isTajweedBooklet) {
            prepareTajweedBookletClone(cloned);
          }
          if (extraOptions?.onCloneNode) {
            await extraOptions.onCloneNode(cloned);
          }
        }
      : undefined;

  const baseOptions = {
    scale,
    width,
    height,
    backgroundColor,
    ...(filterFn ? { filter: filterFn } : {}),
    ...(composedOnCloneNode ? { onCloneNode: composedOnCloneNode } : {}),
    maximumCanvasSize: 16384,
    timeout: 15000,
    style: mergedStyle as Partial<CSSStyleDeclaration>,
  };

  try {
    return await domToCanvas(el, {
      ...baseOptions,
      font: fontsCss ? { cssText: fontsCss } : false,
    });
  } catch (err) {
    console.warn('[pdfExport] Retrying DOM capture without external font embedding:', err);
    return await domToCanvas(el, {
      ...baseOptions,
      font: false,
    });
  }
}

function isIncludedInClone(node: Element, root: Element): boolean {
  let cur: Element | null = node;
  while (cur && cur !== root) {
    if (!shouldIncludeDomNode(cur)) return false;
    cur = cur.parentElement;
  }
  return true;
}

function flattenMatrix3dTransform(transformVal: string): string | null {
  if (!transformVal || !transformVal.includes('matrix3d(') || typeof DOMMatrix === 'undefined') {
    return null;
  }
  try {
    const m = new DOMMatrix(transformVal);
    return `matrix(${m.a}, ${m.b}, ${m.c}, ${m.d}, ${m.e}, ${m.f})`;
  } catch {
    return null;
  }
}

function prepareUnboundedCaptureClone(sourceRoot: HTMLElement, clonedRoot: Node): void {
  if (!(clonedRoot instanceof HTMLElement)) return;

  clonedRoot.style.setProperty('isolation', 'auto', 'important');
  clonedRoot.style.setProperty('overflow-x', 'clip', 'important');
  clonedRoot.style.setProperty('overflow-y', 'visible', 'important');

  // Hide global chrome (#main-header & #main-footer) in-place with opacity/visibility
  // so element layout & annotation anchor coordinates remain 100% unchanged.
  const chromeEls = clonedRoot.querySelectorAll<HTMLElement>(
    '#main-header, header.main-app-header, #main-footer, footer'
  );
  chromeEls.forEach((chromeEl) => {
    chromeEl.style.setProperty('opacity', '0', 'important');
    chromeEl.style.setProperty('visibility', 'hidden', 'important');
    chromeEl.style.setProperty('pointer-events', 'none', 'important');
  });

  // Sync live form controls (<select>, <textarea>, <input>) into the cloned XHTML tree
  const origSelects = Array.from(sourceRoot.querySelectorAll<HTMLSelectElement>('select')).filter((el) =>
    isIncludedInClone(el, sourceRoot)
  );
  const clonedSelects = Array.from(clonedRoot.querySelectorAll<HTMLSelectElement>('select'));
  for (let i = 0; i < Math.min(origSelects.length, clonedSelects.length); i++) {
    const orig = origSelects[i];
    const cloned = clonedSelects[i];
    const origOpts = Array.from(orig.options);
    const clonedOpts = Array.from(cloned.options);
    const selectedLabel = orig.selectedOptions[0]?.textContent?.trim() ?? '';

    for (let j = 0; j < Math.min(origOpts.length, clonedOpts.length); j++) {
      const isSel = origOpts[j].selected;
      clonedOpts[j].selected = isSel;
      if (isSel) {
        clonedOpts[j].setAttribute('selected', 'selected');
      } else {
        clonedOpts[j].removeAttribute('selected');
      }
    }
    cloned.selectedIndex = orig.selectedIndex;
    cloned.value = orig.value;

    // For custom-styled appearance:none selects (e.g. level/surah selectors with a sibling chevron),
    // replace with a static box carrying the exact computed styling & dimensions so Chrome <foreignObject>
    // never clips RTL Arabic options or falls back to OS chrome.
    const origCs = window.getComputedStyle(orig);
    const appearance = origCs.appearance || origCs.getPropertyValue('-webkit-appearance');
    if (appearance === 'none' && cloned.parentElement) {
      const box = cloned.ownerDocument.createElement('div');
      box.style.cssText = cloned.style.cssText;
      const origRect = orig.getBoundingClientRect();
      if (origRect.width > 0 && origRect.height > 0) {
        box.style.setProperty('width', `${origRect.width}px`, 'important');
        box.style.setProperty('height', `${origRect.height}px`, 'important');
      }
      box.style.setProperty('display', 'inline-flex', 'important');
      box.style.setProperty('align-items', 'center', 'important');
      box.style.setProperty(
        'justify-content',
        origCs.textAlign === 'center' ? 'center' : 'flex-start',
        'important'
      );
      box.style.setProperty('white-space', 'nowrap', 'important');
      box.style.setProperty('overflow', 'hidden', 'important');
      box.style.setProperty('text-overflow', 'ellipsis', 'important');
      box.style.setProperty('box-sizing', 'border-box', 'important');
      box.textContent = selectedLabel;
      cloned.parentElement.replaceChild(box, cloned);
    }
  }

  const origTextareas = Array.from(sourceRoot.querySelectorAll<HTMLTextAreaElement>('textarea')).filter((el) =>
    isIncludedInClone(el, sourceRoot)
  );
  const clonedTextareas = Array.from(clonedRoot.querySelectorAll<HTMLTextAreaElement>('textarea'));
  for (let i = 0; i < Math.min(origTextareas.length, clonedTextareas.length); i++) {
    const orig = origTextareas[i];
    const cloned = clonedTextareas[i];
    cloned.value = orig.value;
    cloned.textContent = orig.value;
  }

  const origInputs = Array.from(sourceRoot.querySelectorAll<HTMLInputElement>('input')).filter((el) =>
    isIncludedInClone(el, sourceRoot)
  );
  const clonedInputs = Array.from(clonedRoot.querySelectorAll<HTMLInputElement>('input'));
  for (let i = 0; i < Math.min(origInputs.length, clonedInputs.length); i++) {
    const orig = origInputs[i];
    const cloned = clonedInputs[i];
    if (orig.type === 'checkbox' || orig.type === 'radio') {
      cloned.checked = orig.checked;
      if (orig.checked) {
        cloned.setAttribute('checked', 'checked');
      } else {
        cloned.removeAttribute('checked');
      }
    } else {
      cloned.value = orig.value;
      cloned.setAttribute('value', orig.value);
    }
  }

  // Ensure nav.tabs does not clip active white pill glow when tabs already fit horizontally
  const origTabsNav = sourceRoot.querySelector<HTMLElement>('nav.tabs');
  const clonedTabsNav = clonedRoot.querySelector<HTMLElement>('nav.tabs');
  if (origTabsNav && clonedTabsNav && origTabsNav.scrollWidth <= origTabsNav.clientWidth + 2) {
    clonedTabsNav.style.setProperty('overflow', 'visible', 'important');
    clonedTabsNav.style.setProperty('overflow-x', 'visible', 'important');
    clonedTabsNav.style.setProperty('overflow-y', 'visible', 'important');
  }

  // Normalize SVG <foreignObject> hazards across all cloned HTML nodes
  const allClonedHtml = [clonedRoot, ...Array.from(clonedRoot.querySelectorAll<HTMLElement>('*'))];
  for (const el of allClonedHtml) {
    const st = el.style;

    // 1. Fix background-clip: text + filter: drop-shadow (e.g. .lesson-primary-heading),
    // which renders as a broken box or blank text inside Chrome SVG <foreignObject>.
    const hasBgTextClip =
      el.classList.contains('______background-clip--text') ||
      el.classList.contains('lesson-primary-heading') ||
      st.backgroundClip === 'text' ||
      st.getPropertyValue('-webkit-background-clip') === 'text';

    if (hasBgTextClip) {
      el.classList.remove('______background-clip--text');
      st.setProperty('background', 'none', 'important');
      st.setProperty('background-image', 'none', 'important');
      st.setProperty('-webkit-background-clip', 'border-box', 'important');
      st.setProperty('background-clip', 'border-box', 'important');
      const fallbackColor =
        el.classList.contains('lesson-primary-heading') || st.color === 'transparent' || !st.color
          ? '#FDE047'
          : st.color;
      st.setProperty('color', fallbackColor, 'important');
      st.setProperty('-webkit-text-fill-color', fallbackColor, 'important');
      st.setProperty('filter', 'none', 'important');
      st.setProperty('isolation', 'auto', 'important');
      if (!st.textShadow || st.textShadow === 'none') {
        st.setProperty('text-shadow', '0 2px 8px rgba(0, 8, 30, 0.68)', 'important');
      }
    }

    // 2. Strip backdrop-filter on transparent capture layers (blurs empty alpha into dark/muddy artifacts)
    const bf = st.backdropFilter || st.getPropertyValue('-webkit-backdrop-filter');
    if (bf && bf !== 'none') {
      st.setProperty('backdrop-filter', 'none', 'important');
      st.setProperty('-webkit-backdrop-filter', 'none', 'important');
    }

    if (el.classList.contains('unified-hero-pod')) {
      st.setProperty(
        'background',
        'radial-gradient(ellipse 100% 90% at 50% 0%, rgba(255, 255, 255, 0.16) 0%, rgba(16, 48, 128, 0.42) 55%, rgba(9, 26, 82, 0.64) 100%)',
        'important'
      );
      st.setProperty('isolation', 'auto', 'important');
    } else if (
      el.classList.contains('lesson-hero-title-area') ||
      el.classList.contains('glyph-name') ||
      el.classList.contains('challenge-timer-dock')
    ) {
      st.setProperty('isolation', 'auto', 'important');
    }

    // 3. Flatten 3D perspective & matrix3d transforms that distort or clip in SVG <foreignObject>
    if (st.perspective && st.perspective !== 'none') {
      st.setProperty('perspective', 'none', 'important');
    }
    if (st.transform && st.transform.includes('matrix3d(')) {
      const flat = flattenMatrix3dTransform(st.transform);
      if (flat) {
        st.setProperty('transform', flat, 'important');
      }
    }

    // 4. Freeze CSS animations/transitions/will-change so captures never catch half-pulse/shimmer states
    if (st.animationName && st.animationName !== 'none') {
      st.setProperty('animation', 'none', 'important');
    }
    if (st.transitionProperty && st.transitionProperty !== 'none') {
      st.setProperty('transition', 'none', 'important');
    }
    if (st.willChange && st.willChange !== 'auto') {
      st.setProperty('will-change', 'auto', 'important');
    }
  }

  // Export Lathawiya makhraj diagram in its open/extended tongue articulation state with airflow visible
  applyLathawiyaOpenTongueExportState(clonedRoot);
}

function applyLathawiyaOpenTongueExportState(clonedRoot: HTMLElement): void {
  const explainPanel =
    clonedRoot.id === 'panel-explain'
      ? clonedRoot
      : clonedRoot.querySelector<HTMLElement>('#panel-explain');
  const lathawiyaFrame = explainPanel?.querySelector<HTMLElement>('#makhrajFrame');
  if (!lathawiyaFrame) return;

  const peakGradientStops: Record<string, string> = {
    mkAnim1: '#FFB08D',
    mkAnim2: '#FF8256',
    mkAnim3: '#E14E2C',
    mkAnim4: '#C73E1D',
    mkAnim5: '#902B12',
  };
  for (const [animId, stopColor] of Object.entries(peakGradientStops)) {
    const animEl = lathawiyaFrame.querySelector(`#${animId}`);
    const stopEl = animEl?.parentElement;
    if (stopEl) {
      stopEl.setAttribute('stop-color', stopColor);
    }
  }

  const mkShadow = lathawiyaFrame.querySelector('#mkShadow');
  if (mkShadow) {
    mkShadow.setAttribute('opacity', '1');
  }

  const peakTongueOutlineD =
    'M 88 158 C 66 168 76 202 105 206 C 150 214 180 198 200 176 C 220 160 236 144 248 130 C 256 122 262 118 266 114 C 270 110 220 98 88 158 Z';
  const peakTongueCreaseD = 'M 100 195 C 130 175 185 148 238 134';

  const anim7Parent = lathawiyaFrame.querySelector('#mkAnim7')?.parentElement;
  if (anim7Parent) anim7Parent.setAttribute('d', peakTongueOutlineD);

  const anim8Parent = lathawiyaFrame.querySelector('#mkAnim8')?.parentElement;
  if (anim8Parent) anim8Parent.setAttribute('d', peakTongueOutlineD);

  const anim9Parent = lathawiyaFrame.querySelector('#mkAnim9')?.parentElement;
  if (anim9Parent) anim9Parent.setAttribute('d', peakTongueCreaseD);

  const mkAirflow = lathawiyaFrame.querySelector('#mkAirflow');
  if (mkAirflow) {
    mkAirflow.setAttribute('opacity', '1');
    const svgNs = 'http://www.w3.org/2000/svg';
    const doc = clonedRoot.ownerDocument;
    while (mkAirflow.firstChild) {
      mkAirflow.removeChild(mkAirflow.firstChild);
    }

    // Soft curved airflow streamlines emerging past the upper teeth
    const streamPaths = [
      { d: 'M 268,124 C 288,111 308,97 328,85', opacity: '0.52', width: '1.6' },
      { d: 'M 268,132 C 291,125 314,116 336,107', opacity: '0.6', width: '1.8' },
      { d: 'M 268,140 C 289,141 309,139 327,133', opacity: '0.48', width: '1.6' },
    ];
    for (const s of streamPaths) {
      const pathEl = doc.createElementNS(svgNs, 'path');
      pathEl.setAttribute('d', s.d);
      pathEl.setAttribute('fill', 'none');
      pathEl.setAttribute('stroke', '#FFF7DC');
      pathEl.setAttribute('stroke-width', s.width);
      pathEl.setAttribute('stroke-linecap', 'round');
      pathEl.setAttribute('stroke-dasharray', '4 3');
      pathEl.setAttribute('opacity', s.opacity);
      mkAirflow.appendChild(pathEl);
    }

    // Blurred steam/air puffs matching the animated wisp trajectories
    const steamGroup = doc.createElementNS(svgNs, 'g');
    steamGroup.setAttribute('filter', 'url(#steamBlur)');
    const staticPuffs = [
      { cx: 282, cy: 115, rx: 4.5, ry: 2.3, rot: -33, opacity: '0.9' },
      { cx: 304, cy: 100, rx: 7.2, ry: 3.4, rot: -33, opacity: '0.78' },
      { cx: 325, cy: 87, rx: 9.6, ry: 4.3, rot: -33, opacity: '0.48' },
      { cx: 283, cy: 127, rx: 5, ry: 2.5, rot: -20, opacity: '0.92' },
      { cx: 308, cy: 118, rx: 8, ry: 3.8, rot: -21, opacity: '0.8' },
      { cx: 331, cy: 109, rx: 10.8, ry: 4.8, rot: -22, opacity: '0.46' },
      { cx: 283, cy: 141, rx: 4.4, ry: 2.2, rot: -4, opacity: '0.86' },
      { cx: 305, cy: 139, rx: 6.8, ry: 3.2, rot: -10, opacity: '0.72' },
      { cx: 325, cy: 134, rx: 9, ry: 4, rot: -17, opacity: '0.42' },
    ];
    for (const p of staticPuffs) {
      const ellipse = doc.createElementNS(svgNs, 'ellipse');
      ellipse.setAttribute('cx', String(p.cx));
      ellipse.setAttribute('cy', String(p.cy));
      ellipse.setAttribute('rx', String(p.rx));
      ellipse.setAttribute('ry', String(p.ry));
      ellipse.setAttribute('transform', `rotate(${p.rot} ${p.cx} ${p.cy})`);
      ellipse.setAttribute('fill', 'url(#wispGrad)');
      ellipse.setAttribute('opacity', p.opacity);
      steamGroup.appendChild(ellipse);
    }
    mkAirflow.appendChild(steamGroup);
  }

  const smilAnims = lathawiyaFrame.querySelectorAll('animate, animateMotion');
  smilAnims.forEach((el) => el.parentNode?.removeChild(el));
}

function paintSilkBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, '#001A75');
  baseGrad.addColorStop(0.45, '#002DB3');
  baseGrad.addColorStop(1, '#00155E');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Prefer the live baked Royal Cobalt Silk canvas from SilkWaveBackground when available
  const liveSilkCanvas = document.querySelector<HTMLCanvasElement>(
    '.silk-wave-bg-container > canvas.silk-wave-svg'
  );
  if (
    liveSilkCanvas &&
    liveSilkCanvas.width > 0 &&
    liveSilkCanvas.height > 0 &&
    liveSilkCanvas.style.opacity !== '0'
  ) {
    try {
      const srcW = liveSilkCanvas.width;
      const srcH = liveSilkCanvas.height;
      // Match `.silk-wave-svg` CSS (`width: 103%; height: 103%; object-fit: cover`)
      const coverScale = Math.max((w * 1.03) / srcW, (h * 1.03) / srcH);
      const drawW = srcW * coverScale;
      const drawH = srcH * coverScale;
      const dx = (w - drawW) * 0.5;
      const dy = (h - drawH) * 0.5;
      ctx.drawImage(liveSilkCanvas, dx, dy, drawW, drawH);

      // Replicate `.silk-sheen-overlay` ambient light gradients
      const s1 = ctx.createRadialGradient(
        w * 0.25,
        h * 0.2,
        0,
        w * 0.25,
        h * 0.2,
        Math.max(w * 0.55, h * 0.42)
      );
      s1.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
      s1.addColorStop(0.6, 'rgba(56, 189, 248, 0)');
      s1.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = s1;
      ctx.fillRect(0, 0, w, h);

      const s2 = ctx.createRadialGradient(
        w * 0.8,
        h * 0.8,
        0,
        w * 0.8,
        h * 0.8,
        Math.max(w * 0.65, h * 0.5)
      );
      s2.addColorStop(0, 'rgba(0, 30, 160, 0.45)');
      s2.addColorStop(0.7, 'rgba(0, 30, 160, 0)');
      s2.addColorStop(1, 'rgba(0, 30, 160, 0)');
      ctx.fillStyle = s2;
      ctx.fillRect(0, 0, w, h);

      const s3 = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        0,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.55
      );
      s3.addColorStop(0, 'rgba(0, 71, 255, 0.18)');
      s3.addColorStop(0.75, 'rgba(0, 71, 255, 0)');
      s3.addColorStop(1, 'rgba(0, 71, 255, 0)');
      ctx.fillStyle = s3;
      ctx.fillRect(0, 0, w, h);
      return;
    } catch {
      // Fall back to radial gradient sheen below if canvas draw fails
    }
  }

  const sheen1 = ctx.createRadialGradient(
    w * 0.25,
    h * 0.2,
    0,
    w * 0.25,
    h * 0.2,
    Math.max(w, h) * 0.65
  );
  sheen1.addColorStop(0, 'rgba(59, 133, 255, 0.42)');
  sheen1.addColorStop(1, 'rgba(0, 45, 179, 0)');
  ctx.fillStyle = sheen1;
  ctx.fillRect(0, 0, w, h);

  const sheen2 = ctx.createRadialGradient(
    w * 0.78,
    h * 0.75,
    0,
    w * 0.78,
    h * 0.75,
    Math.max(w, h) * 0.6
  );
  sheen2.addColorStop(0, 'rgba(30, 107, 255, 0.28)');
  sheen2.addColorStop(1, 'rgba(0, 20, 102, 0)');
  ctx.fillStyle = sheen2;
  ctx.fillRect(0, 0, w, h);
}

function measureUnboundedContentBoundsCss(
  pageEl: HTMLElement,
  pageRect: DOMRect,
  pageH: number,
  strokes: ReadonlyArray<AnnotationStroke>
): { cropTopCss: number; cropBottomCss: number } {
  let minTop = Infinity;
  let maxBottom = -Infinity;

  for (const child of Array.from(pageEl.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (
      child.id === 'main-header' ||
      child.tagName === 'HEADER' ||
      child.id === 'main-footer' ||
      child.tagName === 'FOOTER' ||
      !shouldIncludeDomNode(child)
    ) {
      continue;
    }
    const cs = window.getComputedStyle(child);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = child.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    minTop = Math.min(minTop, r.top - pageRect.top);
    maxBottom = Math.max(maxBottom, r.bottom - pageRect.top);
  }

  let footerLimitCss = pageH;
  const appFooter = document.getElementById('main-footer');
  if (appFooter) {
    const fRect = appFooter.getBoundingClientRect();
    if (fRect.height > 0 && fRect.top > pageRect.top) {
      footerLimitCss = Math.min(pageH, fRect.top - pageRect.top - 2);
    }
  }

  // Keep full shadow clearance around `.unified-hero-pod` and bottom cards
  let cropTopCss = Number.isFinite(minTop) ? Math.max(0, minTop - 12) : 0;
  let cropBottomCss = Number.isFinite(maxBottom)
    ? Math.min(footerLimitCss, maxBottom + 18)
    : footerLimitCss;

  // Never clip user-drawn annotations inside the `.app` coordinate space
  for (let i = 0; i < strokes.length; i++) {
    const pts = strokes[i].points;
    for (let j = 0; j < pts.length; j++) {
      const py = pts[j].y;
      if (!Number.isFinite(py)) continue;
      if (py >= 0 && py < cropTopCss) {
        cropTopCss = Math.max(0, py - 12);
      }
      if (py <= pageH && py > cropBottomCss) {
        cropBottomCss = Math.min(pageH, py + 12);
      }
    }
  }

  if (cropBottomCss <= cropTopCss + 40) {
    cropTopCss = 0;
    cropBottomCss = footerLimitCss > 40 ? footerLimitCss : pageH;
  }

  return { cropTopCss, cropBottomCss };
}

async function buildAnnotatedPageComposite(target: PdfExportTarget): Promise<{
  canvas: HTMLCanvasElement;
  bgHex: string;
}> {
  const pageEl = target.pageElement;
  const overlayEl = target.overlayElement ?? pageEl;
  const bgHex =
    target.backgroundHex && target.backgroundHex !== 'transparent'
      ? target.backgroundHex
      : target.isBounded
      ? '#FCF8EE'
      : '#002DB3';

  if (pageEl) {
    const pageRect = pageEl.getBoundingClientRect();
    const overlayRect = overlayEl ? overlayEl.getBoundingClientRect() : pageRect;

    // For non-bounded `.app`, keep strict `pageRect.width` so GlobalAnnotationLayer anchor origin stays 1:1
    const pageW = Math.max(1, Math.round(pageRect.width));
    const pageH = Math.max(
      1,
      Math.round(target.isBounded ? pageRect.height : Math.max(pageEl.scrollHeight, pageRect.height))
    );

    const overlayW = Math.max(1, target.isBounded ? overlayRect.width : pageW);
    const overlayH = Math.max(1, target.isBounded ? overlayRect.height : pageH);
    const overlayOffsetX = target.isBounded ? overlayRect.left - pageRect.left : 0;
    const overlayOffsetY = target.isBounded ? overlayRect.top - pageRect.top : 0;

    const captureScale = resolveCaptureScale(pageW, pageH);
    const domCanvas = await captureElementCanvas(
      pageEl,
      pageW,
      pageH,
      captureScale,
      target.isBounded ? bgHex : 'rgba(0, 0, 0, 0)',
      shouldIncludeDomNode,
      target.isBounded
        ? undefined
        : {
            onCloneNode: (cloned) => prepareUnboundedCaptureClone(pageEl, cloned),
          }
    );

    const actualScaleX = domCanvas.width / pageW;
    const actualScaleY = domCanvas.height / pageH;
    const drawX = overlayOffsetX * actualScaleX;
    const drawY = overlayOffsetY * actualScaleY;
    const overlayPxW = Math.max(1, Math.round(overlayW * actualScaleX));
    const overlayPxH = Math.max(1, Math.round(overlayH * actualScaleY));

    const includeAnnotations = target.includeAnnotations !== false;
    const strokes = includeAnnotations ? target.strokes : [];

    let hlCanvas: HTMLCanvasElement | null = null;
    let penCanvas: HTMLCanvasElement | null = null;

    if (strokes.length > 0) {
      const tf: RenderTransform = target.isBounded
        ? {
            scaleX: overlayW / 1000,
            scaleY: overlayH / 1000,
            offsetX: 0,
            offsetY: 0,
            unitScale: Math.max(0.55, Math.min(1.65, overlayW / 920)),
          }
        : {
            scaleX: 1,
            scaleY: 1,
            offsetX: 0,
            offsetY: 0,
            unitScale: 1,
          };

      const hasHl = strokes.some((s) => s.kind === 'highlighter');
      const hasPen = strokes.some((s) => s.kind !== 'highlighter');

      if (hasHl) {
        const c = document.createElement('canvas');
        c.width = overlayPxW;
        c.height = overlayPxH;
        const hlCtx = c.getContext('2d');
        const scratchCanvas = document.createElement('canvas');
        if (hlCtx) {
          for (let i = 0; i < strokes.length; i++) {
            const st = strokes[i];
            if (st.kind === 'highlighter') {
              drawAppleHighlighterStroke(
                hlCtx,
                scratchCanvas,
                st,
                tf,
                actualScaleX,
                actualScaleY,
                false
              );
            }
          }
          hlCanvas = c;
        }
      }

      if (hasPen) {
        const c = document.createElement('canvas');
        c.width = overlayPxW;
        c.height = overlayPxH;
        const penCtx = c.getContext('2d');
        if (penCtx) {
          penCtx.save();
          penCtx.scale(actualScaleX, actualScaleY);
          for (let i = 0; i < strokes.length; i++) {
            const st = strokes[i];
            if (st.kind !== 'highlighter') {
              drawApplePenStroke(penCtx, st, tf, false, undefined, target.isBounded);
            }
          }
          penCtx.restore();
          penCanvas = c;
        }
      }
    }

    const useFallbackHl =
      !hlCanvas &&
      strokes.length === 0 &&
      includeAnnotations &&
      target.fallbackHlCanvas &&
      target.fallbackHlCanvas.width > 0 &&
      target.fallbackHlCanvas.height > 0
        ? target.fallbackHlCanvas
        : null;
    const useFallbackPen =
      !penCanvas &&
      strokes.length === 0 &&
      includeAnnotations &&
      target.fallbackPenCanvas &&
      target.fallbackPenCanvas.width > 0 &&
      target.fallbackPenCanvas.height > 0
        ? target.fallbackPenCanvas
        : null;

    if (target.isBounded) {
      const composite = document.createElement('canvas');
      composite.width = Math.max(1, domCanvas.width);
      composite.height = Math.max(1, domCanvas.height);
      const compCtx = composite.getContext('2d');
      if (!compCtx) {
        throw new Error('Could not initialize 2D canvas context for PDF export.');
      }

      compCtx.fillStyle = bgHex;
      compCtx.fillRect(0, 0, composite.width, composite.height);
      compCtx.drawImage(domCanvas, 0, 0, composite.width, composite.height);

      if (hlCanvas || useFallbackHl) {
        compCtx.save();
        compCtx.beginPath();
        compCtx.rect(drawX, drawY, overlayPxW, overlayPxH);
        compCtx.clip();
        compCtx.globalCompositeOperation = 'multiply';
        compCtx.drawImage((hlCanvas ?? useFallbackHl)!, drawX, drawY, overlayPxW, overlayPxH);
        compCtx.restore();
      }
      if (penCanvas || useFallbackPen) {
        compCtx.save();
        compCtx.beginPath();
        compCtx.rect(drawX, drawY, overlayPxW, overlayPxH);
        compCtx.clip();
        compCtx.drawImage((penCanvas ?? useFallbackPen)!, drawX, drawY, overlayPxW, overlayPxH);
        compCtx.restore();
      }

      return { canvas: composite, bgHex };
    }

    // Non-bounded view (`.app`, e.g. Tajweed): crop out header/footer gap cleanly and frame
    // inside a seamless Royal Cobalt Silk canvas with balanced outer padding.
    const { cropTopCss, cropBottomCss } = measureUnboundedContentBoundsCss(
      pageEl,
      pageRect,
      pageH,
      strokes
    );
    const cropTopPx = Math.max(0, Math.min(domCanvas.height - 1, Math.round(cropTopCss * actualScaleY)));
    const cropBottomPx = Math.max(
      cropTopPx + 1,
      Math.min(domCanvas.height, Math.round(cropBottomCss * actualScaleY))
    );
    const cropW = domCanvas.width;
    const cropH = cropBottomPx - cropTopPx;

    const maxCanvasDim = 16384;
    const rawPadX = Math.round(28 * actualScaleX);
    const rawPadY = Math.round(24 * actualScaleY);
    const padX = Math.max(0, Math.min(rawPadX, Math.floor((maxCanvasDim - cropW) / 2)));
    const padY = Math.max(0, Math.min(rawPadY, Math.floor((maxCanvasDim - cropH) / 2)));

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = cropW + padX * 2;
    finalCanvas.height = cropH + padY * 2;
    const finalCtx = finalCanvas.getContext('2d');
    if (!finalCtx) {
      throw new Error('Could not initialize 2D canvas context for export.');
    }

    paintSilkBackdrop(finalCtx, finalCanvas.width, finalCanvas.height);
    finalCtx.drawImage(domCanvas, 0, cropTopPx, cropW, cropH, padX, padY, cropW, cropH);

    if (hlCanvas) {
      finalCtx.save();
      finalCtx.globalCompositeOperation = 'multiply';
      finalCtx.drawImage(hlCanvas, 0, cropTopPx, cropW, cropH, padX, padY, cropW, cropH);
      finalCtx.restore();
      hlCanvas.width = 0;
      hlCanvas.height = 0;
    } else if (useFallbackHl) {
      const fbY = (cropTopPx / domCanvas.height) * useFallbackHl.height;
      const fbH = (cropH / domCanvas.height) * useFallbackHl.height;
      finalCtx.save();
      finalCtx.globalCompositeOperation = 'multiply';
      finalCtx.drawImage(useFallbackHl, 0, fbY, useFallbackHl.width, fbH, padX, padY, cropW, cropH);
      finalCtx.restore();
    }

    if (penCanvas) {
      finalCtx.drawImage(penCanvas, 0, cropTopPx, cropW, cropH, padX, padY, cropW, cropH);
      penCanvas.width = 0;
      penCanvas.height = 0;
    } else if (useFallbackPen) {
      const fbY = (cropTopPx / domCanvas.height) * useFallbackPen.height;
      const fbH = (cropH / domCanvas.height) * useFallbackPen.height;
      finalCtx.drawImage(useFallbackPen, 0, fbY, useFallbackPen.width, fbH, padX, padY, cropW, cropH);
    }

    domCanvas.width = 0;
    domCanvas.height = 0;

    return { canvas: finalCanvas, bgHex };
  }

  if (
    target.fallbackPenCanvas &&
    target.fallbackPenCanvas.width > 0 &&
    target.fallbackPenCanvas.height > 0
  ) {
    const composite = document.createElement('canvas');
    composite.width = target.fallbackPenCanvas.width;
    composite.height = target.fallbackPenCanvas.height;
    const ctx = composite.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, composite.width, composite.height);
    if (target.includeAnnotations !== false) {
      if (
        target.fallbackHlCanvas &&
        target.fallbackHlCanvas.width > 0 &&
        target.fallbackHlCanvas.height > 0
      ) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(target.fallbackHlCanvas, 0, 0, composite.width, composite.height);
        ctx.restore();
      }
      ctx.drawImage(target.fallbackPenCanvas, 0, 0, composite.width, composite.height);
    }
    return { canvas: composite, bgHex };
  }

  throw new Error('No printable surface available.');
}

export async function exportSurfaceToFile(
  target: PdfExportTarget,
  options: SurfaceExportOptions = {}
): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('Export requires a browser environment.');
  }

  const format: ExportFileFormat = options.format ?? 'pdf';
  const includeAnnotations = options.includeAnnotations ?? target.includeAnnotations ?? true;

  await ensureBrowserFontsReady();
  await getEmbeddedFontsCssText();

  const { canvas: contentCanvas } = await buildAnnotatedPageComposite({
    ...target,
    includeAnnotations,
  });

  const filename = ensureExtension(
    options.filename || buildExportFilename(target.surfaceId, format),
    format
  );

  if (format === 'png') {
    await downloadCanvasAsPng(contentCanvas, filename);
    contentCanvas.width = 0;
    contentCanvas.height = 0;
    return filename;
  }

  const cw = contentCanvas.width;
  const ch = contentCanvas.height;
  const contentAspect = ch / Math.max(1, cw);

  const pdfWidthPt = 595.28; // Standard A4 width in points
  const a4HeightPt = 841.89;

  let pdf: jsPDF;

  // Bounded pages (Quran Mushaf pages & Whiteboard) and single-screen views export directly
  // 1:1 full-bleed with exact proportions — no extra top logo banner, footer, or outer margins.
  if (target.isBounded || contentAspect <= 2.2) {
    const pdfHeightPt = Math.max(120, Math.round(pdfWidthPt * contentAspect * 100) / 100);
    pdf = new jsPDF({
      orientation: pdfWidthPt > pdfHeightPt ? 'landscape' : 'portrait',
      unit: 'pt',
      format: [pdfWidthPt, pdfHeightPt],
      compress: true,
    });

    const imgData = contentCanvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidthPt, pdfHeightPt, undefined, 'FAST');
  } else {
    const sliceSrcHeight = Math.max(1, Math.floor(cw * (a4HeightPt / pdfWidthPt)));
    pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: [pdfWidthPt, a4HeightPt],
      compress: true,
    });

    let cursorY = 0;
    let pageIndex = 0;
    while (cursorY < ch) {
      if (pageIndex > 0) {
        pdf.addPage([pdfWidthPt, a4HeightPt], 'portrait');
      }
      const sh = Math.min(sliceSrcHeight, ch - cursorY);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = cw;
      sliceCanvas.height = sliceSrcHeight;
      const sCtx = sliceCanvas.getContext('2d');
      if (!sCtx) {
        throw new Error('Could not initialize multi-page PDF canvas.');
      }
      sCtx.fillStyle = target.backgroundHex || '#002DB3';
      sCtx.fillRect(0, 0, cw, sliceSrcHeight);
      sCtx.drawImage(contentCanvas, 0, cursorY, cw, sh, 0, 0, cw, sh);

      const imgData = sliceCanvas.toDataURL('image/png');
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidthPt, a4HeightPt, undefined, 'FAST');
      sliceCanvas.width = 0;
      sliceCanvas.height = 0;

      cursorY += sh;
      pageIndex++;
    }
  }

  contentCanvas.width = 0;
  contentCanvas.height = 0;
  pdf.save(filename);
  return filename;
}

export async function exportSurfaceToPdf(target: PdfExportTarget): Promise<string> {
  return exportSurfaceToFile(target, { format: 'pdf' });
}

export async function exportMultiPagePdf(options: MultiPagePdfExportOptions): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('PDF export requires a browser environment.');
  }

  const { totalPages, renderPage, includeAnnotations = true, onProgress } = options;
  if (totalPages <= 0) {
    throw new Error('No pages selected for PDF export.');
  }

  await ensureBrowserFontsReady();
  await getEmbeddedFontsCssText();

  const pdfWidthPt = 595.28;
  let pdf: jsPDF | null = null;
  let renderedCount = 0;

  for (let i = 0; i < totalPages; i++) {
    onProgress?.(i + 1, totalPages);
    const target = await renderPage(i);
    if (!target) continue;

    const { canvas: contentCanvas } = await buildAnnotatedPageComposite({
      ...target,
      includeAnnotations,
    });

    const cw = contentCanvas.width;
    const ch = contentCanvas.height;
    const contentAspect = ch / Math.max(1, cw);
    const pdfHeightPt = Math.max(120, Math.round(pdfWidthPt * contentAspect * 100) / 100);
    const orientation = pdfWidthPt > pdfHeightPt ? 'landscape' : 'portrait';

    if (!pdf) {
      pdf = new jsPDF({
        orientation,
        unit: 'pt',
        format: [pdfWidthPt, pdfHeightPt],
        compress: true,
      });
    } else {
      pdf.addPage([pdfWidthPt, pdfHeightPt], orientation);
    }

    const imgData = contentCanvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidthPt, pdfHeightPt, undefined, 'FAST');
    contentCanvas.width = 0;
    contentCanvas.height = 0;
    renderedCount += 1;

    // Yield to browser between pages so UI/progress stays responsive
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  }

  if (!pdf || renderedCount === 0) {
    throw new Error('Could not capture any page for PDF export.');
  }

  const filename = ensureExtension(options.filename, 'pdf');
  pdf.save(filename);
  return filename;
}

export interface ReportExportOptions {
  element: HTMLElement;
  filename: string;
  format?: ExportFileFormat;
  backgroundHex?: string;
}

function toArabicExportDigits(value: number | string): string {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(value).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export async function exportReportElementToFile(options: ReportExportOptions): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('Export requires a browser environment.');
  }

  const { element, format = 'pdf', backgroundHex = '#FFFFFF' } = options;
  await ensureBrowserFontsReady();
  await getEmbeddedFontsCssText();

  const rect = element.getBoundingClientRect();
  const rawOffsetW = element.offsetWidth;
  const rawOffsetH = element.offsetHeight;
  const cssScale =
    rawOffsetW > 0 && rect.width > 0 && Math.abs(rect.width - rawOffsetW) > 1
      ? rect.width / rawOffsetW
      : 1;
  const width = Math.max(1, Math.round(rawOffsetW > 0 ? rawOffsetW : rect.width));
  const height = Math.max(
    1,
    Math.round(Math.max(element.scrollHeight, rawOffsetH > 0 ? rawOffsetH : rect.height / cssScale))
  );
  const scale = resolveCaptureScale(width, height);

  // Measure unbreakable report block boundaries in unscaled canvas pixels before rasterizing
  const blocks = Array.from(element.querySelectorAll<HTMLElement>('[data-report-block]')).map((block) => {
    const bRect = block.getBoundingClientRect();
    return {
      top: Math.max(0, (bRect.top - rect.top) / cssScale),
      bottom: Math.max(0, (bRect.bottom - rect.top) / cssScale),
    };
  });

  const capturedCanvas = await captureElementCanvas(
    element,
    width,
    height,
    scale,
    backgroundHex,
    shouldIncludeDomNode
  );

  const filename = ensureExtension(options.filename, format);
  if (format === 'png') {
    await downloadCanvasAsPng(capturedCanvas, filename);
    capturedCanvas.width = 0;
    capturedCanvas.height = 0;
    return filename;
  }

  const cw = capturedCanvas.width;
  const ch = capturedCanvas.height;
  const scaleY = ch / height;

  const pdfWidthPt = 595.28; // Standard A4 portrait width
  const a4HeightPt = 841.89; // Standard A4 portrait height
  const maxPageSlicePx = Math.max(1, Math.floor(cw * (a4HeightPt / pdfWidthPt)));
  const padY = Math.round(20 * scaleY);
  const nextPageTopMarginPx = Math.round(28 * scaleY);
  const multiPageBottomMarginPx = Math.round(34 * scaleY);
  const isSinglePageFit = ch <= maxPageSlicePx;

  const blockPx = blocks.map((b) => ({
    top: Math.floor(b.top * scaleY),
    bottom: Math.ceil(b.bottom * scaleY),
  }));

  const slices: Array<{ startY: number; sliceH: number; topPad: number }> = [];
  if (isSinglePageFit) {
    slices.push({ startY: 0, sliceH: ch, topPad: 0 });
  } else {
    let cursorY = 0;
    let pageIdx = 0;
    while (cursorY < ch) {
      if (pageIdx > 0 && ch - cursorY <= Math.round(10 * scaleY)) {
        break;
      }
      const topPad = pageIdx === 0 ? 0 : nextPageTopMarginPx;
      const usableHeight = Math.max(
        Math.round(160 * scaleY),
        maxPageSlicePx - topPad - multiPageBottomMarginPx
      );
      const hardEnd = Math.min(ch, cursorY + usableHeight);
      let breakY = hardEnd;

      if (hardEnd < ch) {
        const crossing = blockPx.find(
          (b) => b.top > cursorY + Math.round(36 * scaleY) && b.top < hardEnd && b.bottom > hardEnd
        );
        if (crossing) {
          breakY = Math.max(cursorY + 120, crossing.top - Math.min(padY, crossing.top - cursorY));
        }
      }

      const sliceH = Math.max(1, breakY - cursorY);
      slices.push({ startY: cursorY, sliceH, topPad });
      cursorY = breakY;
      pageIdx += 1;
    }
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: [pdfWidthPt, a4HeightPt],
    compress: true,
  });

  const sliceCanvas = document.createElement('canvas');
  sliceCanvas.width = cw;
  sliceCanvas.height = maxPageSlicePx;
  const sCtx = sliceCanvas.getContext('2d');
  if (!sCtx) {
    capturedCanvas.width = 0;
    capturedCanvas.height = 0;
    throw new Error('Could not initialize report A4 canvas.');
  }

  const totalPages = slices.length;
  for (let i = 0; i < totalPages; i += 1) {
    const slice = slices[i];
    if (i > 0) {
      pdf.addPage([pdfWidthPt, a4HeightPt], 'portrait');
    }

    sCtx.fillStyle = backgroundHex;
    sCtx.fillRect(0, 0, cw, maxPageSlicePx);
    sCtx.drawImage(
      capturedCanvas,
      0,
      slice.startY,
      cw,
      slice.sliceH,
      0,
      slice.topPad,
      cw,
      slice.sliceH
    );

    if (totalPages > 1) {
      const fontSizePx = Math.max(11, Math.round(11.5 * scaleY));
      sCtx.save();
      sCtx.fillStyle = '#64748B';
      sCtx.font = `700 ${fontSizePx}px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      sCtx.direction = 'rtl';
      const label = `صفحة ${toArabicExportDigits(i + 1)} من ${toArabicExportDigits(totalPages)}`;
      sCtx.fillText(label, cw / 2, maxPageSlicePx - Math.round(15 * scaleY));
      sCtx.restore();
    }

    const imgData = sliceCanvas.toDataURL('image/jpeg', 0.94);
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidthPt, a4HeightPt, undefined, 'FAST');
  }

  sliceCanvas.width = 0;
  sliceCanvas.height = 0;
  capturedCanvas.width = 0;
  capturedCanvas.height = 0;
  pdf.save(filename);
  return filename;
}

export async function captureSurfaceAsDataUrl(
  target: PdfExportTarget,
  options: { maxWidth?: number; quality?: number } = {}
): Promise<{ imageDataUrl: string; aspectRatio: number }> {
  if (typeof document === 'undefined') {
    throw new Error('Capture requires a browser environment.');
  }

  const maxWidth = options.maxWidth ?? 1080;
  const quality = options.quality ?? 0.88;

  await ensureBrowserFontsReady();
  await getEmbeddedFontsCssText();

  const { canvas: contentCanvas, bgHex } = await buildAnnotatedPageComposite({
    ...target,
    includeAnnotations: target.includeAnnotations ?? true,
  });

  const srcW = Math.max(1, contentCanvas.width);
  const srcH = Math.max(1, contentCanvas.height);
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    contentCanvas.width = 0;
    contentCanvas.height = 0;
    throw new Error('Could not initialize snapshot canvas.');
  }

  outCtx.fillStyle = bgHex;
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(contentCanvas, 0, 0, outW, outH);

  contentCanvas.width = 0;
  contentCanvas.height = 0;

  const imageDataUrl = outCanvas.toDataURL('image/jpeg', quality);
  const aspectRatio = outW / outH;
  outCanvas.width = 0;
  outCanvas.height = 0;

  return { imageDataUrl, aspectRatio };
}


