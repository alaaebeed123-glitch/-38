import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check, Loader2, Search, X } from 'lucide-react';
import {
  getCachedMushafDataset,
  INITIAL_MUSHAF_SURAHS,
  loadMushafDatasetCached,
  toArabicDigits,
  type MushafDataset,
  type MushafSurahMeta,
} from '../../utils/mushafData';
import { normalizeSurahNameForMatch } from '../../utils/quranIndexData';
import { extractSurahAyahTexts } from '../../utils/tafsirData';

interface WhiteboardAyahPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertAyahCard: (formattedText: string) => void;
}

const MAX_AYAH_RANGE = 6;

function normalizeArabicTextForMatch(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim()
    .toLowerCase();
}

export const WhiteboardAyahPickerModal: React.FC<WhiteboardAyahPickerModalProps> = ({
  isOpen,
  onClose,
  onInsertAyahCard,
}) => {
  const [dataset, setDataset] = useState<MushafDataset | null>(() => getCachedMushafDataset());
  const [isLoading, setIsLoading] = useState(false);
  const [surahQuery, setSurahQuery] = useState('');
  const [ayahQuery, setAyahQuery] = useState('');
  const [selectedSurahId, setSelectedSurahId] = useState<number>(1);
  const [fromAyah, setFromAyah] = useState<number>(1);
  const [toAyah, setToAyah] = useState<number>(1);
  const [includeRef, setIncludeRef] = useState<boolean>(true);

  useEffect(() => {
    if (!isOpen) return;
    if (dataset) return;
    let cancelled = false;
    setIsLoading(true);
    void loadMushafDatasetCached().then((loaded) => {
      if (cancelled) return;
      if (loaded) setDataset(loaded);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, dataset]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, onClose]);

  const surahs: MushafSurahMeta[] = useMemo(
    () => dataset?.surahs ?? INITIAL_MUSHAF_SURAHS,
    [dataset]
  );

  const selectedSurah = useMemo(
    () => surahs.find((s) => s.id === selectedSurahId) ?? surahs[0],
    [surahs, selectedSurahId]
  );

  const filteredSurahs = useMemo(() => {
    const norm = normalizeSurahNameForMatch(surahQuery);
    if (!norm) return surahs;
    const rawNum = surahQuery.trim();
    return surahs.filter((s) => {
      const sNorm = normalizeSurahNameForMatch(s.name);
      return sNorm.includes(norm) || String(s.id) === rawNum || toArabicDigits(s.id) === rawNum;
    });
  }, [surahs, surahQuery]);

  const surahAyahMap = useMemo(() => {
    if (!dataset || !selectedSurah) return new Map<number, string>();
    return extractSurahAyahTexts(dataset, selectedSurah.id);
  }, [dataset, selectedSurah]);

  const ayahEntries = useMemo(() => {
    const entries = Array.from(surahAyahMap.entries()).sort((a, b) => a[0] - b[0]);
    const q = normalizeArabicTextForMatch(ayahQuery);
    if (!q) return entries;
    return entries.filter(
      ([num, text]) =>
        String(num) === ayahQuery.trim() ||
        toArabicDigits(num) === ayahQuery.trim() ||
        normalizeArabicTextForMatch(text).includes(q)
    );
  }, [surahAyahMap, ayahQuery]);

  const maxSelectableTo = useMemo(() => {
    const total = selectedSurah?.totalAyat ?? 1;
    return Math.min(total, fromAyah + MAX_AYAH_RANGE - 1);
  }, [selectedSurah, fromAyah]);

  const effectiveToAyah = Math.max(fromAyah, Math.min(toAyah, maxSelectableTo));

  const previewText = useMemo(() => {
    if (!selectedSurah || surahAyahMap.size === 0) return '';
    const chunks: string[] = [];
    for (let a = fromAyah; a <= effectiveToAyah; a++) {
      const txt = surahAyahMap.get(a);
      if (txt) {
        chunks.push(
          effectiveToAyah > fromAyah ? `${txt} ﴿${toArabicDigits(a)}﴾` : txt
        );
      }
    }
    if (chunks.length === 0) return '';
    const body =
      effectiveToAyah > fromAyah
        ? `﴿ ${chunks.join(' ')} ﴾`
        : `﴿ ${chunks[0]} ﴾`;
    if (!includeRef) return body;
    const refRange =
      effectiveToAyah > fromAyah
        ? `${toArabicDigits(fromAyah)}–${toArabicDigits(effectiveToAyah)}`
        : toArabicDigits(fromAyah);
    return `${body}\n[${selectedSurah.name}: ${refRange}]`;
  }, [selectedSurah, surahAyahMap, fromAyah, effectiveToAyah, includeRef]);

  const handleSelectSurah = (surahId: number) => {
    setSelectedSurahId(surahId);
    setFromAyah(1);
    setToAyah(1);
    setAyahQuery('');
  };

  const handleClickAyah = (ayahNum: number) => {
    setFromAyah(ayahNum);
    setToAyah(ayahNum);
  };

  const handleConfirmInsert = () => {
    if (!previewText) return;
    onInsertAyahCard(previewText);
    onClose();
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="wb-ayah-modal-backdrop"
      dir="rtl"
      data-annotation-ui="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="wb-ayah-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="إدراج آية قرآنية إلى السبورة"
      >
        <header className="wb-ayah-modal-header">
          <div className="wb-ayah-modal-title-wrap">
            <BookOpen className="w-4 h-4 text-[#0035D1]" aria-hidden="true" />
            <h2 className="wb-ayah-modal-title">إدراج آية قرآنية للسبورة</h2>
          </div>
          <button
            type="button"
            className="wb-icon-btn"
            onClick={onClose}
            aria-label="إغلاق"
            title="إغلاق (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="wb-ayah-modal-body">
          {/* Right Column: Surahs */}
          <div className="wb-ayah-surah-col">
            <div className="wb-ayah-search-box">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <input
                type="text"
                className="wb-ayah-search-input"
                value={surahQuery}
                onChange={(e) => setSurahQuery(e.target.value)}
                placeholder="اسم السورة أو رقمها..."
                aria-label="بحث عن سورة"
              />
            </div>

            <div className="wb-ayah-surah-list" role="listbox" aria-label="قائمة السور">
              {filteredSurahs.map((s) => {
                const active = s.id === selectedSurah?.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`wb-ayah-surah-item ${active ? 'is-active' : ''}`}
                    onClick={() => handleSelectSurah(s.id)}
                  >
                    <span className="wb-ayah-surah-num tabular-nums">
                      {toArabicDigits(s.id)}
                    </span>
                    <span className="wb-ayah-surah-name">{s.name}</span>
                    <span className="wb-ayah-surah-count tabular-nums">
                      {toArabicDigits(s.totalAyat)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Left Column: Ayahs & Range */}
          <div className="wb-ayah-verse-col">
            <div className="wb-ayah-verse-top">
              <div className="wb-ayah-search-box flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  className="wb-ayah-search-input"
                  value={ayahQuery}
                  onChange={(e) => setAyahQuery(e.target.value)}
                  placeholder="ابحث داخل السورة أو برقم الآية..."
                  aria-label="بحث في الآيات"
                />
              </div>

              <div className="wb-ayah-range-controls">
                <label className="wb-ayah-range-field">
                  <span>من</span>
                  <select
                    value={fromAyah}
                    onChange={(e) => {
                      const nextFrom = Number(e.target.value);
                      setFromAyah(nextFrom);
                      if (toAyah < nextFrom) setToAyah(nextFrom);
                    }}
                    aria-label="من الآية"
                  >
                    {Array.from({ length: selectedSurah?.totalAyat ?? 1 }, (_, i) => i + 1).map(
                      (n) => (
                        <option key={n} value={n}>
                          {toArabicDigits(n)}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label className="wb-ayah-range-field">
                  <span>إلى</span>
                  <select
                    value={effectiveToAyah}
                    onChange={(e) => setToAyah(Number(e.target.value))}
                    aria-label="إلى الآية"
                  >
                    {Array.from(
                      { length: Math.max(1, maxSelectableTo - fromAyah + 1) },
                      (_, i) => fromAyah + i
                    ).map((n) => (
                      <option key={n} value={n}>
                        {toArabicDigits(n)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="wb-ayah-verse-list">
              {isLoading && surahAyahMap.size === 0 ? (
                <div className="wb-ayah-loading">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0035D1]" />
                  <span>جارٍ تحميل آيات المصحف...</span>
                </div>
              ) : ayahEntries.length === 0 ? (
                <div className="wb-ayah-empty">لا توجد نتائج مطابقة في هذه السورة</div>
              ) : (
                ayahEntries.map(([ayahNum, ayahText]) => {
                  const inSelectedRange = ayahNum >= fromAyah && ayahNum <= effectiveToAyah;
                  return (
                    <button
                      key={ayahNum}
                      type="button"
                      className={`wb-ayah-verse-row ${inSelectedRange ? 'is-selected' : ''}`}
                      onClick={() => handleClickAyah(ayahNum)}
                      onDoubleClick={() => {
                        const refText = includeRef
                          ? `\n[${selectedSurah.name}: ${toArabicDigits(ayahNum)}]`
                          : '';
                        onInsertAyahCard(`﴿ ${ayahText} ﴾${refText}`);
                        onClose();
                      }}
                    >
                      <span className="wb-ayah-verse-num tabular-nums">
                        {toArabicDigits(ayahNum)}
                      </span>
                      <span className="wb-ayah-verse-text">{ayahText}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <footer className="wb-ayah-modal-footer">
          <label className="wb-ayah-ref-toggle">
            <input
              type="checkbox"
              checked={includeRef}
              onChange={(e) => setIncludeRef(e.target.checked)}
            />
            <span>إظهار اسم السورة ورقم الآية</span>
          </label>

          <div className="wb-ayah-modal-actions">
            <button type="button" className="wb-action-btn" onClick={onClose}>
              إلغاء
            </button>
            <button
              type="button"
              className="wb-action-btn is-primary"
              disabled={!previewText}
              onClick={handleConfirmInsert}
            >
              <Check className="w-4 h-4" />
              <span>إدراج في السبورة</span>
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};
