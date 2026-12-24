import { cloneBoard, coordsToSquare, squareToCoords } from '../game/engine';
import type { Board, Color, GamePosition, HelperPersona, Piece, PieceType, Square } from '../game/types';

export const PIECE_LASER_VALUE: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 999,
};

export interface CursedBotMeta {
  id: Exclude<HelperPersona, 'stockfish'>;
  elo: number;
  displayName: string;
  cursedName: string;
  shortLabel: string;
  normalAvatar: string;
  cursedAvatar: string;
  /** Normalized eye positions (0..1) relative to the cursed avatar image box */
  eyes: {
    left: { x: number; y: number };
    right: { x: number; y: number };
  };
}

export const CURSED_BOT_META: Record<Exclude<HelperPersona, 'stockfish'>, CursedBotMeta> = {
  levy: {
    id: 'levy',
    elo: 2500,
    displayName: 'Levy (2500)',
    cursedName: 'Evil Levy (2500)',
    shortLabel: 'Levy (2500)',
    normalAvatar: '/avatars/levy_normal.png',
    cursedAvatar: '/avatars/levy_cursed.png',
    eyes: {
      left: { x: 0.375, y: 0.43 },
      right: { x: 0.625, y: 0.43 },
    },
  },
  mittens: {
    id: 'mittens',
    elo: 1,
    displayName: 'Mittens (1)',
    cursedName: 'Cursed Mittens (1)',
    shortLabel: 'Mittens (1)',
    normalAvatar: '/avatars/mittens_normal.png',
    cursedAvatar: '/avatars/mittens_cursed.png',
    eyes: {
      left: { x: 0.38, y: 0.40 },
      right: { x: 0.625, y: 0.39 },
    },
  },
};

export interface LaserTarget {
  square: Square;
  row: number;
  col: number;
  piece: Piece;
}

export interface PickLaserTargetOptions {
  /** Destination square of the illegal piece (required for Cursed Mittens during live play). */
  illegalSquare?: Square | null;
  /** Allows Preview mode to pick a non-king piece when no illegal move just happened. */
  previewFallback?: boolean;
  /** Squares to skip (e.g., already-targeted piece during preview bonus shot). */
  excludeSquares?: Square[];
  rng?: () => number;
}

/**
 * Levy 50% coin flip when his offensive laser activates: Heads triggers a bonus 2nd laser.
 */
export function rollLevyBonusLaser(rng: () => number = Math.random): boolean {
  return rng() < 0.5;
}

/**
 * Selects which piece of `targetColor` gets vaporized when an illegal move occurs.
 * - Levy: least valuable non-king piece to most valuable (p -> n/b -> r -> q; NEVER the King).
 * - Mittens: ONLY the illegal piece (and NEVER the King).
 * - Stockfish: never shoots lasers (returns null).
 */
export function pickLaserTargetSquare(
  board: Board,
  targetColor: Color,
  persona: HelperPersona,
  options: PickLaserTargetOptions = {}
): LaserTarget | null {
  if (persona === 'stockfish') return null;

  const { illegalSquare = null, previewFallback = false, excludeSquares = [], rng = Math.random } = options;
  const excluded = new Set<Square>(excludeSquares);

  if (persona === 'mittens') {
    if (illegalSquare) {
      if (excluded.has(illegalSquare)) return null;
      const coords = squareToCoords(illegalSquare);
      if (coords) {
        const piece = board[coords.row][coords.col];
        if (piece && piece.color === targetColor && piece.type !== 'k') {
          return {
            square: illegalSquare,
            row: coords.row,
            col: coords.col,
            piece,
          };
        }
      }
      return null;
    }

    if (!previewFallback) return null;

    const nonKings: LaserTarget[] = [];
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const piece = board[row][col];
        if (!piece || piece.color !== targetColor || piece.type === 'k') continue;
        const square = coordsToSquare(row, col);
        if (excluded.has(square)) continue;
        nonKings.push({
          square,
          row,
          col,
          piece,
        });
      }
    }
    if (nonKings.length === 0) return null;
    const idx = Math.min(nonKings.length - 1, Math.max(0, Math.floor(rng() * nonKings.length)));
    return nonKings[idx];
  }

  const candidates: LaserTarget[] = [];
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (!piece || piece.color !== targetColor || piece.type === 'k') continue;
      const square = coordsToSquare(row, col);
      if (excluded.has(square)) continue;
      candidates.push({
        square,
        row,
        col,
        piece,
      });
    }
  }

  if (candidates.length === 0) return null;

  // Levy: strictly least valuable non-king piece to most valuable (King is immune).
  candidates.sort((a, b) => {
    const valDiff = PIECE_LASER_VALUE[a.piece.type] - PIECE_LASER_VALUE[b.piece.type];
    if (valDiff !== 0) return valDiff;
    if (a.piece.type === 'n' && b.piece.type === 'b') return -1;
    if (a.piece.type === 'b' && b.piece.type === 'n') return 1;
    const rowDiff = targetColor === 'b' ? b.row - a.row : a.row - b.row;
    if (rowDiff !== 0) return rowDiff;
    return a.col - b.col;
  });

  return candidates[0];
}

