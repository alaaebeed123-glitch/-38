export const CONNECT4_ROWS = 6;
export const CONNECT4_COLS = 7;

export type Connect4Player = 1 | 2;
export type Connect4Cell = 0 | Connect4Player;
export type Connect4Board = Connect4Cell[][];
export type AIDifficulty = 'easy' | 'medium' | 'hard';

export interface Connect4Coord {
  row: number;
  col: number;
}

export interface Connect4WinResult {
  winner: Connect4Player;
  line: Connect4Coord[];
}

export function createEmptyBoard(): Connect4Board {
  return Array.from({ length: CONNECT4_ROWS }, () =>
    Array<Connect4Cell>(CONNECT4_COLS).fill(0)
  );
}

export function cloneBoard(board: Connect4Board): Connect4Board {
  return board.map((r) => [...r]);
}

export function getAvailableRow(board: Connect4Board, col: number): number {
  if (col < 0 || col >= CONNECT4_COLS) return -1;
  for (let r = CONNECT4_ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

export function getValidColumns(board: Connect4Board): number[] {
  const cols: number[] = [];
  for (let c = 0; c < CONNECT4_COLS; c++) {
    if (board[0][c] === 0) cols.push(c);
  }
  return cols;
}

export function isBoardFull(board: Connect4Board): boolean {
  for (let c = 0; c < CONNECT4_COLS; c++) {
    if (board[0][c] === 0) return false;
  }
  return true;
}

export function checkConnect4Win(board: Connect4Board): Connect4WinResult | null {
  const dirs: ReadonlyArray<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < CONNECT4_ROWS; r++) {
    for (let c = 0; c < CONNECT4_COLS; c++) {
      const p = board[r][c];
      if (p === 0) continue;

      for (const [dr, dc] of dirs) {
        const endR = r + dr * 3;
        const endC = c + dc * 3;
        if (endR < 0 || endR >= CONNECT4_ROWS || endC < 0 || endC >= CONNECT4_COLS) {
          continue;
        }
        if (
          board[r + dr][c + dc] === p &&
          board[r + dr * 2][c + dc * 2] === p &&
          board[endR][endC] === p
        ) {
          // Extend to full contiguous line (in case 5+ connected)
          const line: Connect4Coord[] = [
            { row: r, col: c },
            { row: r + dr, col: c + dc },
            { row: r + dr * 2, col: c + dc * 2 },
            { row: endR, col: endC },
          ];
          let step = 4;
          while (true) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (
              nr >= 0 &&
              nr < CONNECT4_ROWS &&
              nc >= 0 &&
              nc < CONNECT4_COLS &&
              board[nr][nc] === p
            ) {
              line.push({ row: nr, col: nc });
              step++;
            } else {
              break;
            }
          }
          return { winner: p, line };
        }
      }
    }
  }
  return null;
}

const CENTER_ORDER = [3, 2, 4, 1, 5, 0, 6];

function evaluateWindow(window: Connect4Cell[], aiPlayer: Connect4Player): number {
  const oppPlayer: Connect4Player = aiPlayer === 1 ? 2 : 1;
  let aiCount = 0;
  let oppCount = 0;
  let emptyCount = 0;

  for (let i = 0; i < 4; i++) {
    const v = window[i];
    if (v === aiPlayer) aiCount++;
    else if (v === oppPlayer) oppCount++;
    else emptyCount++;
  }

  if (aiCount === 4) return 10000;
  if (oppCount === 4) return -10000;
  if (aiCount === 3 && emptyCount === 1) return 18;
  if (aiCount === 2 && emptyCount === 2) return 4;
  if (oppCount === 3 && emptyCount === 1) return -22;
  if (oppCount === 2 && emptyCount === 2) return -3;
  return 0;
}

function scoreBoardPosition(board: Connect4Board, aiPlayer: Connect4Player): number {
  let score = 0;

  // Center column strategic weight
  const centerCol = Math.floor(CONNECT4_COLS / 2);
  let centerCount = 0;
  for (let r = 0; r < CONNECT4_ROWS; r++) {
    if (board[r][centerCol] === aiPlayer) centerCount++;
  }
  score += centerCount * 6;

  // Horizontal windows
  for (let r = 0; r < CONNECT4_ROWS; r++) {
    for (let c = 0; c <= CONNECT4_COLS - 4; c++) {
      score += evaluateWindow(
        [board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]],
        aiPlayer
      );
    }
  }

  // Vertical windows
  for (let c = 0; c < CONNECT4_COLS; c++) {
    for (let r = 0; r <= CONNECT4_ROWS - 4; r++) {
      score += evaluateWindow(
        [board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]],
        aiPlayer
      );
    }
  }

  // Positive slope diagonal
  for (let r = 0; r <= CONNECT4_ROWS - 4; r++) {
    for (let c = 0; c <= CONNECT4_COLS - 4; c++) {
      score += evaluateWindow(
        [board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]],
        aiPlayer
      );
    }
  }

  // Negative slope diagonal
  for (let r = 0; r <= CONNECT4_ROWS - 4; r++) {
    for (let c = 3; c < CONNECT4_COLS; c++) {
      score += evaluateWindow(
        [board[r][c], board[r + 1][c - 1], board[r + 2][c - 2], board[r + 3][c - 3]],
        aiPlayer
      );
    }
  }

  return score;
}

