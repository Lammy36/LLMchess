import { createInitialPosition, toFen } from '../game/engine';
import type {
  AnalyzedMove,
  Board,
  Color,
  MatchAnalysis,
  MoveRating,
  MoveRecord,
  PieceType,
  SideRatingSummary,
} from '../game/types';
import { fetchStockfishApiBestMove, parseUciMove } from './stockfishEngine';

export interface MoveRatingMeta {
  id: MoveRating;
  label: string;
  symbol: string;
  bg: string;
  text: string;
  description: string;
}

export const MOVE_RATING_ORDER: MoveRating[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
  'tricky',
];

export const MOVE_RATING_META: Record<MoveRating, MoveRatingMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    bg: '#1bada6',
    text: '#ffffff',
    description: 'Outstanding tactical shot or winning sacrifice',
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    bg: '#5c8bb0',
    text: '#ffffff',
    description: 'Strong move that gains or secures an advantage',
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    bg: '#81b64c',
    text: '#141f0a',
    description: 'Top engine choice',
  },
  excellent: {
    id: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    bg: '#96bc4b',
    text: '#141f0a',
    description: 'Almost as strong as the best move',
  },
  good: {
    id: 'good',
    label: 'Good',
    symbol: '•',
    bg: '#7d9373',
    text: '#ffffff',
    description: 'Solid move with minor evaluation loss',
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    bg: '#f0b829',
    text: '#1c1808',
    description: 'Noticeably weakens the position',
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    bg: '#e57b24',
    text: '#ffffff',
    description: 'Gives away significant advantage',
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    bg: '#ca3431',
    text: '#ffffff',
    description: 'Severe tactical error or decisive loss',
  },
  tricky: {
    id: 'tricky',
    label: 'Tricky',
    symbol: '✦',
    bg: '#9333ea',
    text: '#ffffff',
    description: 'Unconventional move outside standard rules',
  },
};

const PIECE_CP: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 0,
};

/**
 * Lightweight positional heuristic evaluation (White perspective, centipawns).
 * Used as an instant fallback when the Stockfish API cannot evaluate a position
 * (for instance after a Tricky move creates an unusual board state).
 */
export function evaluateBoardHeuristicCp(board: Board): number {
  let score = 0;
  let whiteHasKing = false;
  let blackHasKing = false;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.type === 'k') {
        if (p.color === 'w') whiteHasKing = true;
        else blackHasKing = true;
        continue;
      }

      const sign = p.color === 'w' ? 1 : -1;
      let val = PIECE_CP[p.type];

      // Subtle center control & pawn advancement bonus
      const centerDist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
      if (p.type === 'p') {
        const advance = p.color === 'w' ? 6 - r : r - 1;
        val += Math.max(0, advance) * 10;
        if (c >= 2 && c <= 5 && r >= 2 && r <= 5) val += 14;
      } else if (p.type === 'n' || p.type === 'b') {
        val += Math.max(0, 6 - centerDist) * 8;
        const backRank = p.color === 'w' ? 7 : 0;
        if (r === backRank) val -= 14;
      } else if (p.type === 'q') {
        val += Math.max(0, 5 - centerDist) * 3;
      }

      score += sign * val;
    }
  }

  if (!whiteHasKing && blackHasKing) return -2000;
  if (!blackHasKing && whiteHasKing) return 2000;
  return Math.max(-2000, Math.min(2000, Math.round(score)));
}

export function formatEvalCp(cp: number): string {
  if (Math.abs(cp) >= 1800) {
    return cp > 0 ? 'M+' : 'M-';
  }
  const pawns = cp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export function createEmptyRatingCounts(): Record<MoveRating, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    tricky: 0,
  };
}

export function computeAccuracyFromAcpl(acpl: number): number {
  const safeAcpl = Math.max(0, acpl);
  const raw = 103.1668 * Math.exp(-0.04354 * safeAcpl) - 3.1669;
  return Math.round(Math.max(0, Math.min(100, raw)) * 10) / 10;
}

