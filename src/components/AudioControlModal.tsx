import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Infinity as InfinityIcon,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  toArabicDigits,
  type MushafDataset,
  type MushafSurahMeta,
} from '../utils/mushafData';
import {
  AUDIO_PAUSE_GAP_OPTIONS,
  QURAN_RECITERS,
  compareAyahRefs,
  computeAyahRangeEnd,
  countAyahsBetween,
  getNextQuranAyah,
  getPageAyahSpan,
  type AudioPauseGap,
  type PlaybackRateOption,
  type ReciterId,
} from '../utils/quranAudio';
import { extractSurahAyahTexts } from '../utils/tafsirData';

export interface AudioControlTarget {
  surahId: number;
  ayahNum: number;
  initialMode?: 'single' | 'range';
  fromQuickBar?: boolean;
}

export interface AudioControlApplyPayload {
  surahId: number;
  ayahNum: number;
  reciterId: ReciterId;
  rate: PlaybackRateOption;
  repeat: number;
  repeatSectionCount: number;
  ayahCount: number;
  autoFollow: boolean;
  pauseGap: AudioPauseGap;
  fromQuickBar?: boolean;
}

type AudioSelectionMode = 'single' | 'range' | 'page' | 'continuous';
type ActiveAyahPickerId = 'from' | 'to' | null;

interface AudioControlModalProps {
  target: AudioControlTarget | null;
  onClose: () => void;
  surahMetaMap: Map<number, MushafSurahMeta>;
  mushafDataset: MushafDataset | null;
  currentPageNum?: number;
  reciterId: ReciterId;
  rate: PlaybackRateOption;
  repeat: number;
  repeatSectionCount: number;
  ayahCount: number;
  autoFollow: boolean;
  pauseGap: AudioPauseGap;
  activeSessionTotal?: number;
  activeSessionRepeatSectionCount?: number;
  activeAudioTarget: AudioControlTarget | null;
  activeSectionStart?: AudioControlTarget | null;
  isPlaying: boolean;
  isLoading: boolean;
  onStartPlayback: (payload: AudioControlApplyPayload) => void;
  onPausePlayback: () => void;
  onStopPlayback?: () => void;
}

interface RepeatCountControlProps {
  title: string;
  subtitle?: string;
  value: number;
  onChange: (nextValue: number) => void;
  allowInfinite?: boolean;
  stepperAriaLabel: string;
  inputAriaLabel: string;
}

const normalizeRepeatDigits = (raw: string): string =>
  raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

