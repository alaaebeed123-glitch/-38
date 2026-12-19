import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Eraser,
  RotateCcw,
  Trophy,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { toArabicDigits } from '../../utils/mushafData';
import {
  CONNECT4_COLS,
  CONNECT4_ROWS,
  checkConnect4Win,
  cloneBoard,
  createEmptyBoard,
  getAvailableRow,
  isBoardFull,
  pickConnect4AIMove,
  type AIDifficulty,
  type Connect4Board,
  type Connect4Coord,
  type Connect4Player,
} from './connectFourAI';
import {
  playDiscDropSound,
  playGameDrawTone,
  playGameUiTick,
  playGameWinFanfare,
} from './connectFourAudio';

export type Connect4Mode = 'ai' | 'pvp';

interface MoveRecord {
  row: number;
  col: number;
  player: Connect4Player;
}

interface StoredConnect4Stats {
  p1Wins: number;
  p2Wins: number;
  aiWins: number;
  draws: number;
  mode: Connect4Mode;
  difficulty: AIDifficulty;
  muted: boolean;
}

const CONNECT4_STORAGE_KEY = 'safara_connect4_stats_v1';

const DEFAULT_STATS: StoredConnect4Stats = {
  p1Wins: 0,
  p2Wins: 0,
  aiWins: 0,
  draws: 0,
  mode: 'ai',
  difficulty: 'medium',
  muted: false,
};