export function estimatePerformanceRating(accuracy: number, trickyCount: number, totalMoves: number): number {
  if (totalMoves === 0) return 0;
  const base = 450 + accuracy * 22.5;
  // Slightly lower variance penalty if mostly tricky moves
  const legalRatio = Math.max(0, (totalMoves - trickyCount) / totalMoves);
  const blended = base * (0.85 + 0.15 * legalRatio);
  return Math.round(Math.max(400, Math.min(3000, blended)) / 10) * 10;
}

export function classifyLegalMove(params: {
  cpLoss: number;
  evalBeforeForMover: number;
  evalAfterForMover: number;
  isEngineBest: boolean;
  san: string;
  isCapture: boolean;
  movedCapturedValueDelta?: number;
}): MoveRating {
  const { cpLoss, evalBeforeForMover, evalAfterForMover, isEngineBest, san } = params;

  if (san.endsWith('#')) return 'brilliant';

  const bigTurnaround = evalBeforeForMover < -50 && evalAfterForMover > 150;
  if (isEngineBest && bigTurnaround) return 'brilliant';
  if (isEngineBest && evalAfterForMover > evalBeforeForMover + 120) return 'great';
  if (cpLoss <= 12 || isEngineBest) return 'best';
  if (cpLoss <= 30) return 'excellent';
  if (cpLoss <= 65) return 'good';
  if (cpLoss <= 125) return 'inaccuracy';
  if (cpLoss <= 250) return 'mistake';
  return 'blunder';
}

export interface PositionEval {
  cp: number; // White perspective
  bestUci: string | null;
  usedApi: boolean;
}

export async function evaluatePositionCp(
  fen: string,
  board: Board,
  signal?: AbortSignal
): Promise<PositionEval> {
  try {
    const res = await fetchStockfishApiBestMove(fen, 'strong', signal);
    if (res.source === 'api' || res.source === 'lichess') {
      let whiteCp: number | null = null;
      if (typeof res.mateIn === 'number') {
        whiteCp = res.mateIn > 0 ? 1900 : -1900;
      } else if (typeof res.evalCp === 'number' && Number.isFinite(res.evalCp)) {
        whiteCp = Math.max(-2000, Math.min(2000, Math.round(res.evalCp)));
      }
      if (whiteCp !== null) {
        return {
          cp: whiteCp,
          bestUci: res.uci ? res.uci.trim().toLowerCase() : null,
          usedApi: true,
        };
      }
    }
  } catch {
    // Fall through cleanly to local heuristic evaluation
  }

  return {
    cp: evaluateBoardHeuristicCp(board),
    bestUci: null,
    usedApi: false,
  };
}

function uciMatchesMove(bestUci: string | null, move: MoveRecord): boolean {
  if (!bestUci || !move.from) return false;
  const parsed = parseUciMove(bestUci);
  if (!parsed) return false;
  return parsed.from === move.from && parsed.to === move.to;
}

export function buildSideSummary(moves: AnalyzedMove[], color: Color): SideRatingSummary {
  const sideMoves = moves.filter((m) => m.color === color);
  const counts = createEmptyRatingCounts();
  let legalLossSum = 0;
  let legalCount = 0;

  for (const m of sideMoves) {
    counts[m.rating] += 1;
    if (m.rating !== 'tricky') {
      legalLossSum += Math.min(600, Math.max(0, m.cpLoss));
      legalCount += 1;
    }
  }

  const acpl = legalCount > 0 ? Math.round(legalLossSum / legalCount) : 0;
  const accuracy =
    legalCount > 0 ? computeAccuracyFromAcpl(acpl) : sideMoves.length > 0 ? 100 : 0;
  const estimatedRating = estimatePerformanceRating(accuracy, counts.tricky, sideMoves.length);

  return {
    accuracy,
    estimatedRating,
    acpl,
    moveCount: sideMoves.length,
    counts,
  };
}