/**
 * Removes a vaporized piece from the board while keeping castling/en-passant metadata valid.
 */
export function removePieceAtSquare(
  position: GamePosition,
  square: Square
): { nextPosition: GamePosition; removedPiece: Piece | null } {
  const coords = squareToCoords(square);
  if (!coords) {
    return { nextPosition: position, removedPiece: null };
  }

  const board = cloneBoard(position.board);
  const removedPiece = board[coords.row][coords.col];
  if (!removedPiece) {
    return { nextPosition: position, removedPiece: null };
  }

  board[coords.row][coords.col] = null;

  const castling = { ...position.castling };
  if (square === 'e1') {
    castling.wK = false;
    castling.wQ = false;
  } else if (square === 'h1') {
    castling.wK = false;
  } else if (square === 'a1') {
    castling.wQ = false;
  } else if (square === 'e8') {
    castling.bK = false;
    castling.bQ = false;
  } else if (square === 'h8') {
    castling.bK = false;
  } else if (square === 'a8') {
    castling.bQ = false;
  }

  const nextEnPassant = position.enPassant === square ? null : position.enPassant;

  return {
    nextPosition: {
      ...position,
      board,
      castling,
      enPassant: nextEnPassant,
    },
    removedPiece,
  };
}

/**
 * Divine Laser-Heal retribution:
 * 1. Resurrects the player's King on `healSquare`.
 * 2. Entirely replaces every remaining piece of the other side with a King of their color.
 */
export function healKingAndReplaceOpponentPieces(
  position: GamePosition,
  healSquare: Square,
  healedColor: Color
): { nextPosition: GamePosition; opponentPiecesTransformed: number } {
  const coords = squareToCoords(healSquare);
  const board = cloneBoard(position.board);
  const opponentColor: Color = healedColor === 'w' ? 'b' : 'w';

  // 1. Resurrect player King on heal square
  if (coords) {
    board[coords.row][coords.col] = { color: healedColor, type: 'k' };
  }

  // 2. Entirely replace every other-side piece with the King
  let opponentPiecesTransformed = 0;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const piece = board[r][c];
      if (piece && piece.color === opponentColor) {
        if (piece.type !== 'k') {
          opponentPiecesTransformed += 1;
        }
        board[r][c] = { color: opponentColor, type: 'k' };
      }
    }
  }

  const castling = { ...position.castling };
  if (healedColor === 'w') {
    castling.wK = false;
    castling.wQ = false;
  } else {
    castling.bK = false;
    castling.bQ = false;
  }
  // Opponent has only Kings now, so no rooks to castle
  if (opponentColor === 'w') {
    castling.wK = false;
    castling.wQ = false;
  } else {
    castling.bK = false;
    castling.bQ = false;
  }

  return {
    nextPosition: {
      ...position,
      board,
      castling,
      enPassant: null,
    },
    opponentPiecesTransformed,
  };
}

/**
 * Counts how many kings of the given color currently exist on the board.
 */
export function countKings(board: Board, color: Color): number {
  let count = 0;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const piece = board[r][c];
      if (piece && piece.color === color && piece.type === 'k') {
        count += 1;
      }
    }
  }
  return count;
}

/**
 * Picks a random square to revive the player's captured king.
 * Prefers empty squares, falls back to non-opponent-king squares so the opponent's king isn't erased.
 */
export function pickRandomReviveSquare(
  board: Board,
  healedColor: Color,
  rng: () => number = Math.random
): Square {
  const opponentColor: Color = healedColor === 'w' ? 'b' : 'w';
  const emptySquares: Square[] = [];
  const safeOccupiedSquares: Square[] = [];
  const anySquares: Square[] = [];

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sq = coordsToSquare(r, c);
      anySquares.push(sq);
      const piece = board[r][c];
      if (!piece) {
        emptySquares.push(sq);
      } else if (piece.color !== opponentColor || piece.type !== 'k') {
        safeOccupiedSquares.push(sq);
      }
    }
  }

  const pool =
    emptySquares.length > 0
      ? emptySquares
      : safeOccupiedSquares.length > 0
        ? safeOccupiedSquares
        : anySquares;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[idx];
}
