import type { PdfBookMeta, PdfBooksSummaryCache } from './booksTypes';

const PDF_LIBRARY_DB_NAME = 'safara_pdf_library_v1';
const PDF_LIBRARY_DB_VERSION = 1;
const META_STORE = 'meta';
const FILES_STORE = 'files';
const BOOKS_SUMMARY_CACHE_KEY = 'safara_books_summary_v1';
const MAX_PDF_FILE_BYTES = 200 * 1024 * 1024; // 200 MB per file

interface PdfFileRecord {
  id: string;
  buffer: ArrayBuffer;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function isPdfLibraryIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openPdfLibraryDb(): Promise<IDBDatabase> {
  if (!isPdfLibraryIndexedDbSupported()) {
    return Promise.reject(new Error('IndexedDB غير متاح في هذا المتصفح.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = window.indexedDB.open(PDF_LIBRARY_DB_NAME, PDF_LIBRARY_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('تعذر فتح قاعدة بيانات المكتبة.'));
    };
  });

  return dbPromise;
}

function updateSummaryCacheFromList(list: PdfBookMeta[]): void {
  if (typeof window === 'undefined') return;
  try {
    const sorted = [...list].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    const latest = sorted[0];
    const summary: PdfBooksSummaryCache = latest
      ? {
          count: sorted.length,
          lastBookId: latest.id,
          lastBookTitle: latest.title,
          lastBookPage: latest.lastPage,
          lastBookPages: latest.pageCount,
        }
      : { count: 0 };
    window.localStorage.setItem(BOOKS_SUMMARY_CACHE_KEY, JSON.stringify(summary));
  } catch {
    // Ignore storage issues
  }
}

export function getCachedBooksSummary(): PdfBooksSummaryCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BOOKS_SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PdfBooksSummaryCache;
    if (!parsed || typeof parsed.count !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function validatePdfFile(
  file: File
): Promise<{ valid: boolean; reason?: string; buffer?: ArrayBuffer }> {
  const isPdfExtension = /\.pdf$/i.test(file.name);
  const isPdfMime = file.type === 'application/pdf' || file.type === 'application/x-pdf' || file.type === '';
  if (!isPdfExtension && !isPdfMime) {
    return { valid: false, reason: `الملف "${file.name}" ليس بصيغة PDF.` };
  }
  if (file.size <= 0) {
    return { valid: false, reason: `الملف "${file.name}" فارغ.` };
  }
  if (file.size > MAX_PDF_FILE_BYTES) {
    return { valid: false, reason: `حجم "${file.name}" يتجاوز الحد المسموح (200 ميجابايت).` };
  }

  try {
    const buffer = await file.arrayBuffer();
    const headBytes = new Uint8Array(buffer.slice(0, Math.min(1024, buffer.byteLength)));
    const headText = new TextDecoder('ascii', { fatal: false }).decode(headBytes);
    if (!headText.includes('%PDF-')) {
      return { valid: false, reason: `الملف "${file.name}" لا يحتوي على بنية PDF صالحة.` };
    }
    return { valid: true, buffer };
  } catch {
    return { valid: false, reason: `تعذر قراءة الملف "${file.name}".` };
  }
}

export async function listPdfBooks(): Promise<PdfBookMeta[]> {
  const db = await openPdfLibraryDb();
  const list = await new Promise<PdfBookMeta[]>((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const store = tx.objectStore(META_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as PdfBookMeta[] | undefined) ?? [];
      items.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('تعذر جلب قائمة الكتب.'));
  });
  updateSummaryCacheFromList(list);
  return list;
}

export async function getPdfBookMeta(id: string): Promise<PdfBookMeta | null> {
  const db = await openPdfLibraryDb();
  return new Promise<PdfBookMeta | null>((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).get(id);
    req.onsuccess = () => resolve((req.result as PdfBookMeta | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('تعذر قراءة بيانات الكتاب.'));
  });
}

export async function loadPdfBookBuffer(id: string): Promise<ArrayBuffer | null> {
  const db = await openPdfLibraryDb();
  return new Promise<ArrayBuffer | null>((resolve, reject) => {
    const tx = db.transaction(FILES_STORE, 'readonly');
    const req = tx.objectStore(FILES_STORE).get(id);
    req.onsuccess = () => {
      const record = req.result as PdfFileRecord | undefined;
      resolve(record?.buffer ?? null);
    };
    req.onerror = () => reject(req.error ?? new Error('تعذر تحميل ملف الكتاب.'));
  });
}

export async function saveNewPdfBook(meta: PdfBookMeta, buffer: ArrayBuffer): Promise<void> {
  const db = await openPdfLibraryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, FILES_STORE], 'readwrite');
    tx.objectStore(META_STORE).put(meta);
    tx.objectStore(FILES_STORE).put({ id: meta.id, buffer } satisfies PdfFileRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر حفظ الكتاب في المكتبة.'));
  });
  await listPdfBooks().catch(() => undefined);
}

export async function updatePdfBookMeta(
  id: string,
  patch: Partial<PdfBookMeta>
): Promise<PdfBookMeta | null> {
  const db = await openPdfLibraryDb();
  const updated = await new Promise<PdfBookMeta | null>((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const store = tx.objectStore(META_STORE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as PdfBookMeta | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const next: PdfBookMeta = { ...existing, ...patch, id: existing.id };
      const putReq = store.put(next);
      putReq.onsuccess = () => resolve(next);
      putReq.onerror = () => reject(putReq.error ?? new Error('تعذر تحديث بيانات الكتاب.'));
    };
    getReq.onerror = () => reject(getReq.error ?? new Error('تعذر تحديث بيانات الكتاب.'));
  });
  if (updated) {
    await listPdfBooks().catch(() => undefined);
  }
  return updated;
}

export async function deletePdfBook(id: string): Promise<void> {
  const db = await openPdfLibraryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, FILES_STORE], 'readwrite');
    tx.objectStore(META_STORE).delete(id);
    tx.objectStore(FILES_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر حذف الكتاب.'));
  });
  await listPdfBooks().catch(() => undefined);
}

export function createPdfBookId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `book_${crypto.randomUUID()}`;
  }
  return `book_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
