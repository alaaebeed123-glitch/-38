import { useEffect, useRef, type RefObject } from 'react';

interface UseDropdownViewportBoundsOptions {
  open: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  panelRef: RefObject<HTMLElement | null>;
  defaultMaxGroupsHeight?: number;
}

/**
 * Keeps header dropdown menus aligned within the visible viewport (layout & pinch-zoom visualViewport),
 * locks the caret arrow to the trigger button center, and sizes the scrollable groups container cleanly.
 */
export function useDropdownViewportBounds({
  open,
  triggerRef,
  panelRef,
  defaultMaxGroupsHeight = 520,
}: UseDropdownViewportBoundsOptions) {
  const appliedShiftRef = useRef(0);

  useEffect(() => {
    if (!open) {
      appliedShiftRef.current = 0;
      const panelEl = panelRef.current;
      if (panelEl) {
        panelEl.style.removeProperty('--dropdown-shift-x');
        panelEl.style.removeProperty('--dropdown-max-w');
        panelEl.style.removeProperty('--dropdown-groups-max-h');
      }
      return;
    }

    let rafId = 0;
    let lastShiftX: number | null = null;
    let lastMaxW: number | null = null;
    let lastMaxH: number | null = null;
    let lastCaretLeft: number | null = null;

    const measureAndClamp = () => {
      rafId = 0;
      const triggerEl = triggerRef.current;
      const panelEl = panelRef.current;
      if (!triggerEl || !panelEl) return;

      const docEl = document.documentElement;
      const docW = docEl.clientWidth || window.innerWidth;
      const docH = docEl.clientHeight || window.innerHeight;
      const vv = window.visualViewport;
      const vvScale = vv?.scale ?? 1;
      const isPinchZoomed = vv !== null && vv !== undefined && vvScale > 1.02;

      const safeLeft = isPinchZoomed
        ? Math.max(10, Math.round(vv.offsetLeft + 10))
        : 12;
      const safeRight = isPinchZoomed
        ? Math.min(docW - 10, Math.round(vv.offsetLeft + vv.width - 10))
        : docW - 12;
      const safeBottom = isPinchZoomed
        ? Math.min(docH - 10, Math.round(vv.offsetTop + vv.height - 10))
        : docH - 12;

      const maxW = Math.max(260, Math.floor(safeRight - safeLeft));
      if (lastMaxW !== maxW) {
        lastMaxW = maxW;
        panelEl.style.setProperty('--dropdown-max-w', `${maxW}px`);
      }

      const panelRect = panelEl.getBoundingClientRect();
      const triggerRect = triggerEl.getBoundingClientRect();
      if (panelRect.width <= 0) return;

      const prevShift = appliedShiftRef.current;
      const baseLeft = panelRect.left - prevShift;
      const baseRight = panelRect.right - prevShift;

      let nextShiftX = 0;
      if (baseRight > safeRight) {
        nextShiftX = safeRight - baseRight;
      }
      if (baseLeft + nextShiftX < safeLeft) {
        nextShiftX = safeLeft - baseLeft;
      }
      nextShiftX = Math.round(nextShiftX);

      if (lastShiftX !== nextShiftX) {
        lastShiftX = nextShiftX;
        appliedShiftRef.current = nextShiftX;
        panelEl.style.setProperty('--dropdown-shift-x', `${nextShiftX}px`);
      }

      const caretEl = panelEl.querySelector('.topic-dropdown-caret');
      if (caretEl instanceof HTMLElement) {
        const finalPanelLeft = baseLeft + nextShiftX;
        const triggerCenter = (triggerRect.left + triggerRect.right) * 0.5;
        const minCaret = 18;
        const maxCaret = Math.max(minCaret, Math.floor(panelRect.width - 30));
        const targetCaretLeft = Math.round(
          Math.max(minCaret, Math.min(maxCaret, triggerCenter - finalPanelLeft - 6))
        );
        if (lastCaretLeft !== targetCaretLeft) {
          lastCaretLeft = targetCaretLeft;
          caretEl.style.left = `${targetCaretLeft}px`;
          caretEl.style.right = 'auto';
          caretEl.style.borderLeft = '1px solid rgba(15, 23, 42, 0.08)';
          caretEl.style.borderRight = 'none';
          caretEl.style.borderTopLeftRadius = '3px';
          caretEl.style.borderTopRightRadius = '0';
        }
      }

      const groupsEl = panelEl.querySelector('.header-sections-groups');
      if (groupsEl instanceof HTMLElement) {
        const groupsTop = groupsEl.getBoundingClientRect().top;
        const availableForGroups = Math.max(150, Math.floor(safeBottom - groupsTop - 16));
        const nextMaxH = Math.min(defaultMaxGroupsHeight, availableForGroups);
        if (lastMaxH !== nextMaxH) {
          lastMaxH = nextMaxH;
          panelEl.style.setProperty('--dropdown-groups-max-h', `${nextMaxH}px`);
        }
      }
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(measureAndClamp);
    };

    scheduleMeasure();
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleMeasure, { passive: true });
    window.visualViewport?.addEventListener('scroll', scheduleMeasure, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure);
      window.visualViewport?.removeEventListener('resize', scheduleMeasure);
      window.visualViewport?.removeEventListener('scroll', scheduleMeasure);
    };
  }, [open, triggerRef, panelRef, defaultMaxGroupsHeight]);
}