const RepeatCountControl: React.FC<RepeatCountControlProps> = ({
  title,
  subtitle,
  value,
  onChange,
  allowInfinite = true,
  stepperAriaLabel,
  inputAriaLabel,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [inputDraft, setInputDraft] = useState('');
  const lastNumericRef = useRef<number>(value > 0 ? value : 1);

  useEffect(() => {
    setIsEditing(false);
    setInputDraft('');
    if (value > 0) {
      lastNumericRef.current = value;
    }
  }, [value]);

  const effectiveValue = !allowInfinite && value === 0 ? 1 : value;
  const isInfinite = allowInfinite && effectiveValue === 0;

  return (
    <div className="audio-toggle-row audio-repeat-row">
      <div className="audio-repeat-heading">
        <span className="audio-toggle-title">{title}</span>
        {subtitle && <span className="audio-toggle-hint">{subtitle}</span>}
      </div>

      <div className="audio-repeat-controls">
        <div
          className={`audio-repeat-stepper ${isInfinite ? 'is-infinite' : ''}`}
          role="group"
          aria-label={stepperAriaLabel}
        >
          <button
            type="button"
            className="audio-stepper-btn"
            disabled={effectiveValue === 1}
            aria-label={`إنقاص ${title}`}
            title="إنقاص"
            onClick={() => {
              setIsEditing(false);
              onChange(effectiveValue === 0 ? 1 : Math.max(1, effectiveValue - 1));
            }}
          >
            <Minus className="w-3.5 h-3.5" strokeWidth={2.4} aria-hidden="true" />
          </button>

          <input
            type="text"
            inputMode="numeric"
            aria-label={inputAriaLabel}
            className="audio-stepper-input"
            value={
              isEditing
                ? inputDraft
                : isInfinite
                ? '∞'
                : toArabicDigits(effectiveValue)
            }
            onFocus={(e) => {
              setIsEditing(true);
              setInputDraft(isInfinite ? '' : String(effectiveValue));
              requestAnimationFrame(() => e.target.select());
            }}
            onChange={(e) => {
              const cleaned = normalizeRepeatDigits(e.target.value)
                .replace(/\D+/g, '')
                .slice(0, 2);
              setInputDraft(cleaned);
              if (cleaned.length > 0) {
                const parsed = Number(cleaned);
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 99) {
                  onChange(parsed);
                }
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIsEditing(false);
                onChange(isInfinite ? 2 : Math.min(99, effectiveValue + 1));
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIsEditing(false);
                onChange(isInfinite ? 1 : Math.max(1, effectiveValue - 1));
              }
            }}
            onBlur={() => {
              setIsEditing(false);
            }}
          />

          <button
            type="button"
            className="audio-stepper-btn"
            disabled={effectiveValue >= 99}
            aria-label={`زيادة ${title}`}
            title="زيادة"
            onClick={() => {
              setIsEditing(false);
              onChange(isInfinite ? 2 : Math.min(99, effectiveValue + 1));
            }}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        {allowInfinite && (
          <button
            type="button"
            aria-pressed={isInfinite}
            className={`audio-infinite-toggle-btn ${isInfinite ? 'is-active' : ''}`}
            title={isInfinite ? 'العودة إلى العدد المحدد' : `تشغيل ${title} بشكل مستمر`}
            onClick={() => {
              setIsEditing(false);
              if (isInfinite) {
                onChange(Math.max(1, lastNumericRef.current || 1));
              } else {
                onChange(0);
              }
            }}
          >
            <InfinityIcon className="w-3.5 h-3.5" strokeWidth={2.3} aria-hidden="true" />
            <span>مستمر</span>
          </button>
        )}
      </div>
    </div>
  );
};

interface MushafAyahPickerProps {
  surahName: string;
  ayahOptions: number[];
  ayahTexts: Map<number, string>;
  selectedAyah: number;
  onSelectAyah: (ayahNum: number) => void;
  ariaLabel: string;
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
}