function minimax(
  board: Connect4Board,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiPlayer: Connect4Player
): { col: number; score: number } {
  const oppPlayer: Connect4Player = aiPlayer === 1 ? 2 : 1;
  const win = checkConnect4Win(board);
  if (win) {
    if (win.winner === aiPlayer) return { col: -1, score: 1000000 + depth * 100 };
    return { col: -1, score: -1000000 - depth * 100 };
  }
  const validCols = CENTER_ORDER.filter((c) => board[0][c] === 0);
  if (validCols.length === 0) {
    return { col: -1, score: 0 };
  }
  if (depth === 0) {
    return { col: validCols[0], score: scoreBoardPosition(board, aiPlayer) };
  }

  if (maximizing) {
    let bestScore = -Infinity;
    let bestCol = validCols[0];
    for (const col of validCols) {
      const row = getAvailableRow(board, col);
      board[row][col] = aiPlayer;
      const res = minimax(board, depth - 1, alpha, beta, false, aiPlayer);
      board[row][col] = 0;
      if (res.score > bestScore) {
        bestScore = res.score;
        bestCol = col;
      }
      if (bestScore > alpha) alpha = bestScore;
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  }

  let bestScore = Infinity;
  let bestCol = validCols[0];
  for (const col of validCols) {
    const row = getAvailableRow(board, col);
    board[row][col] = oppPlayer;
    const res = minimax(board, depth - 1, alpha, beta, true, aiPlayer);
    board[row][col] = 0;
    if (res.score < bestScore) {
      bestScore = res.score;
      bestCol = col;
    }
    if (bestScore < beta) beta = bestScore;
    if (alpha >= beta) break;
  }
  return { col: bestCol, score: bestScore };
}

function findImmediateWinningCol(
  board: Connect4Board,
  player: Connect4Player
): number {
  for (const col of CENTER_ORDER) {
    const row = getAvailableRow(board, col);
    if (row === -1) continue;
    board[row][col] = player;
    const win = checkConnect4Win(board);
    board[row][col] = 0;
    if (win && win.winner === player) return col;
  }
  return -1;
}

export function pickConnect4AIMove(
  board: Connect4Board,
  aiPlayer: Connect4Player,
  difficulty: AIDifficulty
): number {
  const validCols = getValidColumns(board);
  if (validCols.length === 0) return -1;

  const oppPlayer: Connect4Player = aiPlayer === 1 ? 2 : 1;

  // Always take an immediate winning move if spotted (even on easy if >40%, always on medium/hard)
  const immediateWin = findImmediateWinningCol(board, aiPlayer);
  if (immediateWin !== -1 && (difficulty !== 'easy' || Math.random() < 0.7)) {
    return immediateWin;
  }

  if (difficulty === 'easy') {
    const immediateBlock = findImmediateWinningCol(board, oppPlayer);
    if (immediateBlock !== -1 && Math.random() < 0.48) {
      return immediateBlock;
    }
    // Prefer middle slightly over edges so it plays naturally
    const weighted = validCols.filter((c) => c >= 1 && c <= 5);
    const pool = weighted.length > 0 && Math.random() < 0.7 ? weighted : validCols;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  if (difficulty === 'medium') {
    const immediateBlock = findImmediateWinningCol(board, oppPlayer);
    if (immediateBlock !== -1) return immediateBlock;
    const copy = cloneBoard(board);
    const res = minimax(copy, 3, -Infinity, Infinity, true, aiPlayer);
    return res.col !== -1 ? res.col : validCols[0];
  }

  // Hard mode: depth-6 alpha-beta minimax
  const copy = cloneBoard(board);
  const res = minimax(copy, 6, -Infinity, Infinity, true, aiPlayer);
  return res.col !== -1 ? res.col : validCols[0];
}

export interface ReadingChallengePrompt {
  word: string;
  focus: string;
}

export const CONNECT4_READING_PROMPTS: ReadonlyArray<ReadingChallengePrompt> = [
  { word: 'كَتَبَ', focus: 'حركة الفتح' },
  { word: 'شَرِبَ', focus: 'الفتح والكسر' },
  { word: 'كُتِبَ', focus: 'الضم والكسر' },
  { word: 'قَرَأَ', focus: 'الفتح والهمزة' },
  { word: 'يَعْمَلُ', focus: 'السكون' },
  { word: 'قَالَ', focus: 'المد بالألف' },
  { word: 'يَقُولُ', focus: 'المد بالواو' },
  { word: 'كَرِيمٌ', focus: 'المد بالياء والتنوين' },
  { word: 'مَسْجِدٌ', focus: 'السكون وتنوين الضم' },
  { word: 'رَحِيمًا', focus: 'تنوين الفتح' },
  { word: 'نَبِيٍّ', focus: 'الشدة وتنوين الكسر' },
  { word: 'الشَّمْسُ', focus: 'اللام الشمسية' },
  { word: 'القَمَرُ', focus: 'اللام القمرية' },
  { word: 'سَبَّحَ', focus: 'الشدة بالفتح' },
  { word: 'يَتَعَلَّمُ', focus: 'تدرج الحركات والشدة' },
  { word: 'مُحْسِنِينَ', focus: 'المد بالياء' },
];
