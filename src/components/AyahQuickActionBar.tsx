import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpenText,
  Check,
  ChevronDown,
  ClipboardPlus,
  Loader2,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { toArabicDigits } from '../utils/mushafData';
import {
  REPORT_AYAH_CONTEXT_LABELS,
  REPORT_AYAH_CONTEXT_ORDER,
  type ReportAyahContextMode,
} from './reports/reportStore';

export interface AyahQuickActionTarget {
  surahId: number;
  ayahNum: number;
}

interface AyahQuickActionBarProps {
  target: AyahQuickActionTarget | null;
  pageBodyRef: React.RefObject<HTMLDivElement | null>;
  surahName: string;
  totalAyatInSurah?: number;
  reportContextMode?: ReportAyahContextMode;
  onSelectReportContextMode?: (mode: ReportAyahContextMode) => void;
  activeAudioTarget: AyahQuickActionTarget | null;
  isAudioPlaying: boolean;
  isAudioLoading: boolean;
  isSingleAudioMode: boolean;
  isAyahInReport?: boolean;
  onPlaySingleAyah: (surahId: number, ayahNum: number) => void;
  onPlayFromHere: (surahId: number, ayahNum: number) => void;
  onOpenAudioSettings: (surahId: number, ayahNum: number) => void;
  onOpenTafsir: (surahId: number, ayahNum: number) => void;
  onSendToReport?: (
    surahId: number,
    ayahNum: number,
    contextMode?: ReportAyahContextMode
  ) => Promise<'added' | 'updated' | null>;
  onClose: () => void;
}