export async function analyzeSingleMove(
  prevFen: string,
  prevBoard: Board,
  move: MoveRecord,
  signal?: AbortSignal
): Promise<AnalyzedMove> {
  if (move.wasStandardLegal === false) {
    const beforeCp = evaluateBoardHeuristicCp(prevBoard);
    const afterCp = evaluateBoardHeuristicCp(move.boardAfter);
    return {
      ply: move.ply,
      color: move.color,
      san: move.san,
      rating: 'tricky',
      evalBeforeCp: beforeCp,
      evalAfterCp: afterCp,
      cpLoss: 0,
      bestUci: null,
      wasStandardLegal: false,
    };
  }

  const [beforeEval, afterEval] = await Promise.all([
    evaluatePositionCp(prevFen, prevBoard, signal),
    evaluatePositionCp(move.fenAfter, move.boardAfter, signal),
  ]);

  const sign = move.color === 'w' ? 1 : -1;
  const evalBeforeForMover = sign * beforeEval.cp;
  const evalAfterForMover = sign * afterEval.cp;
  const cpLoss = Math.max(0, evalBeforeForMover - evalAfterForMover);
  const isEngineBest = uciMatchesMove(beforeEval.bestUci, move);

  const rating = classifyLegalMove({
    cpLoss,
    evalBeforeForMover,
    evalAfterForMover,
    isEngineBest,
    san: move.san,
    isCapture: Boolean(move.captured),
  });

  return {
    ply: move.ply,
    color: move.color,
    san: move.san,
    rating,
    evalBeforeCp: beforeEval.cp,
    evalAfterCp: afterEval.cp,
    cpLoss,
    bestUci: beforeEval.bestUci,
    wasStandardLegal: true,
  };
}

export async function analyzeFullMatch(
  history: MoveRecord[],
  onProgress?: (completed: number, total: number) => void,
  signal?: AbortSignal
): Promise<MatchAnalysis> {
  const initialPos = createInitialPosition();
  const initialFen = toFen(initialPos);
  const total = history.length;

  if (total === 0) {
    return {
      moves: [],
      white: buildSideSummary([], 'w'),
      black: buildSideSummary([], 'b'),
      analyzedAt: Date.now(),
      usedStockfishApi: false,
    };
  }

  let usedApiAny = false;
  const evalCache: PositionEval[] = new Array(total + 1);

  // Evaluate initial position + each ply after move once (skip API for illegal positions to keep speed crisp)
  evalCache[0] = await evaluatePositionCp(initialFen, initialPos.board, signal);
  if (evalCache[0].usedApi) usedApiAny = true;

  const analyzedMoves: AnalyzedMove[] = [];

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      throw new DOMException('Analysis cancelled', 'AbortError');
    }

    const move = history[i];
    const prevEval = evalCache[i];

    // If this move was hallucinated/unrestricted, immediately tag as Tricky
    if (move.wasStandardLegal === false) {
      const heuristicAfter = evaluateBoardHeuristicCp(move.boardAfter);
      evalCache[i + 1] = { cp: heuristicAfter, bestUci: null, usedApi: false };
      analyzedMoves.push({
        ply: move.ply,
        color: move.color,
        san: move.san,
        rating: 'tricky',
        evalBeforeCp: prevEval.cp,
        evalAfterCp: heuristicAfter,
        cpLoss: 0,
        bestUci: null,
        wasStandardLegal: false,
      });
      onProgress?.(i + 1, total);
      continue;
    }

    const nextEval = await evaluatePositionCp(move.fenAfter, move.boardAfter, signal);
    if (nextEval.usedApi) usedApiAny = true;
    evalCache[i + 1] = nextEval;

    const sign = move.color === 'w' ? 1 : -1;
    const evalBeforeForMover = sign * prevEval.cp;
    const evalAfterForMover = sign * nextEval.cp;
    const cpLoss = Math.max(0, evalBeforeForMover - evalAfterForMover);
    const isEngineBest = uciMatchesMove(prevEval.bestUci, move);

    const rating = classifyLegalMove({
      cpLoss,
      evalBeforeForMover,
      evalAfterForMover,
      isEngineBest,
      san: move.san,
      isCapture: Boolean(move.captured),
    });

    analyzedMoves.push({
      ply: move.ply,
      color: move.color,
      san: move.san,
      rating,
      evalBeforeCp: prevEval.cp,
      evalAfterCp: nextEval.cp,
      cpLoss,
      bestUci: prevEval.bestUci,
      wasStandardLegal: true,
    });

    onProgress?.(i + 1, total);
  }

  return {
    moves: analyzedMoves,
    white: buildSideSummary(analyzedMoves, 'w'),
    black: buildSideSummary(analyzedMoves, 'b'),
    analyzedAt: Date.now(),
    usedStockfishApi: usedApiAny,
  };
}