function loadConnect4Stats(): StoredConnect4Stats {
  if (typeof window === 'undefined') return DEFAULT_STATS;
  try {
    const raw = window.localStorage.getItem(CONNECT4_STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<StoredConnect4Stats>;
    return {
      p1Wins: Number.isFinite(parsed.p1Wins) ? Math.max(0, Number(parsed.p1Wins)) : 0,
      p2Wins: Number.isFinite(parsed.p2Wins) ? Math.max(0, Number(parsed.p2Wins)) : 0,
      aiWins: Number.isFinite(parsed.aiWins) ? Math.max(0, Number(parsed.aiWins)) : 0,
      draws: Number.isFinite(parsed.draws) ? Math.max(0, Number(parsed.draws)) : 0,
      mode: parsed.mode === 'pvp' ? 'pvp' : 'ai',
      difficulty:
        parsed.difficulty === 'easy' || parsed.difficulty === 'hard' ? parsed.difficulty : 'medium',
      muted: Boolean(parsed.muted),
    };
  } catch {
    return DEFAULT_STATS;
  }
}

export function getConnect4GamesSummary(): { totalGames: number; p1Wins: number } {
  const s = loadConnect4Stats();
  return {
    totalGames: s.p1Wins + s.p2Wins + s.aiWins + s.draws,
    p1Wins: s.p1Wins,
  };
}

interface TokenVisualProps {
  player: Connect4Player;
  variant?: 'placed' | 'hover' | 'ghost';
  isLastMove?: boolean;
  isWinning?: boolean;
  isDimmed?: boolean;
}

const TournamentToken: React.FC<TokenVisualProps> = ({
  player,
  variant = 'placed',
  isLastMove = false,
  isWinning = false,
  isDimmed = false,
}) => {
  const isGold = player === 1;
  const uid = useId();
  const outerGradId = `c4-tok-outer-${player}-${uid}`;
  const innerGradId = `c4-tok-inner-${player}-${uid}`;
  const rimGradId = `c4-tok-rim-${player}-${uid}`;

  if (variant === 'ghost') {
    return (
      <svg viewBox="0 0 100 100" className="c4-disc-svg is-ghost" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke={isGold ? '#FBBF24' : '#FB7185'}
          strokeWidth="2.8"
          strokeDasharray="8 6"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={`c4-disc-svg ${variant === 'hover' ? 'is-hover-preview' : ''} ${
        isLastMove ? 'is-last-move' : ''
      } ${isWinning ? 'is-winning' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={outerGradId} x1="18%" y1="12%" x2="82%" y2="88%">
          {isGold ? (
            <>
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="48%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="48%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#BE123C" />
            </>
          )}
        </linearGradient>

        <linearGradient id={innerGradId} x1="82%" y1="88%" x2="18%" y2="12%">
          {isGold ? (
            <>
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#92400E" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#9F1239" />
            </>
          )}
        </linearGradient>

        <linearGradient id={rimGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgba(255, 255, 255, 0.55)" />
          <stop offset="100%" stopColor="rgba(255, 255, 255, 0.08)" />
        </linearGradient>
      </defs>

      {isWinning && (
        <circle
          cx="50"
          cy="50"
          r="46.5"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.5"
          className="c4-win-ring"
        />
      )}

      {/* Sleek satin metallic outer body */}
      <circle cx="50" cy="50" r="43" fill={`url(#${outerGradId})`} />

      {/* Precision outer machined rim */}
      <circle
        cx="50"
        cy="50"
        r="41"
        fill="none"
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.6"
      />

      {/* Recessed precision groove */}
      <circle
        cx="50"
        cy="50"
        r="31"
        fill="none"
        stroke={isGold ? 'rgba(120, 53, 15, 0.36)' : 'rgba(136, 19, 55, 0.42)'}
        strokeWidth="1.8"
      />

      {/* Satin center disc */}
      <circle
        cx="50"
        cy="50"
        r="29"
        fill={`url(#${innerGradId})`}
        stroke="rgba(255, 255, 255, 0.22)"
        strokeWidth="1"
      />

      {/* Clean minimal last-move center indicator */}
      {isLastMove && <circle cx="50" cy="50" r="4.5" fill="#FFFFFF" />}
    </svg>
  );
};

interface ConnectFourGameProps {
  isActive: boolean;
}

const PAD_X = 24;
const TOP_BAR = 44;
const PAD_BOTTOM = 24;
const CELL_SIZE = 100;
const BOARD_W = CONNECT4_COLS * CELL_SIZE + PAD_X * 2;
const BOARD_H = TOP_BAR + CONNECT4_ROWS * CELL_SIZE + PAD_BOTTOM;

export const ConnectFourGame: React.FC<ConnectFourGameProps> = ({ isActive }) => {
  const initialStats = useMemo(() => loadConnect4Stats(), []);

  const [board, setBoard] = useState<Connect4Board>(() => createEmptyBoard());
  const [currentPlayer, setCurrentPlayer] = useState<Connect4Player>(1);
  const [mode, setMode] = useState<Connect4Mode>(initialStats.mode);
  const [difficulty, setDifficulty] = useState<AIDifficulty>(initialStats.difficulty);
  const [muted, setMuted] = useState<boolean>(initialStats.muted);
  const [scores, setScores] = useState({
    p1Wins: initialStats.p1Wins,
    p2Wins: initialStats.p2Wins,
    aiWins: initialStats.aiWins,
    draws: initialStats.draws,
  });

  const [history, setHistory] = useState<MoveRecord[]>([]);
  const [winningLine, setWinningLine] = useState<Connect4Coord[]>([]);
  const [winner, setWinner] = useState<Connect4Player | 'draw' | null>(null);
  const [hoveredCol, setHoveredCol] = useState<number>(3);
  const [isAiThinking, setIsAiThinking] = useState<boolean>(false);
  const [animatingMoveKey, setAnimatingMoveKey] = useState<string | null>(null);
  const [startingPlayer, setStartingPlayer] = useState<Connect4Player>(1);

  const aiTimerRef = useRef<number | null>(null);
  const dropResetTimerRef = useRef<number | null>(null);
  const maskId = useId();
  const chassisGradId = useId();
  const outerEdgeGradId = useId();

  const clearTimers = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (dropResetTimerRef.current !== null) {
      window.clearTimeout(dropResetTimerRef.current);
      dropResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    try {
      const payload: StoredConnect4Stats = {
        ...scores,
        mode,
        difficulty,
        muted,
      };
      window.localStorage.setItem(CONNECT4_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [scores, mode, difficulty, muted]);

  useEffect(() => {
    if (!isActive) {
      clearTimers();
      setIsAiThinking(false);
    }
  }, [isActive, clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const applyMove = useCallback(
    (col: number, player: Connect4Player) => {
      const row = getAvailableRow(board, col);
      if (row === -1) return false;

      const nextBoard = cloneBoard(board);
      nextBoard[row][col] = player;

      const moveKey = `${history.length + 1}-${row}-${col}`;
      setBoard(nextBoard);
      setHistory((prev) => [...prev, { row, col, player }]);
      setAnimatingMoveKey(moveKey);
      playDiscDropSound(row, muted);

      if (dropResetTimerRef.current !== null) {
        window.clearTimeout(dropResetTimerRef.current);
      }
      dropResetTimerRef.current = window.setTimeout(() => {
        setAnimatingMoveKey(null);
      }, 420);

      const winRes = checkConnect4Win(nextBoard);
      if (winRes) {
        setWinner(winRes.winner);
        setWinningLine(winRes.line);
        setIsAiThinking(false);
        playGameWinFanfare(muted);
        setScores((prev) => ({
          ...prev,
          p1Wins: winRes.winner === 1 ? prev.p1Wins + 1 : prev.p1Wins,
          p2Wins: winRes.winner === 2 && mode === 'pvp' ? prev.p2Wins + 1 : prev.p2Wins,
          aiWins: winRes.winner === 2 && mode === 'ai' ? prev.aiWins + 1 : prev.aiWins,
        }));
        return true;
      }

      if (isBoardFull(nextBoard)) {
        setWinner('draw');
        setWinningLine([]);
        setIsAiThinking(false);
        playGameDrawTone(muted);
        setScores((prev) => ({ ...prev, draws: prev.draws + 1 }));
        return true;
      }

      setCurrentPlayer(player === 1 ? 2 : 1);
      return true;
    },
    [board, history.length, mode, muted]
  );

  useEffect(() => {
    if (!isActive || mode !== 'ai' || winner !== null || currentPlayer !== 2) {
      return;
    }

    setIsAiThinking(true);
    const delayMs = difficulty === 'easy' ? 320 : difficulty === 'medium' ? 400 : 460;
    aiTimerRef.current = window.setTimeout(() => {
      aiTimerRef.current = null;
      const aiCol = pickConnect4AIMove(board, 2, difficulty);
      setIsAiThinking(false);
      if (aiCol !== -1) {
        setHoveredCol(aiCol);
        applyMove(aiCol, 2);
      }
    }, delayMs);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [isActive, mode, winner, currentPlayer, difficulty, board, applyMove]);

  const canHumanPlay =
    isActive && winner === null && !isAiThinking && !(mode === 'ai' && currentPlayer === 2);

  const handleColumnClick = useCallback(
    (col: number) => {
      if (!canHumanPlay) return;
      applyMove(col, currentPlayer);
    },
    [canHumanPlay, applyMove, currentPlayer]
  );

  const startNewRound = useCallback(
    (overrideStarter?: Connect4Player) => {
      clearTimers();
      playGameUiTick(muted);
      const nextStarter = overrideStarter ?? (startingPlayer === 1 ? 2 : 1);
      setStartingPlayer(nextStarter);
      setBoard(createEmptyBoard());
      setHistory([]);
      setWinner(null);
      setWinningLine([]);
      setIsAiThinking(false);
      setAnimatingMoveKey(null);
      setCurrentPlayer(nextStarter);
      setHoveredCol(3);
    },
    [clearTimers, muted, startingPlayer]
  );

  const handleModeSwitch = useCallback(
    (nextMode: Connect4Mode) => {
      if (nextMode === mode) return;
      clearTimers();
      playGameUiTick(muted);
      setMode(nextMode);
      setStartingPlayer(1);
      setBoard(createEmptyBoard());
      setHistory([]);
      setWinner(null);
      setWinningLine([]);
      setIsAiThinking(false);
      setAnimatingMoveKey(null);
      setCurrentPlayer(1);
    },
    [clearTimers, mode, muted]
  );

  const handleDifficultyChange = useCallback(
    (nextDiff: AIDifficulty) => {
      if (nextDiff === difficulty) return;
      playGameUiTick(muted);
      setDifficulty(nextDiff);
    },
    [difficulty, muted]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || isAiThinking) return;
    clearTimers();
    playGameUiTick(muted);

    let stepsBack = 1;
    if (mode === 'ai') {
      const last = history[history.length - 1];
      if (last.player === 2 && history.length >= 2) {
        stepsBack = 2;
      }
    }

    const nextHistory = history.slice(0, history.length - stepsBack);
    const rebuilt = createEmptyBoard();
    for (const mv of nextHistory) {
      rebuilt[mv.row][mv.col] = mv.player;
    }

    if (winner === 1) {
      setScores((prev) => ({ ...prev, p1Wins: Math.max(0, prev.p1Wins - 1) }));
    } else if (winner === 2) {
      setScores((prev) => ({
        ...prev,
        p2Wins: mode === 'pvp' ? Math.max(0, prev.p2Wins - 1) : prev.p2Wins,
        aiWins: mode === 'ai' ? Math.max(0, prev.aiWins - 1) : prev.aiWins,
      }));
    } else if (winner === 'draw') {
      setScores((prev) => ({ ...prev, draws: Math.max(0, prev.draws - 1) }));
    }

    const lastRemoved = history[history.length - stepsBack];
    const nextTurn: Connect4Player = lastRemoved ? lastRemoved.player : 1;

    setBoard(rebuilt);
    setHistory(nextHistory);
    setWinner(null);
    setWinningLine([]);
    setAnimatingMoveKey(null);
    setIsAiThinking(false);
    setCurrentPlayer(nextTurn);
  }, [clearTimers, history, isAiThinking, mode, muted, winner]);

  const handleResetScores = useCallback(() => {
    playGameUiTick(muted);
    setScores({ p1Wins: 0, p2Wins: 0, aiWins: 0, draws: 0 });
  }, [muted]);

  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (!canHumanPlay) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setHoveredCol((c) => Math.max(0, c - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setHoveredCol((c) => Math.min(CONNECT4_COLS - 1, c + 1));
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (!(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          handleColumnClick(hoveredCol);
        }
      } else if (e.key >= '1' && e.key <= '7') {
        e.preventDefault();
        const colIdx = Number(e.key) - 1;
        setHoveredCol(colIdx);
        handleColumnClick(colIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, canHumanPlay, handleColumnClick, hoveredCol]);

  const lastMove = history.length > 0 ? history[history.length - 1] : null;
  const winningSet = useMemo(() => {
    const set = new Set<string>();
    for (const coord of winningLine) {
      set.add(`${coord.row},${coord.col}`);
    }
    return set;
  }, [winningLine]);

  const hoverTargetRow = canHumanPlay ? getAvailableRow(board, hoveredCol) : -1;
  const player1Label = mode === 'ai' ? 'أنت' : 'اللاعب ١';
  const player2Label = mode === 'ai' ? 'الكمبيوتر' : 'اللاعب ٢';
  const player2Score = mode === 'ai' ? scores.aiWins : scores.p2Wins;
  const roundNumber = scores.p1Wins + player2Score + scores.draws + 1;

  const p1Status =
    winner === 1
      ? 'فاز بالجولة'
      : winner === null && currentPlayer === 1
      ? mode === 'ai'
        ? 'دورك الآن'
        : 'دوره الآن'
      : 'في الانتظار';

  const p2Status =
    winner === 2
      ? 'فاز بالجولة'
      : winner === null && currentPlayer === 2
      ? isAiThinking
        ? 'يفكّر الآن...'
        : 'دوره الآن'
      : 'في الانتظار';

  const endSummaryText = useMemo(() => {
    if (winner === 1) return mode === 'ai' ? 'انتصار رائع! فزت بالجولة' : 'فاز اللاعب الأول!';
    if (winner === 2) return mode === 'ai' ? 'فاز الكمبيوتر بهذه الجولة' : 'فاز اللاعب الثاني!';
    if (winner === 'draw') return 'تعادل متكافئ بين الطرفين!';
    return '';
  }, [mode, winner]);

  const holeCenters = useMemo(() => {
    const pts: Array<{ row: number; col: number; cx: number; cy: number }> = [];
    for (let r = 0; r < CONNECT4_ROWS; r++) {
      for (let c = 0; c < CONNECT4_COLS; c++) {
        pts.push({
          row: r,
          col: c,
          cx: PAD_X + c * CELL_SIZE + CELL_SIZE / 2,
          cy: TOP_BAR + r * CELL_SIZE + CELL_SIZE / 2,
        });
      }
    }
    return pts;
  }, []);

  const winLineCoords = useMemo(() => {
    if (winningLine.length < 4) return null;
    const first = winningLine[0];
    const last = winningLine[winningLine.length - 1];
    return {
      x1: PAD_X + first.col * CELL_SIZE + CELL_SIZE / 2,
      y1: TOP_BAR + first.row * CELL_SIZE + CELL_SIZE / 2,
      x2: PAD_X + last.col * CELL_SIZE + CELL_SIZE / 2,
      y2: TOP_BAR + last.row * CELL_SIZE + CELL_SIZE / 2,
    };
  }, [winningLine]);

  const hasAnyScore =
    scores.p1Wins > 0 || scores.p2Wins > 0 || scores.aiWins > 0 || scores.draws > 0;

  return (
    <section className="c4-studio-shell" aria-label="لعبة أربعة في صف">
      <div className="c4-tournament-stage" dir="rtl">
        {/* Right-Side Match Command Deck (Desktop) / Compact Top Deck (Mobile) */}
        <aside className="c4-command-deck" aria-label="لوحة التحكم والمباراة">
          <div className="c4-deck-header">
            <h2 className="c4-deck-title">أربعة في صف</h2>
            <span className="c4-deck-meta tabular-nums">
              الجولة {toArabicDigits(roundNumber)}
              {history.length > 0 ? ` · ${toArabicDigits(history.length)} نقلة` : ''}
            </span>
          </div>

          {/* Symmetrical Player Versus Cards */}
          <div className="c4-versus-stack" aria-live="polite">
            <div
              className={`c4-fighter-card is-p1 ${
                winner === 1 || (winner === null && currentPlayer === 1) ? 'is-active' : ''
              }`}
            >
              <div className="c4-fighter-badge" aria-hidden="true">
                <TournamentToken player={1} />
              </div>
              <div className="c4-fighter-info">
                <span className="c4-fighter-name">{player1Label}</span>
                <span className="c4-fighter-status">{p1Status}</span>
              </div>
              <span className="c4-fighter-score tabular-nums">
                {toArabicDigits(scores.p1Wins)}
              </span>
            </div>

            <div
              className={`c4-fighter-card is-p2 ${
                winner === 2 || (winner === null && currentPlayer === 2) ? 'is-active' : ''
              }`}
            >
              <div className="c4-fighter-badge" aria-hidden="true">
                <TournamentToken player={2} />
              </div>
              <div className="c4-fighter-info">
                <span className="c4-fighter-name">{player2Label}</span>
                <span className="c4-fighter-status">{p2Status}</span>
              </div>
              <span className="c4-fighter-score tabular-nums">
                {toArabicDigits(player2Score)}
              </span>
            </div>
          </div>

          {scores.draws > 0 && (
            <div className="c4-draws-note tabular-nums">
              تعادلات: {toArabicDigits(scores.draws)}
            </div>
          )}

          {/* Mode & Difficulty Controls */}
          <div className="c4-deck-controls">
            <div className="c4-seg-track" role="group" aria-label="نمط اللعب">
              <button
                type="button"
                className={`c4-seg-item ${mode === 'ai' ? 'is-active' : ''}`}
                onClick={() => handleModeSwitch('ai')}
              >
                <Bot className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ضد الكمبيوتر</span>
              </button>
              <button
                type="button"
                className={`c4-seg-item ${mode === 'pvp' ? 'is-active' : ''}`}
                onClick={() => handleModeSwitch('pvp')}
              >
                <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>لاعبان</span>
              </button>
            </div>

            {mode === 'ai' && (
              <div className="c4-seg-track" role="group" aria-label="مستوى الصعوبة">
                {(
                  [
                    { id: 'easy', label: 'سهل' },
                    { id: 'medium', label: 'متوسط' },
                    { id: 'hard', label: 'صعب' },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    className={`c4-seg-item is-compact ${difficulty === lvl.id ? 'is-active' : ''}`}
                    onClick={() => handleDifficultyChange(lvl.id)}
                  >
                    <span>{lvl.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Action Deck */}
          <div className="c4-deck-actions">
            <button
              type="button"
              className={`c4-deck-btn ${winner === null ? 'is-primary' : ''}`}
              onClick={() => startNewRound(1)}
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>جولة جديدة</span>
            </button>

            <div className="c4-deck-sub-actions">
              <button
                type="button"
                className="c4-deck-btn"
                onClick={handleUndo}
                disabled={history.length === 0 || isAiThinking}
                aria-label="تراجع عن آخر نقلة"
              >
                <Undo2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>تراجع</span>
              </button>

              <button
                type="button"
                className="c4-deck-icon-btn"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'تشغيل صوت اللعبة' : 'كتم صوت اللعبة'}
                title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              >
                {muted ? (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {hasAnyScore && (
                <button
                  type="button"
                  className="c4-deck-icon-btn"
                  onClick={handleResetScores}
                  aria-label="تصفير النقاط"
                  title="تصفير النقاط"
                >
                  <Eraser className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Expansive Center-Stage Tournament Board Arena */}
        <div className="c4-arena-hero">
          <div className="c4-board-assembly" dir="ltr">
            {/* Hover Drop Track OR End-of-Round Result Strip */}
            <div className="c4-hover-track">
              {winner !== null ? (
                <div className="c4-result-strip" dir="rtl">
                  <div className="c4-result-info">
                    <Trophy
                      className={`w-4 h-4 shrink-0 ${
                        winner === 1
                          ? 'text-amber-400'
                          : winner === 2
                          ? 'text-rose-400'
                          : 'text-slate-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{endSummaryText}</span>
                  </div>
                  <button
                    type="button"
                    className="c4-result-cta"
                    onClick={() => startNewRound()}
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>العب مرة أخرى</span>
                  </button>
                </div>
              ) : (
                Array.from({ length: CONNECT4_COLS }, (_, c) => {
                  const isOpen = getAvailableRow(board, c) !== -1;
                  const showDisc = canHumanPlay && isOpen && hoveredCol === c;
                  return (
                    <div
                      key={c}
                      className={`c4-hover-slot ${showDisc ? 'is-targeted' : ''}`}
                      aria-hidden="true"
                    >
                      {showDisc && (
                        <TournamentToken player={currentPlayer} variant="hover" />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Clean Satin-Cobalt Tournament Board Chassis (Zero Heavy Shadows) */}
            <div className="c4-chassis-wrap">
              <div className="c4-board-chassis">
                {/* Layer 1: Clean Deep Board Cavity */}
                <div className="c4-board-cavity" aria-hidden="true" />

                {/* Layer 2: Tokens & Clean Landing Target Ring */}
                <div className="c4-discs-grid" aria-hidden="true">
                  {board.map((rowArr, r) =>
                    rowArr.map((cell, c) => {
                      const key = `${r}-${c}`;
                      const isGhostLanding =
                        cell === 0 && canHumanPlay && hoveredCol === c && hoverTargetRow === r;
                      const isLast = lastMove !== null && lastMove.row === r && lastMove.col === c;
                      const isWinCell = winningSet.has(key);
                      const isDimmed = (winner === 1 || winner === 2) && !isWinCell;
                      const shouldAnimateDrop =
                        cell !== 0 && isLast && animatingMoveKey !== null;

                      return (
                        <div key={key} className="c4-disc-cell">
                          {cell !== 0 ? (
                            <div
                              key={shouldAnimateDrop ? animatingMoveKey : 'settled'}
                              className={`c4-disc-motion ${shouldAnimateDrop ? 'is-dropping' : ''}`}
                              style={
                                shouldAnimateDrop
                                  ? ({
                                      '--drop-distance': `${(r + 1.15) * 100}%`,
                                      '--drop-duration': `${Math.round(185 + r * 30)}ms`,
                                    } as React.CSSProperties)
                                  : undefined
                              }
                            >
                              <TournamentToken
                                player={cell}
                                isLastMove={isLast && winner === null}
                                isWinning={isWinCell}
                                isDimmed={isDimmed}
                              />
                            </div>
                          ) : isGhostLanding ? (
                            <div className="c4-disc-motion">
                              <TournamentToken player={currentPlayer} variant="ghost" />
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Layer 3: Generous Framed Satin-Cobalt Faceplate + Clean Top Column Numerals */}
                <svg
                  viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
                  className="c4-board-mask-svg"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={chassisGradId} x1="0%" y1="0%" x2="12%" y2="100%">
                      <stop offset="0%" stopColor="#1E4098" />
                      <stop offset="55%" stopColor="#183482" />
                      <stop offset="100%" stopColor="#122764" />
                    </linearGradient>

                    <linearGradient id={outerEdgeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="rgba(191, 219, 254, 0.52)" />
                      <stop offset="50%" stopColor="rgba(147, 197, 253, 0.28)" />
                      <stop offset="100%" stopColor="rgba(191, 219, 254, 0.36)" />
                    </linearGradient>

                    <mask id={maskId}>
                      <rect x="0" y="0" width={BOARD_W} height={BOARD_H} rx="26" fill="#FFFFFF" />
                      {holeCenters.map((h) => (
                        <circle
                          key={`${h.row}-${h.col}`}
                          cx={h.cx}
                          cy={h.cy}
                          r="41"
                          fill="#000000"
                        />
                      ))}
                    </mask>
                  </defs>

                  <g mask={`url(#${maskId})`}>
                    <rect
                      x="0"
                      y="0"
                      width={BOARD_W}
                      height={BOARD_H}
                      rx="26"
                      fill={`url(#${chassisGradId})`}
                    />

                    {/* Dedicated darker header rail for column numbers */}
                    <rect
                      x="0"
                      y="0"
                      width={BOARD_W}
                      height={TOP_BAR}
                      fill="#0E1E4B"
                    />

                    {/* Clean rail separator between column numerals and playfield */}
                    <line
                      x1="0"
                      y1={TOP_BAR}
                      x2={BOARD_W}
                      y2={TOP_BAR}
                      stroke="rgba(191, 219, 254, 0.24)"
                      strokeWidth="1.2"
                    />

                    {/* Crisp outer perimeter edge separating board from stage */}
                    <rect
                      x="1.25"
                      y="1.25"
                      width={BOARD_W - 2.5}
                      height={BOARD_H - 2.5}
                      rx="24.75"
                      fill="none"
                      stroke={`url(#${outerEdgeGradId})`}
                      strokeWidth="2.4"
                    />
                  </g>

                  {/* Spacious Clean Typographic Column Numbers (١ – ٧) */}
                  {Array.from({ length: CONNECT4_COLS }, (_, c) => {
                    const cx = PAD_X + c * CELL_SIZE + CELL_SIZE / 2;
                    const isOpen = getAvailableRow(board, c) !== -1;
                    const isColActive = hoveredCol === c && canHumanPlay && isOpen;
                    const textColor = !isOpen
                      ? 'rgba(148, 163, 184, 0.34)'
                      : isColActive
                      ? currentPlayer === 1
                        ? '#FDE047'
                        : '#FDA4AF'
                      : 'rgba(226, 232, 240, 0.88)';

                    return (
                      <text
                        key={`col-idx-${c}`}
                        x={cx}
                        y="29"
                        textAnchor="middle"
                        fontSize="17"
                        fontWeight="800"
                        fill={textColor}
                        style={{ fontFamily: 'var(--font-body)' }}
                      >
                        {toArabicDigits(c + 1)}
                      </text>
                    );
                  })}

                  {/* Clean Minimal Socket Rims (No Dark Drop Shadows) */}
                  {holeCenters.map((h) => (
                    <circle
                      key={`well-${h.row}-${h.col}`}
                      cx={h.cx}
                      cy={h.cy}
                      r="41.4"
                      fill="none"
                      stroke="rgba(147, 197, 253, 0.24)"
                      strokeWidth="1.2"
                    />
                  ))}

                  {/* Clean Victory Line */}
                  {winLineCoords && (
                    <line
                      x1={winLineCoords.x1}
                      y1={winLineCoords.y1}
                      x2={winLineCoords.x2}
                      y2={winLineCoords.y2}
                      stroke="#FFFFFF"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeOpacity="0.95"
                      className="c4-win-beam"
                    />
                  )}
                </svg>

                {/* Layer 4: Full-Height Column Interaction Zones */}
                <div className="c4-columns-overlay">
                  {Array.from({ length: CONNECT4_COLS }, (_, c) => {
                    const isOpen = getAvailableRow(board, c) !== -1;
                    const isClickable = canHumanPlay && isOpen;
                    return (
                      <button
                        key={c}
                        type="button"
                        className={`c4-col-hit ${
                          hoveredCol === c && isClickable
                            ? currentPlayer === 1
                              ? 'is-hovered is-p1'
                              : 'is-hovered is-p2'
                            : ''
                        }`}
                        disabled={!isClickable}
                        onMouseEnter={() => setHoveredCol(c)}
                        onFocus={() => setHoveredCol(c)}
                        onClick={() => handleColumnClick(c)}
                        aria-label={`إسقاط القرص في العمود ${toArabicDigits(c + 1)}`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ConnectFourGame;