export const AyahQuickActionBar: React.FC<AyahQuickActionBarProps> = ({
  target,
  pageBodyRef,
  surahName,
  totalAyatInSurah,
  reportContextMode = 'before_and_after',
  onSelectReportContextMode,
  activeAudioTarget,
  isAudioPlaying,
  isAudioLoading,
  isSingleAudioMode,
  isAyahInReport = false,
  onPlaySingleAyah,
  onPlayFromHere,
  onOpenAudioSettings,
  onOpenTafsir,
  onSendToReport,
  onClose,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const audioWrapRef = useRef<HTMLDivElement>(null);
  const reportWrapRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    arrowLeft: number;
    placement: 'above' | 'below' | 'clamped';
    ready: boolean;
  }>({
    left: 0,
    top: 0,
    arrowLeft: 0,
    placement: 'above',
    ready: false,
  });
  const [openMenu, setOpenMenu] = useState<'audio' | 'report' | null>(null);
  const [openMenuUpward, setOpenMenuUpward] = useState(false);
  const [audioAlignStart, setAudioAlignStart] = useState(false);
  const [reportAlignStart, setReportAlignStart] = useState(false);
  const [pendingScopeMode, setPendingScopeMode] = useState<ReportAyahContextMode | null>(null);
  const [isSendingToReport, setIsSendingToReport] = useState(false);
  const [sentToReportState, setSentToReportState] = useState<'added' | 'updated' | null>(null);

  useLayoutEffect(() => {
    setSentToReportState(null);
    setIsSendingToReport(false);
    setOpenMenu(null);
    setPendingScopeMode(null);
  }, [target?.surahId, target?.ayahNum]);

  const computeMenuAlignStart = useCallback(
    (wrapEl: HTMLDivElement | null, menuMinWidth = 176): boolean => {
      if (!wrapEl || typeof window === 'undefined') return false;
      const vv = window.visualViewport;
      const vw = vv ? vv.width : document.documentElement.clientWidth || window.innerWidth;
      const offsetLeft = vv ? vv.offsetLeft : 0;
      const wrapRect = wrapEl.getBoundingClientRect();
      return wrapRect.left + menuMinWidth > offsetLeft + vw - 12;
    },
    []
  );

  const updatePosition = useCallback(() => {
    if (!target || typeof window === 'undefined') return;
    const popEl = popoverRef.current;
    const bodyEl = pageBodyRef.current;
    const vv = window.visualViewport;
    const vw = vv ? vv.width : document.documentElement.clientWidth || window.innerWidth;
    const vh = vv ? vv.height : document.documentElement.clientHeight || window.innerHeight;
    const offsetLeft = vv ? vv.offsetLeft : 0;
    const offsetTop = vv ? vv.offsetTop : 0;

    const popW = popEl?.offsetWidth || Math.min(300, vw - 24);
    const popH = popEl?.offsetHeight || 40;
    const marginX = 12;
    const marginTop = 14;
    const marginBottom = 20;

    const key = `${target.surahId}:${target.ayahNum}`;
    const nodes = bodyEl
      ? Array.from(bodyEl.querySelectorAll<HTMLElement>(`[data-ayah-key="${key}"]`))
      : [];

    let anchorCenterX = offsetLeft + vw * 0.5;
    let anchorMinTop = offsetTop + vh * 0.5;
    let anchorMaxBottom = offsetTop + vh * 0.5;
    let minL = Infinity;
    let maxR = -Infinity;
    let firstTop = Infinity;
    let lastBottom = -Infinity;

    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.left < minL) minL = rect.left;
      if (rect.right > maxR) maxR = rect.right;
      if (rect.top < firstTop) firstTop = rect.top;
      if (rect.bottom > lastBottom) lastBottom = rect.bottom;
    }

    if (Number.isFinite(minL) && Number.isFinite(maxR)) {
      anchorCenterX = (minL + maxR) * 0.5;
    }
    if (Number.isFinite(firstTop)) anchorMinTop = firstTop;
    if (Number.isFinite(lastBottom)) anchorMaxBottom = lastBottom;

    const minLeft = offsetLeft + marginX;
    const maxLeft = Math.max(minLeft, offsetLeft + vw - popW - marginX);
    const nextLeft = Math.round(Math.max(minLeft, Math.min(maxLeft, anchorCenterX - popW * 0.5)));

    const gap = 11;
    let top = anchorMinTop - popH - gap;
    let placement: 'above' | 'below' | 'clamped' = 'above';
    if (top < offsetTop + marginTop) {
      const belowTop = anchorMaxBottom + gap;
      if (belowTop + popH <= offsetTop + vh - marginBottom) {
        top = belowTop;
        placement = 'below';
      } else {
        top = Math.max(offsetTop + marginTop, offsetTop + vh - popH - marginBottom);
        placement = 'clamped';
      }
    }

    const nextTop = Math.round(top);
    const arrowLeft = Math.round(Math.max(18, Math.min(popW - 18, anchorCenterX - nextLeft)));
    const barHeight = popEl?.offsetHeight || 40;
    const spaceBelow = offsetTop + vh - (nextTop + barHeight);
    const shouldOpenUpward = spaceBelow < 210 && nextTop - offsetTop > 210;
    setOpenMenuUpward((prev) => (prev === shouldOpenUpward ? prev : shouldOpenUpward));

    const nextAudioAlign = computeMenuAlignStart(audioWrapRef.current, 164);
    setAudioAlignStart((prev) => (prev === nextAudioAlign ? prev : nextAudioAlign));

    const nextReportAlign = computeMenuAlignStart(reportWrapRef.current, 164);
    setReportAlignStart((prev) => (prev === nextReportAlign ? prev : nextReportAlign));

    setCoords((prev) =>
      prev.left === nextLeft &&
      prev.top === nextTop &&
      prev.arrowLeft === arrowLeft &&
      prev.placement === placement &&
      prev.ready
        ? prev
        : { left: nextLeft, top: nextTop, arrowLeft, placement, ready: true }
    );
  }, [target, pageBodyRef, computeMenuAlignStart]);

  useLayoutEffect(() => {
    if (!target) {
      setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    updatePosition();
    window.addEventListener('resize', updatePosition, { passive: true });
    window.addEventListener('scroll', updatePosition, { passive: true, capture: true });
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updatePosition, { passive: true });
    vv?.addEventListener('scroll', updatePosition, { passive: true });
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, { capture: true });
      vv?.removeEventListener('resize', updatePosition);
      vv?.removeEventListener('scroll', updatePosition);
    };
  }, [target, updatePosition]);

  useEffect(() => {
    if (!target) return;

    const handlePointerDown = (e: PointerEvent) => {
      const popEl = popoverRef.current;
      const eventTarget = e.target as HTMLElement | null;
      if (!popEl) return;
      if (popEl.contains(eventTarget)) return;
      if (eventTarget?.closest('.mushaf-word-btn, .ayah-num, [data-ayah-key]')) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (openMenu !== null) {
          setOpenMenu(null);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener('pointerdown', handlePointerDown, { capture: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [target, onClose, openMenu]);

  if (!target || typeof document === 'undefined') return null;

  const isThisAyahActive = Boolean(
    activeAudioTarget &&
      activeAudioTarget.surahId === target.surahId &&
      activeAudioTarget.ayahNum === target.ayahNum
  );
  const isSinglePlaying = Boolean(isThisAyahActive && isSingleAudioMode && isAudioPlaying);
  const isSingleLoading = Boolean(isThisAyahActive && isSingleAudioMode && isAudioLoading);
  const isStreamPlaying = Boolean(isThisAyahActive && !isSingleAudioMode && isAudioPlaying);
  const isStreamLoading = Boolean(isThisAyahActive && !isSingleAudioMode && isAudioLoading);
  const isAnyAudioPlayingThisAyah = isSinglePlaying || isStreamPlaying;
  const isAnyAudioLoadingThisAyah = isSingleLoading || isStreamLoading;

  const hasPrevAyah = target.ayahNum > 1;
  const hasNextAyah = totalAyatInSurah === undefined || target.ayahNum < totalAyatInSurah;
  const effectiveDefaultMode: ReportAyahContextMode =
    reportContextMode === 'before_only' && !hasPrevAyah
      ? 'target_only'
      : reportContextMode === 'after_only' && !hasNextAyah
      ? 'target_only'
      : reportContextMode === 'before_and_after' && !hasPrevAyah && !hasNextAyah
      ? 'target_only'
      : reportContextMode;

  const handleSendWithScope = async (mode: ReportAyahContextMode, persistPreference = true) => {
    if (!target || !onSendToReport || isSendingToReport) return;
    setIsSendingToReport(true);
    setPendingScopeMode(mode);
    if (persistPreference) {
      onSelectReportContextMode?.(mode);
    }
    try {
      const res = await onSendToReport(target.surahId, target.ayahNum, mode);
      setOpenMenu(null);
      if (res) {
        setSentToReportState(res);
        window.setTimeout(() => setSentToReportState(null), 1800);
      }
    } finally {
      setIsSendingToReport(false);
      setPendingScopeMode(null);
    }
  };

  const isAudioMenuOpen = openMenu === 'audio';
  const isReportMenuOpen = openMenu === 'report';
  const arabicAyahNum = toArabicDigits(target.ayahNum);

  return createPortal(
    <div
      ref={popoverRef}
      className={`ayah-quick-popover ${coords.ready ? 'is-ready' : ''} ${
        coords.placement !== 'clamped' ? `is-${coords.placement}` : ''
      }`}
      style={{
        left: `${coords.left}px`,
        top: `${coords.top}px`,
      }}
      role="dialog"
      aria-label={`خيارات سورة ${surahName} الآية ${arabicAyahNum}`}
      dir="rtl"
      data-annotation-ui="true"
    >
      {coords.placement !== 'clamped' && (
        <span
          className={`ayah-quick-arrow is-${coords.placement}`}
          style={{ left: `${coords.arrowLeft}px` }}
          aria-hidden="true"
        />
      )}

      <div className="ayah-quick-popover-actions">
        {/* Single Unified Audio Dropdown Trigger Button */}
        <div ref={audioWrapRef} className="ayah-quick-split-wrap">
          <button
            type="button"
            className={`ayah-quick-btn is-audio-trigger ${
              isAnyAudioPlayingThisAyah ? 'is-active' : ''
            } ${isAudioMenuOpen ? 'is-menu-open' : ''}`}
            aria-expanded={isAudioMenuOpen}
            aria-haspopup="menu"
            onClick={() => {
              setAudioAlignStart(computeMenuAlignStart(audioWrapRef.current, 164));
              setOpenMenu((prev) => (prev === 'audio' ? null : 'audio'));
            }}
            title="خيارات الصوت"
          >
            {isAnyAudioLoadingThisAyah ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : isAnyAudioPlayingThisAyah ? (
              <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>الصوت</span>
            <ChevronDown
              className={`w-3 h-3 shrink-0 ayah-quick-caret ${isAudioMenuOpen ? 'is-open' : ''}`}
              aria-hidden="true"
            />
          </button>

          {isAudioMenuOpen && (
            <div
              className={`ayah-quick-menu is-audio ${openMenuUpward ? 'is-upward' : ''} ${
                audioAlignStart ? 'is-align-start' : ''
              }`}
              role="menu"
              aria-label="خيارات الصوت"
            >
              <div className="ayah-quick-menu-list">
                <button
                  type="button"
                  role="menuitem"
                  className={`ayah-quick-menu-item ${isSinglePlaying ? 'is-preferred' : ''}`}
                  onClick={() => {
                    setOpenMenu(null);
                    onPlaySingleAyah(target.surahId, target.ayahNum);
                    if (!isSinglePlaying) onClose();
                  }}
                >
                  <span className="ayah-quick-menu-item-main">
                    {isSingleLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : isSinglePlaying ? (
                      <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{isSinglePlaying ? 'إيقاف الآية' : 'الآية فقط'}</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className={`ayah-quick-menu-item ${isStreamPlaying ? 'is-preferred' : ''}`}
                  onClick={() => {
                    setOpenMenu(null);
                    onPlayFromHere(target.surahId, target.ayahNum);
                    if (!isStreamPlaying) onClose();
                  }}
                >
                  <span className="ayah-quick-menu-item-main">
                    {isStreamLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : isStreamPlaying ? (
                      <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{isStreamPlaying ? 'إيقاف التلاوة' : 'من هنا'}</span>
                  </span>
                </button>

                <span className="ayah-quick-menu-sep" aria-hidden="true" />

                <button
                  type="button"
                  role="menuitem"
                  className="ayah-quick-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onClose();
                    onOpenAudioSettings(target.surahId, target.ayahNum);
                  }}
                >
                  <span className="ayah-quick-menu-item-main">
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>إعدادات الصوت</span>
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Unified Tafsir Button */}
        <button
          type="button"
          className="ayah-quick-btn is-tafsir"
          onClick={() => {
            setOpenMenu(null);
            onClose();
            onOpenTafsir(target.surahId, target.ayahNum);
          }}
          title="عرض تفسير الآية"
        >
          <BookOpenText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>التفسير</span>
        </button>

        {/* Unified Report Split Button */}
        {onSendToReport && (
          <div ref={reportWrapRef} className="ayah-quick-split-wrap">
            <div
              className={`ayah-quick-split is-report ${
                sentToReportState || isAyahInReport ? 'is-active' : ''
              } ${isReportMenuOpen ? 'is-menu-open' : ''}`}
            >
              <button
                type="button"
                className={`ayah-quick-btn is-report is-split-main ${
                  sentToReportState || isAyahInReport ? 'is-active' : ''
                }`}
                disabled={isSendingToReport}
                onClick={() => {
                  setOpenMenu(null);
                  void handleSendWithScope(effectiveDefaultMode, false);
                }}
                title={`إرسال للتقرير مباشرة (${REPORT_AYAH_CONTEXT_LABELS[effectiveDefaultMode]})`}
              >
                {isSendingToReport ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : sentToReportState ? (
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ClipboardPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {sentToReportState === 'updated'
                    ? 'تم التحديث'
                    : sentToReportState === 'added'
                    ? 'تم الإرسال'
                    : isAyahInReport
                    ? 'تحديث'
                    : 'للتقرير'}
                </span>
              </button>

              <span className="ayah-quick-split-sep" aria-hidden="true" />

              <button
                type="button"
                className={`ayah-quick-btn is-report is-split-toggle ${
                  sentToReportState || isAyahInReport ? 'is-active' : ''
                } ${isReportMenuOpen ? 'is-menu-open' : ''}`}
                disabled={isSendingToReport}
                aria-expanded={isReportMenuOpen}
                aria-haspopup="menu"
                aria-label="اختيار نطاق الإرسال للتقرير"
                onClick={() => {
                  setReportAlignStart(computeMenuAlignStart(reportWrapRef.current, 164));
                  setOpenMenu((prev) => (prev === 'report' ? null : 'report'));
                }}
                title="اختيار نطاق الإرسال للتقرير"
              >
                <ChevronDown
                  className={`w-3 h-3 shrink-0 ayah-quick-caret ${
                    isReportMenuOpen ? 'is-open' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {isReportMenuOpen && (
              <div
                className={`ayah-quick-menu is-report ${openMenuUpward ? 'is-upward' : ''} ${
                  reportAlignStart ? 'is-align-start' : ''
                }`}
                role="menu"
                aria-label="نطاق الإرسال للتقرير"
              >
                <div className="ayah-quick-menu-list">
                  {REPORT_AYAH_CONTEXT_ORDER.map((modeKey) => {
                    const isUnavailable =
                      (modeKey === 'before_only' && !hasPrevAyah) ||
                      (modeKey === 'after_only' && !hasNextAyah) ||
                      (modeKey === 'before_and_after' && (!hasPrevAyah || !hasNextAyah));
                    const isPreferred = !isUnavailable && reportContextMode === modeKey;
                    const isBusyThis = isSendingToReport && pendingScopeMode === modeKey;

                    const tooltip = isUnavailable
                      ? modeKey === 'before_only'
                        ? 'لا توجد آية قبلها (أول السورة)'
                        : modeKey === 'after_only'
                        ? 'لا توجد آية بعدها (آخر السورة)'
                        : 'يتطلب وجود آية قبلها وآية بعدها'
                      : undefined;

                    return (
                      <button
                        key={modeKey}
                        type="button"
                        role="menuitem"
                        className={`ayah-quick-menu-item ${
                          isPreferred ? 'is-preferred' : ''
                        }`}
                        disabled={isSendingToReport || isUnavailable}
                        onClick={() => void handleSendWithScope(modeKey)}
                        title={tooltip}
                      >
                        <span className="ayah-quick-menu-item-main">
                          {isBusyThis ? (
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin shrink-0"
                              aria-hidden="true"
                            />
                          ) : isPreferred ? (
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <span className="ayah-quick-menu-item-spacer" aria-hidden="true" />
                          )}
                          <span>{REPORT_AYAH_CONTEXT_LABELS[modeKey]}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <span className="ayah-quick-divider" aria-hidden="true" />

      <button
        type="button"
        className="ayah-quick-close-btn"
        onClick={onClose}
        aria-label="إغلاق خيارات الآية"
        title="إغلاق"
      >
        <X className="w-3.5 h-3.5" strokeWidth={2.2} />
      </button>
    </div>,
    document.body
  );
};