const MushafAyahPicker: React.FC<MushafAyahPickerProps> = ({
  surahName,
  ayahOptions,
  ayahTexts,
  selectedAyah,
  onSelectAyah,
  ariaLabel,
  isOpen,
  onToggleOpen,
  onClose,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openAbove: boolean;
  }>({
    top: 0,
    left: 0,
    width: 340,
    maxHeight: 300,
    openAbove: false,
  });

  const selectedText = ayahTexts.get(selectedAyah) ?? '';

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || typeof window === 'undefined') return;

    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 12;
      const popoverW = Math.min(460, vw - margin * 2);
      const modalCard = btn.closest('.audio-modal-card');
      const cardRect = modalCard ? modalCard.getBoundingClientRect() : null;

      // Align horizontally with the modal card when possible, clamped inside viewport
      let left = cardRect
        ? cardRect.left + (cardRect.width - popoverW) * 0.5
        : rect.left;
      left = Math.max(margin, Math.min(vw - popoverW - margin, left));

      const spaceBelow = vh - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
      const availH = openAbove ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(180, Math.min(340, availH - 8));
      const top = openAbove ? rect.top - 6 : rect.bottom + 6;

      setCoords({
        top,
        left,
        width: popoverW,
        maxHeight,
        openAbove,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition, { passive: true });
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  // Auto-scroll selected ayah into center when dropdown opens
  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => {
      const activeItem = listRef.current?.querySelector<HTMLElement>('[data-selected="true"]');
      if (activeItem) {
        activeItem.scrollIntoView({ block: 'center' });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, selectedAyah]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const targetEl = e.target as Node | null;
      if (
        (triggerRef.current && triggerRef.current.contains(targetEl)) ||
        (popoverRef.current && popoverRef.current.contains(targetEl))
      ) {
        return;
      }
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, onClose]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`audio-ayah-picker-trigger ${isOpen ? 'is-open' : ''}`}
        onClick={onToggleOpen}
      >
        <span className="audio-ayah-trigger-num">
          {toArabicDigits(selectedAyah)}
        </span>
        <span className="audio-ayah-trigger-text">
          {selectedText || `الآية ${toArabicDigits(selectedAyah)}`}
        </span>
        <ChevronDown
          className={`audio-ayah-trigger-chevron w-3.5 h-3.5 ${isOpen ? 'is-rotated' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            className={`audio-ayah-dropdown-popover ${coords.openAbove ? 'is-above' : 'is-below'}`}
            style={{
              left: `${Math.round(coords.left)}px`,
              width: `${Math.round(coords.width)}px`,
              maxHeight: `${Math.round(coords.maxHeight)}px`,
              ...(coords.openAbove
                ? { bottom: `${Math.round(window.innerHeight - coords.top)}px` }
                : { top: `${Math.round(coords.top)}px` }),
            }}
            role="dialog"
            aria-label={`آيات سورة ${surahName}`}
            dir="rtl"
            data-annotation-ui="true"
          >
            <div className="audio-ayah-dropdown-head">
              <div className="audio-ayah-dropdown-title-row">
                <span className="audio-ayah-dropdown-surah">سورة {surahName}</span>
                <span className="audio-ayah-dropdown-count">
                  {toArabicDigits(ayahOptions.length)} آية
                </span>
              </div>
              <button
                type="button"
                className="audio-ayah-dropdown-close"
                onClick={onClose}
                aria-label="إغلاق قائمة الآيات"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2.2} />
              </button>
            </div>

            <div
              ref={listRef}
              className="audio-ayah-dropdown-list"
              role="listbox"
              aria-label={`اختر آية من سورة ${surahName}`}
            >
              {ayahOptions.map((num) => {
                const isSelected = num === selectedAyah;
                const text = ayahTexts.get(num) ?? '';
                return (
                  <button
                    key={num}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-selected={isSelected ? 'true' : 'false'}
                    className={`audio-ayah-option-row ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      onSelectAyah(num);
                      onClose();
                    }}
                  >
                    <span className="audio-ayah-option-num">
                      {toArabicDigits(num)}
                    </span>
                    <span className="audio-ayah-option-text">
                      {text || `الآية ${toArabicDigits(num)}`}
                    </span>
                    {isSelected && (
                      <Check
                        className="audio-ayah-option-check w-4 h-4 shrink-0"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export const AudioControlModal: React.FC<AudioControlModalProps> = ({
  target,
  onClose,
  surahMetaMap,
  mushafDataset,
  currentPageNum,
  reciterId,
  rate,
  repeat,
  repeatSectionCount,
  ayahCount,
  autoFollow,
  pauseGap,
  activeSessionTotal,
  activeSessionRepeatSectionCount,
  activeAudioTarget,
  activeSectionStart,
  isPlaying,
  isLoading,
  onStartPlayback,
  onPausePlayback,
  onStopPlayback,
}) => {
  const modalCardRef = useRef<HTMLFormElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [selectionMode, setSelectionMode] = useState<AudioSelectionMode>('single');
  const [activeAyahPicker, setActiveAyahPicker] = useState<ActiveAyahPickerId>(null);

  // Ayah / Range scope state
  const [fromSurahId, setFromSurahId] = useState<number>(target?.surahId ?? 1);
  const [fromAyah, setFromAyah] = useState<number>(target?.ayahNum ?? 1);
  const [toSurahId, setToSurahId] = useState<number>(target?.surahId ?? 1);
  const [toAyah, setToAyah] = useState<number>(target?.ayahNum ?? 1);

  // Unified playback control drafts
  const [reciterDraft, setReciterDraft] = useState<ReciterId>(reciterId);
  const [pauseGapDraft, setPauseGapDraft] = useState<AudioPauseGap>(pauseGap);
  const [autoFollowDraft, setAutoFollowDraft] = useState<boolean>(autoFollow);
  const [repeatDraft, setRepeatDraft] = useState<number>(repeat);
  const [repeatSectionCountDraft, setRepeatSectionCountDraft] =
    useState<number>(repeatSectionCount);

  const orderedSurahs = useMemo(
    () => Array.from(surahMetaMap.values()).sort((a, b) => a.id - b.id),
    [surahMetaMap]
  );

  const teachingReciters = useMemo(
    () => QURAN_RECITERS.filter((r) => r.id === 'Husary_Muallim_128kbps'),
    []
  );
  const murattalReciters = useMemo(
    () => QURAN_RECITERS.filter((r) => r.id !== 'Husary_Muallim_128kbps'),
    []
  );

  const latestInitContextRef = useRef({
    reciterId,
    pauseGap,
    autoFollow,
    repeat,
    repeatSectionCount,
    ayahCount,
    activeSessionTotal,
    activeSessionRepeatSectionCount,
    activeAudioTarget,
    activeSectionStart,
    mushafDataset,
    currentPageNum,
  });
  latestInitContextRef.current = {
    reciterId,
    pauseGap,
    autoFollow,
    repeat,
    repeatSectionCount,
    ayahCount,
    activeSessionTotal,
    activeSessionRepeatSectionCount,
    activeAudioTarget,
    activeSectionStart,
    mushafDataset,
    currentPageNum,
  };

  useEffect(() => {
    if (!target) {
      setActiveAyahPicker(null);
      return;
    }
    const init = latestInitContextRef.current;
    const meta = surahMetaMap.get(target.surahId);
    const total = meta?.totalAyat ?? 7;
    const clampedFromAyah = Math.max(1, Math.min(total, target.ayahNum));

    const activeTotalForMatch = init.activeSessionTotal;
    const matchesActiveSession = Boolean(
      init.activeAudioTarget &&
        activeTotalForMatch !== undefined &&
        (activeTotalForMatch > 1 && init.activeSectionStart
          ? init.activeSectionStart.surahId === target.surahId &&
            init.activeSectionStart.ayahNum === clampedFromAyah
          : init.activeAudioTarget.surahId === target.surahId &&
            init.activeAudioTarget.ayahNum === clampedFromAyah)
    );

    const effectiveCount = matchesActiveSession
      ? init.activeSessionTotal!
      : init.ayahCount;

    const initPageSpan = init.currentPageNum
      ? getPageAyahSpan(init.mushafDataset, init.currentPageNum, init.currentPageNum, surahMetaMap)
      : null;
    const initPageSpanCount = initPageSpan
      ? countAyahsBetween(initPageSpan.start, initPageSpan.end, surahMetaMap)
      : 0;
    const requestedRangeMode = target.initialMode === 'range';
    const matchesCurrentPageSpan = Boolean(
      !requestedRangeMode &&
        initPageSpan &&
        effectiveCount > 1 &&
        effectiveCount === initPageSpanCount &&
        target.surahId === initPageSpan.start.surahId &&
        clampedFromAyah === initPageSpan.start.ayahNum
    );

    const initialMode: AudioSelectionMode = requestedRangeMode
      ? 'range'
      : matchesCurrentPageSpan
      ? 'page'
      : effectiveCount > 1
      ? 'range'
      : matchesActiveSession && effectiveCount === 0
      ? 'continuous'
      : 'single';
    setSelectionMode(initialMode);
    setActiveAyahPicker(null);

    const endInfo =
      effectiveCount > 1
        ? computeAyahRangeEnd(target.surahId, clampedFromAyah, effectiveCount, surahMetaMap)
        : requestedRangeMode && clampedFromAyah < total
        ? { end: { surahId: target.surahId, ayahNum: clampedFromAyah + 1 }, actualCount: 2 }
        : { end: { surahId: target.surahId, ayahNum: clampedFromAyah }, actualCount: 1 };

    setFromSurahId(target.surahId);
    setFromAyah(clampedFromAyah);
    setToSurahId(endInfo.end.surahId);
    setToAyah(endInfo.end.ayahNum);

    setReciterDraft(init.reciterId);
    setPauseGapDraft(init.pauseGap);
    setAutoFollowDraft(init.autoFollow);
    setRepeatDraft(initialMode !== 'single' && init.repeat === 0 ? 1 : init.repeat);
    setRepeatSectionCountDraft(
      requestedRangeMode
        ? init.repeatSectionCount !== 1
          ? init.repeatSectionCount
          : 0
        : effectiveCount === 0
        ? 1
        : init.activeSessionRepeatSectionCount ?? init.repeatSectionCount
    );
  }, [target, surahMetaMap]);

  const isOpen = Boolean(target);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalCardRef.current?.focus({ preventScroll: true });
    return () => {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeAyahPicker !== null) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, activeAyahPicker]);

  const fromSurahMeta = surahMetaMap.get(fromSurahId);
  const toSurahMeta = surahMetaMap.get(toSurahId);
  const fromSurahTotal = fromSurahMeta?.totalAyat ?? 7;
  const toSurahTotal = toSurahMeta?.totalAyat ?? 7;

  const fromAyahOptions = useMemo(
    () => Array.from({ length: fromSurahTotal }, (_, i) => i + 1),
    [fromSurahTotal]
  );

  const toSurahOptions = useMemo(
    () => orderedSurahs.filter((s) => s.id >= fromSurahId),
    [orderedSurahs, fromSurahId]
  );

  const toAyahOptions = useMemo(() => {
    const minAyah = toSurahId === fromSurahId ? fromAyah : 1;
    const count = Math.max(0, toSurahTotal - minAyah + 1);
    return Array.from({ length: count }, (_, i) => minAyah + i);
  }, [toSurahTotal, toSurahId, fromSurahId, fromAyah]);

  const fromSurahAyahTexts = useMemo(
    () => extractSurahAyahTexts(mushafDataset, fromSurahId),
    [mushafDataset, fromSurahId]
  );

  const toSurahAyahTexts = useMemo(
    () =>
      toSurahId === fromSurahId
        ? fromSurahAyahTexts
        : extractSurahAyahTexts(mushafDataset, toSurahId),
    [mushafDataset, toSurahId, fromSurahId, fromSurahAyahTexts]
  );

  const currentPageSpan = useMemo(() => {
    if (!currentPageNum) return null;
    return getPageAyahSpan(mushafDataset, currentPageNum, currentPageNum, surahMetaMap);
  }, [mushafDataset, currentPageNum, surahMetaMap]);

  const resolvedSelection = useMemo(() => {
    const start = { surahId: fromSurahId, ayahNum: fromAyah };
    if (selectionMode === 'single') {
      return { start, count: 1 };
    }
    if (selectionMode === 'continuous') {
      return { start, count: 0 };
    }
    if (selectionMode === 'page' && currentPageSpan) {
      return {
        start: currentPageSpan.start,
        count: countAyahsBetween(currentPageSpan.start, currentPageSpan.end, surahMetaMap),
      };
    }
    const end = { surahId: toSurahId, ayahNum: toAyah };
    const [orderedStart, orderedEnd] =
      compareAyahRefs(start, end) <= 0 ? [start, end] : [end, start];
    return {
      start: orderedStart,
      count: countAyahsBetween(orderedStart, orderedEnd, surahMetaMap),
    };
  }, [selectionMode, fromSurahId, fromAyah, toSurahId, toAyah, currentPageSpan, surahMetaMap]);

  const canRepeatSection = resolvedSelection.count > 1;
  const selectionSummaryText = useMemo(() => {
    if (resolvedSelection.count === 0) return 'تلاوة متصلة';
    if (resolvedSelection.count === 1) return 'آية واحدة';
    if (resolvedSelection.count === 2) return 'آيتان';
    if (resolvedSelection.count <= 10) return `${toArabicDigits(resolvedSelection.count)} آيات`;
    return `${toArabicDigits(resolvedSelection.count)} آية`;
  }, [resolvedSelection]);

  if (!target || typeof document === 'undefined') return null;

  const isSameActiveTarget =
    activeAudioTarget?.surahId === resolvedSelection.start.surahId &&
    activeAudioTarget?.ayahNum === resolvedSelection.start.ayahNum;
  const isLoadingThisTarget = Boolean(isSameActiveTarget && isLoading);
  const canStopSession = Boolean(activeAudioTarget || isPlaying || isLoading);

  const handleChangeFromSurah = (nextSid: number) => {
    setFromSurahId(nextSid);
    setFromAyah(1);
    if (toSurahId < nextSid) {
      setToSurahId(nextSid);
      setToAyah(1);
    }
    setActiveAyahPicker(null);
  };

  const handleChangeFromAyah = (nextAyah: number) => {
    setFromAyah(nextAyah);
    if (toSurahId === fromSurahId && toAyah < nextAyah) {
      setToAyah(nextAyah);
    }
  };

  const handleChangeToSurah = (nextSid: number) => {
    const safeSid = Math.max(fromSurahId, nextSid);
    const nextTotal = surahMetaMap.get(safeSid)?.totalAyat ?? 7;
    const minAyah = safeSid === fromSurahId ? fromAyah : 1;
    setToSurahId(safeSid);
    setToAyah(Math.min(nextTotal, minAyah));
    setActiveAyahPicker(null);
  };

  const handleChangeToAyah = (nextAyah: number) => {
    const minAyah = toSurahId === fromSurahId ? fromAyah : 1;
    setToAyah(Math.max(minAyah, nextAyah));
  };

  const handleSelectCurrentPage = () => {
    if (!currentPageSpan) return;
    setSelectionMode('page');
    setFromSurahId(currentPageSpan.start.surahId);
    setFromAyah(currentPageSpan.start.ayahNum);
    setToSurahId(currentPageSpan.end.surahId);
    setToAyah(currentPageSpan.end.ayahNum);
    if (repeatDraft === 0) {
      setRepeatDraft(1);
    }
    setActiveAyahPicker(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveAyahPicker(null);
    const resolvedAyahRepeat =
      selectionMode === 'continuous'
        ? repeat
        : canRepeatSection && repeatDraft === 0
        ? 1
        : repeatDraft;
    onStartPlayback({
      surahId: resolvedSelection.start.surahId,
      ayahNum: resolvedSelection.start.ayahNum,
      reciterId: reciterDraft,
      rate,
      repeat: resolvedAyahRepeat,
      repeatSectionCount: canRepeatSection ? repeatSectionCountDraft : 1,
      ayahCount: resolvedSelection.count,
      autoFollow: autoFollowDraft,
      pauseGap: pauseGapDraft,
      fromQuickBar: target.fromQuickBar,
    });
    onClose();
  };

  return createPortal(
    <div
      className="audio-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="التحكم في التلاوة والمقطع"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (activeAyahPicker !== null) {
            setActiveAyahPicker(null);
            return;
          }
          onClose();
        }
      }}
    >
      <form
        ref={modalCardRef}
        tabIndex={-1}
        className="audio-modal-card"
        data-annotation-ui="true"
        onSubmit={handleSubmit}
      >
        {/* Header: Title + Close */}
        <header className="audio-modal-header">
          <div className="audio-modal-header-right">
            <span className="audio-modal-title-icon" aria-hidden="true">
              <Volume2 className="w-4 h-4" strokeWidth={2.1} />
            </span>
            <h2 className="audio-modal-heading">ضبط التلاوة</h2>
          </div>

          <button
            type="button"
            className="audio-modal-close-btn"
            onClick={onClose}
            aria-label="إغلاق نافذة التلاوة"
            title="إغلاق (Esc)"
          >
            <X className="w-4 h-4" strokeWidth={2.2} />
          </button>
        </header>

        <div className="audio-modal-body">
          {/* 1. القارئ */}
          <section className="audio-section" aria-labelledby="audio-sec-reciter">
            <div className="audio-section-head">
              <span id="audio-sec-reciter" className="audio-section-label">
                القارئ
              </span>
            </div>
            <div className="audio-group-card">
              <div className="audio-reciter-box">
                <div className="audio-select-wrap">
                  <select
                    aria-label="اختيار القارئ"
                    className="audio-native-select"
                    value={reciterDraft}
                    onChange={(e) => setReciterDraft(e.target.value as ReciterId)}
                  >
                    <optgroup label="للتلقين والتحفيظ">
                      {teachingReciters.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} — {r.style}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="التلاوة المرتّلة">
                      {murattalReciters.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <ChevronDown className="audio-select-chevron w-4 h-4" aria-hidden="true" />
                </div>
              </div>
            </div>
          </section>

          {/* 2. نطاق التلاوة (آية / مقطع / الصفحة الحالية / متصل) */}
          <section className="audio-section" aria-labelledby="audio-sec-range">
            <div className="audio-section-head">
              <span id="audio-sec-range" className="audio-section-label">
                نطاق التلاوة
              </span>
              <span className="audio-range-summary">{selectionSummaryText}</span>
            </div>

            <div className="audio-group-card is-range-card">
              <div className="audio-seg-track is-4 audio-scope-track" role="tablist" aria-label="نطاق التلاوة">
                {(
                  [
                    { id: 'single', label: 'آية', disabled: false },
                    { id: 'range', label: 'مقطع', disabled: false },
                    { id: 'page', label: 'الصفحة الحالية', disabled: !currentPageSpan },
                    { id: 'continuous', label: 'متصل', disabled: false },
                  ] as const
                ).map((tab) => {
                  const active = selectionMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={tab.disabled}
                      className={`audio-seg-tab ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        if (tab.id === 'page') {
                          handleSelectCurrentPage();
                          return;
                        }
                        if (tab.id === 'range') {
                          if (toSurahId < fromSurahId) {
                            setToSurahId(fromSurahId);
                            setToAyah(fromAyah);
                          } else if (toSurahId === fromSurahId && toAyah <= fromAyah) {
                            const nextRef = getNextQuranAyah(fromSurahId, fromAyah, surahMetaMap);
                            if (nextRef) {
                              setToSurahId(nextRef.surahId);
                              setToAyah(nextRef.ayahNum);
                            } else {
                              setToAyah(fromAyah);
                            }
                          }
                          if (repeatDraft === 0) {
                            setRepeatDraft(1);
                          }
                        }
                        setSelectionMode(tab.id);
                        setActiveAyahPicker(null);
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {selectionMode === 'page' && currentPageSpan && currentPageNum ? (
                <div className="audio-page-scope-card">
                  <span className="audio-page-scope-badge">
                    صفحة {toArabicDigits(currentPageNum)}
                  </span>
                  <span className="audio-page-scope-span">
                    من {surahMetaMap.get(currentPageSpan.start.surahId)?.name ?? ''} (
                    {toArabicDigits(currentPageSpan.start.ayahNum)}) إلى{' '}
                    {surahMetaMap.get(currentPageSpan.end.surahId)?.name ?? ''} (
                    {toArabicDigits(currentPageSpan.end.ayahNum)})
                  </span>
                </div>
              ) : (
                <div className="audio-pickers-stack">
                  <div className="audio-picker-block">
                    <span className="audio-picker-kicker">
                      {selectionMode === 'single'
                        ? 'الآية'
                        : selectionMode === 'continuous'
                        ? 'يبدأ من'
                        : 'من'}
                    </span>
                    <div className="audio-dual-picker">
                      <div className="audio-pill-select-wrap is-surah-compact">
                        <select
                          aria-label="سورة البداية"
                          className="audio-pill-select"
                          value={fromSurahId}
                          onChange={(e) => handleChangeFromSurah(Number(e.target.value))}
                        >
                          {orderedSurahs.map((s) => (
                            <option key={s.id} value={s.id}>
                              {toArabicDigits(s.id)}. {s.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="audio-pill-chevron w-3.5 h-3.5" aria-hidden="true" />
                      </div>

                      <div className="audio-ayah-picker-wrap">
                        <MushafAyahPicker
                          surahName={fromSurahMeta?.name ?? ''}
                          ayahOptions={fromAyahOptions}
                          ayahTexts={fromSurahAyahTexts}
                          selectedAyah={fromAyah}
                          onSelectAyah={handleChangeFromAyah}
                          ariaLabel="اختيار آية البداية"
                          isOpen={activeAyahPicker === 'from'}
                          onToggleOpen={() =>
                            setActiveAyahPicker((prev) => (prev === 'from' ? null : 'from'))
                          }
                          onClose={() => setActiveAyahPicker(null)}
                        />
                      </div>
                    </div>
                  </div>

                  {selectionMode === 'range' && (
                    <>
                      <div className="audio-card-divider" aria-hidden="true" />
                      <div className="audio-picker-block">
                        <span className="audio-picker-kicker">إلى</span>
                        <div className="audio-dual-picker">
                          <div className="audio-pill-select-wrap is-surah-compact">
                            <select
                              aria-label="سورة النهاية"
                              className="audio-pill-select"
                              value={toSurahId}
                              onChange={(e) => handleChangeToSurah(Number(e.target.value))}
                            >
                              {toSurahOptions.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {toArabicDigits(s.id)}. {s.name}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="audio-pill-chevron w-3.5 h-3.5" aria-hidden="true" />
                          </div>

                          <div className="audio-ayah-picker-wrap">
                            <MushafAyahPicker
                              surahName={toSurahMeta?.name ?? ''}
                              ayahOptions={toAyahOptions}
                              ayahTexts={toSurahAyahTexts}
                              selectedAyah={toAyah}
                              onSelectAyah={handleChangeToAyah}
                              ariaLabel="اختيار آية النهاية"
                              isOpen={activeAyahPicker === 'to'}
                              onToggleOpen={() =>
                                setActiveAyahPicker((prev) => (prev === 'to' ? null : 'to'))
                              }
                              onClose={() => setActiveAyahPicker(null)}
                            />
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 3. الترديد والمتابعة */}
          <section className="audio-section" aria-labelledby="audio-sec-tuning">
            <div className="audio-section-head">
              <span id="audio-sec-tuning" className="audio-section-label">
                الترديد والمتابعة
              </span>
            </div>

            <div className="audio-group-card is-toggles">
              {selectionMode !== 'continuous' && (
                <>
                  <RepeatCountControl
                    title="تكرار الآية"
                    value={repeatDraft}
                    onChange={setRepeatDraft}
                    allowInfinite={!canRepeatSection}
                    stepperAriaLabel="تحديد عدد مرات تكرار الآية"
                    inputAriaLabel="عدد مرات تكرار الآية"
                  />
                  <div className="audio-card-divider" aria-hidden="true" />
                </>
              )}

              {canRepeatSection && (
                <>
                  <RepeatCountControl
                    title={selectionMode === 'page' ? 'تكرار الصفحة' : 'تكرار المقطع'}
                    value={repeatSectionCountDraft}
                    onChange={setRepeatSectionCountDraft}
                    allowInfinite
                    stepperAriaLabel="تحديد عدد مرات تكرار المقطع"
                    inputAriaLabel="عدد مرات تكرار المقطع"
                  />
                  <div className="audio-card-divider" aria-hidden="true" />
                </>
              )}

              <div className="audio-toggle-item">
                <div className="audio-toggle-row">
                  <span className="audio-toggle-title">سكتة الترديد</span>
                </div>
                <div className="audio-seg-track is-4" role="group" aria-label="سكتة الترديد">
                  {AUDIO_PAUSE_GAP_OPTIONS.map((gOpt) => (
                    <button
                      key={gOpt.id}
                      type="button"
                      aria-pressed={pauseGapDraft === gOpt.id}
                      className={`audio-seg-tab ${pauseGapDraft === gOpt.id ? 'is-active' : ''}`}
                      onClick={() => setPauseGapDraft(gOpt.id)}
                    >
                      {gOpt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="audio-card-divider" aria-hidden="true" />

              <div className="audio-toggle-row">
                <span className="audio-toggle-title">التتبع التلقائي</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoFollowDraft}
                  aria-label="التتبع التلقائي"
                  className={`audio-switch ${autoFollowDraft ? 'is-on' : ''}`}
                  onClick={() => setAutoFollowDraft((prev) => !prev)}
                >
                  <span className="audio-switch-thumb" />
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Footer: Primary Play/Apply + Contextual Pause & End */}
        <footer className="audio-modal-footer">
          <button type="submit" className="audio-footer-play-btn">
            {isLoadingThisTarget ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 audio-play-icon-rtl" fill="currentColor" aria-hidden="true" />
            )}
            <span>{isPlaying ? 'تطبيق التلاوة' : 'تشغيل التلاوة'}</span>
          </button>

          {isPlaying && (
            <button
              type="button"
              className="audio-footer-pause-btn"
              onClick={() => {
                onPausePlayback();
                onClose();
              }}
              title="إيقاف مؤقت للتلاوة"
            >
              <Pause className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true" />
              <span>مؤقت</span>
            </button>
          )}

          {canStopSession && onStopPlayback && (
            <button
              type="button"
              className="audio-footer-end-btn"
              onClick={() => {
                onStopPlayback();
                onClose();
              }}
              title="إنهاء التلاوة الحالية وإلغاء التظليل"
            >
              <Square className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true" />
              <span>إنهاء</span>
            </button>
          )}
        </footer>
      </form>
    </div>,
    document.body
  );
};
