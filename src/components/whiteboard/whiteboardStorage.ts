import { toArabicDigits } from '../../utils/mushafData';
import { idbGet, idbSet } from '../../utils/safaraKvStore';
import type { WhiteboardBackground, WhiteboardCard, WhiteboardPage, WhiteboardPersistedState } from './whiteboardTypes';

const WHITEBOARD_STORAGE_KEY = 'safara_whiteboard_pages_v1';

export function createWhiteboardId(prefix = 'wb'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createBlankWhiteboardPage(
  indexNumber: number,
  background: WhiteboardBackground = 'plain'
): WhiteboardPage {
  return {
    id: createWhiteboardId('page'),
    title: `لوحة ${toArabicDigits(indexNumber)}`,
    background,
    cards: [],
    createdAt: Date.now(),
  };
}

function normalizeWhiteboardState(
  parsed: Partial<WhiteboardPersistedState> | null | undefined,
  fallbackPage: WhiteboardPage
): WhiteboardPersistedState {
  if (!parsed || !Array.isArray(parsed.pages) || parsed.pages.length === 0) {
    return { activePageId: fallbackPage.id, pages: [fallbackPage] };
  }

  const pages = parsed.pages.map((page, idx) => ({
    id: page.id || createWhiteboardId('page'),
    title: page.title || `لوحة ${toArabicDigits(idx + 1)}`,
    background: page.background || 'plain',
    cards: Array.isArray(page.cards) ? page.cards : [],
    createdAt: typeof page.createdAt === 'number' ? page.createdAt : Date.now(),
  }));

  const activeExists = pages.some((p) => p.id === parsed.activePageId);
  return {
    activePageId: activeExists && parsed.activePageId ? parsed.activePageId : pages[0].id,
    pages,
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : undefined,
  };
}

function countTotalCards(state: WhiteboardPersistedState): number {
  return state.pages.reduce((sum, p) => sum + p.cards.length, 0);
}

export function loadWhiteboardState(): WhiteboardPersistedState {
  const fallbackPage = createBlankWhiteboardPage(1, 'plain');
  if (typeof window === 'undefined') {
    return { activePageId: fallbackPage.id, pages: [fallbackPage] };
  }

  try {
    const raw = window.localStorage.getItem(WHITEBOARD_STORAGE_KEY);
    if (!raw) {
      return { activePageId: fallbackPage.id, pages: [fallbackPage] };
    }
    const parsed = JSON.parse(raw) as Partial<WhiteboardPersistedState>;
    return normalizeWhiteboardState(parsed, fallbackPage);
  } catch {
    return { activePageId: fallbackPage.id, pages: [fallbackPage] };
  }
}

export function saveWhiteboardState(state: WhiteboardPersistedState): void {
  if (typeof window === 'undefined') return;
  const payload: WhiteboardPersistedState = {
    ...state,
    updatedAt: state.updatedAt ?? Date.now(),
  };
  try {
    window.localStorage.setItem(WHITEBOARD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota/privacy errors gracefully; IndexedDB mirror below persists heavy boards
  }
  void idbSet(WHITEBOARD_STORAGE_KEY, payload);
}

export async function hydrateWhiteboardStateFromIndexedDb(
  currentState: WhiteboardPersistedState
): Promise<WhiteboardPersistedState | null> {
  if (typeof window === 'undefined') return null;

  const stored = await idbGet<Partial<WhiteboardPersistedState>>(WHITEBOARD_STORAGE_KEY);
  if (!stored || !Array.isArray(stored.pages) || stored.pages.length === 0) {
    // Backfill IndexedDB if localStorage already holds non-empty data
    if (currentState.pages.length > 1 || countTotalCards(currentState) > 0) {
      void idbSet(WHITEBOARD_STORAGE_KEY, currentState);
    }
    return null;
  }

  const fallbackPage = currentState.pages[0] ?? createBlankWhiteboardPage(1, 'plain');
  const hydrated = normalizeWhiteboardState(stored, fallbackPage);

  const idbUpdatedAt = hydrated.updatedAt ?? 0;
  const curUpdatedAt = currentState.updatedAt ?? 0;
  if (idbUpdatedAt > curUpdatedAt) {
    return hydrated;
  }

  const idbRichness = countTotalCards(hydrated) + hydrated.pages.length;
  const curRichness = countTotalCards(currentState) + currentState.pages.length;
  if (idbRichness > curRichness && idbUpdatedAt >= curUpdatedAt) {
    return hydrated;
  }

  return null;
}

export function cloneCardWithOffset(card: WhiteboardCard): WhiteboardCard {
  return {
    ...card,
    id: createWhiteboardId('card'),
    xPct: Math.max(4, Math.min(80, card.xPct - 3)),
    yPct: Math.max(4, Math.min(78, card.yPct + 4)),
  };
}
