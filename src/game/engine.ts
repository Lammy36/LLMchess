import type {
  Board,
  Color,
  GamePosition,
  GameResult,
  LegalMove,
  ParsedMoveIntent,
  Piece,
  PieceType,
  Square,
} from './types';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

export function squareToCoords(square: Square): { row: number; col: number } | null {
  if (!square || square.length !== 2) return null;
  const col = FILES.indexOf(square[0].toLowerCase() as (typeof FILES)[number]);
  const row = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  if (col === -1 || row === -1) return null;
  return { row, col };
}

export function coordsToSquare(row: number, col: number): Square {
  return `${FILES[col]}${RANKS[row]}`;
}

export function isValidCoords(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function cloneBoard(board: Board): Board {
  return board.map((rank) => rank.map((cell) => (cell ? { ...cell } : null)));
}

export function clonePosition(pos: GamePosition): GamePosition {
  return {
    board: cloneBoard(pos.board),
    turn: pos.turn,
    castling: { ...pos.castling },
    enPassant: pos.enPassant,
    halfmoveClock: pos.halfmoveClock,
    fullmoveNumber: pos.fullmoveNumber,
  };
}

export function createInitialPosition(): GamePosition {
  return parseFen(INITIAL_FEN);
}

export function parseFen(fen: string): GamePosition {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] || INITIAL_FEN.split(' ')[0];
  const turn: Color = parts[1] === 'b' ? 'b' : 'w';
  const castleStr = parts[2] || '-';
  const enPassant = parts[3] && parts[3] !== '-' && squareToCoords(parts[3]) ? parts[3] : null;
  const halfmoveClock = Math.max(0, parseInt(parts[4] || '0', 10) || 0);
  const fullmoveNumber = Math.max(1, parseInt(parts[5] || '1', 10) || 1);

  const board: Board = Array.from({ length: 8 }, () => Array<Piece | null>(8).fill(null));
  const rows = placement.split('/');
  for (let r = 0; r < 8 && r < rows.length; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        c += parseInt(ch, 10);
      } else {
        const lower = ch.toLowerCase() as PieceType;
        if ('pnbrqk'.includes(lower) && c < 8) {
          const color: Color = ch === ch.toUpperCase() ? 'w' : 'b';
          board[r][c] = { color, type: lower };
          c++;
        }
      }
    }
  }

  return {
    board,
    turn,
    castling: {
      wK: castleStr.includes('K'),
      wQ: castleStr.includes('Q'),
      bK: castleStr.includes('k'),
      bQ: castleStr.includes('q'),
    },
    enPassant,
    halfmoveClock,
    fullmoveNumber,
  };
}

export function toFen(pos: GamePosition): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rowStr = '';
    for (let c = 0; c < 8; c++) {
      const p = pos.board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += empty;
          empty = 0;
        }
        rowStr += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) rowStr += empty;
    rows.push(rowStr);
  }

  let castle = '';
  if (pos.castling.wK) castle += 'K';
  if (pos.castling.wQ) castle += 'Q';
  if (pos.castling.bK) castle += 'k';
  if (pos.castling.bQ) castle += 'q';
  if (!castle) castle = '-';

  return `${rows.join('/')} ${pos.turn} ${castle} ${pos.enPassant || '-'} ${pos.halfmoveClock} ${pos.fullmoveNumber}`;
}

export function getPieceAt(board: Board, square: Square): Piece | null {
  const coords = squareToCoords(square);
  if (!coords) return null;
  return board[coords.row][coords.col];
}

export function findKing(board: Board, color: Color): { row: number; col: number } | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

const KNIGHT_OFFSETS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const BISHOP_DIRS = [
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

const ROOK_DIRS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
];

const KING_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export function isSquareAttacked(board: Board, targetRow: number, targetCol: number, byColor: Color): boolean {
  // Pawns
  const pawnDir = byColor === 'w' ? 1 : -1; // where an attacking pawn would be sitting relative to target
  for (const dc of [-1, 1]) {
    const pr = targetRow + pawnDir;
    const pc = targetCol + dc;
    if (isValidCoords(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knights
  for (const [dr, dc] of KNIGHT_OFFSETS) {
    const nr = targetRow + dr;
    const nc = targetCol + dc;
    if (isValidCoords(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // Kings
  for (const [dr, dc] of KING_DIRS) {
    const kr = targetRow + dr;
    const kc = targetCol + dc;
    if (isValidCoords(kr, kc)) {
      const p = board[kr][kc];
      if (p && p.color === byColor && p.type === 'k') return true;
    }
  }

  // Diagonal sliders (bishop/queen)
  for (const [dr, dc] of BISHOP_DIRS) {
    let r = targetRow + dr;
    let c = targetCol + dc;
    while (isValidCoords(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Orthogonal sliders (rook/queen)
  for (const [dr, dc] of ROOK_DIRS) {
    let r = targetRow + dr;
    let c = targetCol + dc;
    while (isValidCoords(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isInCheck(board: Board, color: Color): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king.row, king.col, oppositeColor(color));
}

function generatePseudoMovesForSquare(pos: GamePosition, row: number, col: number): Omit<LegalMove, 'san'>[] {
  const piece = pos.board[row][col];
  if (!piece || piece.color !== pos.turn) return [];

  const moves: Omit<LegalMove, 'san'>[] = [];
  const from = coordsToSquare(row, col);
  const enemy = oppositeColor(piece.color);

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const pushPromoOrRegular = (tr: number, tc: number, captured: Piece | null, isEnPassant = false) => {
      const to = coordsToSquare(tr, tc);
      if (tr === promoRow) {
        for (const promotion of ['q', 'r', 'b', 'n'] as PieceType[]) {
          moves.push({ from, to, piece, captured, promotion, isEnPassant });
        }
      } else {
        moves.push({ from, to, piece, captured, isEnPassant });
      }
    };

    const oneR = row + dir;
    if (isValidCoords(oneR, col) && !pos.board[oneR][col]) {
      pushPromoOrRegular(oneR, col, null);
      const twoR = row + dir * 2;
      if (row === startRow && isValidCoords(twoR, col) && !pos.board[twoR][col]) {
        moves.push({ from, to: coordsToSquare(twoR, col), piece, captured: null });
      }
    }

    for (const dc of [-1, 1]) {
      const cr = row + dir;
      const cc = col + dc;
      if (!isValidCoords(cr, cc)) continue;
      const target = pos.board[cr][cc];
      if (target && target.color === enemy) {
        pushPromoOrRegular(cr, cc, target);
      } else if (pos.enPassant && coordsToSquare(cr, cc) === pos.enPassant) {
        const epCaptured = pos.board[row][cc];
        if (epCaptured && epCaptured.color === enemy && epCaptured.type === 'p') {
          pushPromoOrRegular(cr, cc, epCaptured, true);
        }
      }
    }
  } else if (piece.type === 'n') {
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const tr = row + dr;
      const tc = col + dc;
      if (!isValidCoords(tr, tc)) continue;
      const target = pos.board[tr][tc];
      if (!target || target.color === enemy) {
        moves.push({ from, to: coordsToSquare(tr, tc), piece, captured: target });
      }
    }
  } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs =
      piece.type === 'b' ? BISHOP_DIRS : piece.type === 'r' ? ROOK_DIRS : KING_DIRS;
    for (const [dr, dc] of dirs) {
      let tr = row + dr;
      let tc = col + dc;
      while (isValidCoords(tr, tc)) {
        const target = pos.board[tr][tc];
        if (!target) {
          moves.push({ from, to: coordsToSquare(tr, tc), piece, captured: null });
        } else {
          if (target.color === enemy) {
            moves.push({ from, to: coordsToSquare(tr, tc), piece, captured: target });
          }
          break;
        }
        tr += dr;
        tc += dc;
      }
    }
  } else if (piece.type === 'k') {
    for (const [dr, dc] of KING_DIRS) {
      const tr = row + dr;
      const tc = col + dc;
      if (!isValidCoords(tr, tc)) continue;
      const target = pos.board[tr][tc];
      if (!target || target.color === enemy) {
        moves.push({ from, to: coordsToSquare(tr, tc), piece, captured: target });
      }
    }

    // Castling
    const homeRow = piece.color === 'w' ? 7 : 0;
    if (row === homeRow && col === 4 && !isSquareAttacked(pos.board, homeRow, 4, enemy)) {
      const canK = piece.color === 'w' ? pos.castling.wK : pos.castling.bK;
      const canQ = piece.color === 'w' ? pos.castling.wQ : pos.castling.bQ;

      if (
        canK &&
        !pos.board[homeRow][5] &&
        !pos.board[homeRow][6] &&
        pos.board[homeRow][7]?.color === piece.color &&
        pos.board[homeRow][7]?.type === 'r' &&
        !isSquareAttacked(pos.board, homeRow, 5, enemy) &&
        !isSquareAttacked(pos.board, homeRow, 6, enemy)
      ) {
        moves.push({
          from,
          to: coordsToSquare(homeRow, 6),
          piece,
          captured: null,
          isCastling: 'K',
        });
      }

      if (
        canQ &&
        !pos.board[homeRow][3] &&
        !pos.board[homeRow][2] &&
        !pos.board[homeRow][1] &&
        pos.board[homeRow][0]?.color === piece.color &&
        pos.board[homeRow][0]?.type === 'r' &&
        !isSquareAttacked(pos.board, homeRow, 3, enemy) &&
        !isSquareAttacked(pos.board, homeRow, 2, enemy)
      ) {
        moves.push({
          from,
          to: coordsToSquare(homeRow, 2),
          piece,
          captured: null,
          isCastling: 'Q',
        });
      }
    }
  }

  return moves;
}

function applyRawMove(pos: GamePosition, move: Omit<LegalMove, 'san'>): GamePosition {
  const next = clonePosition(pos);
  const fromCoords = squareToCoords(move.from)!;
  const toCoords = squareToCoords(move.to)!;

  next.board[fromCoords.row][fromCoords.col] = null;

  if (move.isEnPassant) {
    next.board[fromCoords.row][toCoords.col] = null;
  }

  if (move.isCastling) {
    const homeRow = move.piece.color === 'w' ? 7 : 0;
    if (move.isCastling === 'K') {
      const rook = next.board[homeRow][7];
      next.board[homeRow][7] = null;
      next.board[homeRow][5] = rook;
    } else {
      const rook = next.board[homeRow][0];
      next.board[homeRow][0] = null;
      next.board[homeRow][3] = rook;
    }
  }

  next.board[toCoords.row][toCoords.col] = move.promotion
    ? { color: move.piece.color, type: move.promotion }
    : { ...move.piece };

  // Update castling rights
  updateCastlingRightsAfterSquareChange(next, move.from, move.piece);
  if (move.captured) {
    updateCastlingRightsAfterSquareChange(next, move.to, move.captured);
  }

  // En passant target
  if (move.piece.type === 'p' && Math.abs(toCoords.row - fromCoords.row) === 2) {
    next.enPassant = coordsToSquare((fromCoords.row + toCoords.row) / 2, fromCoords.col);
  } else {
    next.enPassant = null;
  }

  // Clocks
  if (move.piece.type === 'p' || move.captured) {
    next.halfmoveClock = 0;
  } else {
    next.halfmoveClock += 1;
  }

  if (pos.turn === 'b') {
    next.fullmoveNumber += 1;
  }

  next.turn = oppositeColor(pos.turn);
  return next;
}

function updateCastlingRightsAfterSquareChange(pos: GamePosition, sq: Square, piece: Piece | null): void {
  if (sq === 'e1' || (piece?.color === 'w' && piece.type === 'k')) {
    pos.castling.wK = false;
    pos.castling.wQ = false;
  }
  if (sq === 'e8' || (piece?.color === 'b' && piece.type === 'k')) {
    pos.castling.bK = false;
    pos.castling.bQ = false;
  }
  if (sq === 'h1') pos.castling.wK = false;
  if (sq === 'a1') pos.castling.wQ = false;
  if (sq === 'h8') pos.castling.bK = false;
  if (sq === 'a8') pos.castling.bQ = false;
}

export function generateLegalMoves(pos: GamePosition): LegalMove[] {
  const pseudo: Omit<LegalMove, 'san'>[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (pos.board[r][c]?.color === pos.turn) {
        pseudo.push(...generatePseudoMovesForSquare(pos, r, c));
      }
    }
  }

  const legalRaw = pseudo.filter((m) => {
    const after = applyRawMove(pos, m);
    // Keep standard legality: own king must not remain in check.
    // Exception: if opponent's king is gone or can be directly captured, capturing it wins immediately.
    if (m.captured?.type === 'k') return true;
    return !isInCheck(after.board, pos.turn);
  });

  // Format SAN with disambiguation and +/# markers
  return legalRaw.map((m) => {
    if (m.isCastling === 'K') {
      const after = applyRawMove(pos, m);
      return { ...m, san: appendCheckSuffix('O-O', after) };
    }
    if (m.isCastling === 'Q') {
      const after = applyRawMove(pos, m);
      return { ...m, san: appendCheckSuffix('O-O-O', after) };
    }

    let san = '';
    if (m.piece.type === 'p') {
      if (m.captured) {
        san += `${m.from[0]}x`;
      }
      san += m.to;
      if (m.promotion) {
        san += `=${m.promotion.toUpperCase()}`;
      }
    } else {
      san += m.piece.type.toUpperCase();
      const others = legalRaw.filter(
        (other) =>
          other !== m &&
          other.piece.type === m.piece.type &&
          other.to === m.to
      );
      if (others.length > 0) {
        const sameFile = others.some((o) => o.from[0] === m.from[0]);
        const sameRank = others.some((o) => o.from[1] === m.from[1]);
        if (!sameFile) {
          san += m.from[0];
        } else if (!sameRank) {
          san += m.from[1];
        } else {
          san += m.from;
        }
      }
      if (m.captured) san += 'x';
      san += m.to;
    }

    const after = applyRawMove(pos, m);
    if (m.captured?.type === 'k') {
      return { ...m, san: `${san}#` };
    }
    return { ...m, san: appendCheckSuffix(san, after) };
  });
}

function appendCheckSuffix(base: string, after: GamePosition): string {
  const inChk = isInCheck(after.board, after.turn);
  if (!inChk) return base;
  // Avoid recursion by checking if opponent has any legal reply directly
  const oppMoves = hasAnyLegalMove(after);
  return oppMoves ? `${base}+` : `${base}#`;
}

function hasAnyLegalMove(pos: GamePosition): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (pos.board[r][c]?.color === pos.turn) {
        const candidates = generatePseudoMovesForSquare(pos, r, c);
        for (const m of candidates) {
          const after = applyRawMove(pos, m);
          if (m.captured?.type === 'k' || !isInCheck(after.board, pos.turn)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export function applyLegalMove(pos: GamePosition, move: LegalMove): GamePosition {
  return applyRawMove(pos, move);
}

export function getLegalMovesForSquare(pos: GamePosition, square: Square): LegalMove[] {
  return generateLegalMoves(pos).filter((m) => m.from === square);
}

export function evaluateGameResult(pos: GamePosition): GameResult | null {
  const whiteKing = findKing(pos.board, 'w');
  const blackKing = findKing(pos.board, 'b');

  if (!whiteKing && blackKing) {
    return { status: 'king_captured', winner: 'b', reason: 'King captured' };
  }
  if (!blackKing && whiteKing) {
    return { status: 'king_captured', winner: 'w', reason: 'King captured' };
  }
  if (!whiteKing && !blackKing) {
    return { status: 'draw', winner: null, reason: 'Draw' };
  }

  const legal = generateLegalMoves(pos);
  if (legal.length === 0) {
    if (isInCheck(pos.board, pos.turn)) {
      return {
        status: 'checkmate',
        winner: oppositeColor(pos.turn),
        reason: 'Checkmate',
      };
    }
    return {
      status: 'stalemate',
      winner: null,
      reason: 'Stalemate',
    };
  }

  if (isInsufficientMaterial(pos.board)) {
    return {
      status: 'draw',
      winner: null,
      reason: 'Insufficient material',
    };
  }

  if (pos.halfmoveClock >= 100) {
    return {
      status: 'draw',
      winner: null,
      reason: '50-move rule',
    };
  }

  return null;
}

function isInsufficientMaterial(board: Board): boolean {
  const pieces: Piece[] = [];
  let kingCount = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.type === 'k') kingCount++;
      else pieces.push(p);
    }
  }
  if (kingCount > 2) return false;
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true;
  return false;
}

export function computeCapturedAndMaterial(board: Board): {
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  materialAdvantage: number; // positive = White ahead
} {
  const startCounts: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const whiteCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const blackCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  let whiteVal = 0;
  let blackVal = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.color === 'w') {
        whiteCounts[p.type]++;
        whiteVal += PIECE_VALUES[p.type];
      } else {
        blackCounts[p.type]++;
        blackVal += PIECE_VALUES[p.type];
      }
    }
  }

  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];

  for (const t of order) {
    const missingBlack = Math.max(0, startCounts[t] - blackCounts[t]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(t);
    const missingWhite = Math.max(0, startCounts[t] - whiteCounts[t]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(t);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    materialAdvantage: whiteVal - blackVal,
  };
}

// ---------- Silent Move Parsing & Execution ----------

/**
 * Cleans an LLM text response and extracts the most plausible chess move intent.
 */
export function parseMoveIntent(rawOutput: string): ParsedMoveIntent | null {
  if (!rawOutput || typeof rawOutput !== 'string') return null;

  // Strip reasoning tags, code fences, quotes, and leading move numbers
  let cleaned = rawOutput
    .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, ' ')
    .replace(/```[a-z]*\s*/gi, ' ')
    .replace(/```/g, ' ')
    .replace(/[`"']/g, '')
    .trim();

  if (!cleaned) return null;

  // Prefer the first non-empty line if it looks purely like a move; otherwise scan tokens
  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const candidates: string[] = [];

  for (const line of lines) {
    const strippedLine = line
      .replace(/^(move|best move|my move|i play|response|answer)\s*[:\-]?\s*/i, '')
      .replace(/^\d+\s*\.{1,3}\s*/, '')
      .trim();
    if (strippedLine) {
      candidates.push(strippedLine);
      // Merge spaced en passant suffix (e.g. "exd6 e.p." -> "exd6e.p.") so it stays intact
      const mergedEp = strippedLine.replace(/\s+(e\.?p\.?)\b/gi, '$1');
      if (mergedEp !== strippedLine) {
        candidates.push(mergedEp);
      }
      for (const tok of mergedEp.split(/[\s,;()]+/)) {
        const cleanTok = tok.replace(/^\d+\.{1,3}/, '').replace(/[!?,;:]+$/, '');
        if (cleanTok) candidates.push(cleanTok);
      }
    }
  }

  for (const token of candidates) {
    const parsed = parseSingleMoveToken(token);
    if (parsed) return parsed;
  }

  // Regex sweep across entire cleaned output as final fallback
  const regexMatch = cleaned.match(
    /\b(O-O-O|0-0-0|O-O|0-0|[KQRBN]?[a-h][1-8][-\s]?[x]?[a-h][1-8](?:=[QRBN]|[qrbn])?(?:\s*e\.?p\.?)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h]x[a-h][1-8](?:=[QRBN])?(?:\s*e\.?p\.?)?|[a-h][1-8](?:=[QRBN])?)[+#!?]*\b/i
  );
  if (regexMatch) {
    return parseSingleMoveToken(regexMatch[0]);
  }

  return null;
}

function parseSingleMoveToken(rawToken: string): ParsedMoveIntent | null {
  const token = rawToken.trim().replace(/[!?]+$/g, '');
  if (!token) return null;

  // Detect optional en passant suffix ("exd6 e.p.", "exd6ep", "e5d6e.p.")
  let working = token.replace(/[+#]+$/g, '');
  let hasEpSuffix = false;
  const epStrip = working.match(/^(.*?)\s*e\.?p\.?$/i);
  if (epStrip && epStrip[1]) {
    working = epStrip[1].trim();
    hasEpSuffix = true;
  }
  const noCheck = working.replace(/[+#]+$/g, '');

  // Castling (SAN, 0-0, or phrased castling)
  if (
    /^(O-O-O|0-0-0|o-o-o)$/i.test(noCheck) ||
    /\b(castle\s+queenside|queenside\s+castle|long\s+castle|castle\s+long)\b/i.test(noCheck)
  ) {
    return { raw: rawToken, kind: 'castle_q', sanDisplay: 'O-O-O' };
  }
  if (
    /^(O-O|0-0|o-o)$/i.test(noCheck) ||
    /\b(castle\s+kingside|kingside\s+castle|short\s+castle|castle\s+short)\b/i.test(noCheck)
  ) {
    return { raw: rawToken, kind: 'castle_k', sanDisplay: 'O-O' };
  }

  // Long algebraic or UCI: optional piece letter + from square + optional -/x + to square + optional promotion
  const longMatch = noCheck.match(
    /^([KQRBN])?([a-h][1-8])[-]?([x])?([a-h][1-8])(?:=?([QRBNqrbn]))?$/
  );
  if (longMatch) {
    const [, pieceChar, fromSq, cap, toSq, promoChar] = longMatch;
    const pieceType = pieceChar ? (pieceChar.toLowerCase() as PieceType) : undefined;
    const promotion = promoChar ? (promoChar.toLowerCase() as PieceType) : undefined;
    const isEp = hasEpSuffix;
    return {
      raw: rawToken,
      kind: 'move',
      from: fromSq.toLowerCase(),
      to: toSq.toLowerCase(),
      pieceType,
      promotion,
      isCapture: Boolean(cap) || isEp,
      isEnPassant: isEp,
      sanDisplay: formatLongDisplay(noCheck, pieceType, toSq, Boolean(cap) || isEp, promotion),
    };
  }

  // Standard algebraic: Piece + optional disambiguation + optional x + to + optional promotion
  const sanPieceMatch = noCheck.match(
    /^([KQRBN])([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([QRBNqrbn]))?$/
  );
  if (sanPieceMatch) {
    const [, pieceChar, disFile, disRank, cap, toSq, promoChar] = sanPieceMatch;
    return {
      raw: rawToken,
      kind: 'move',
      pieceType: pieceChar.toLowerCase() as PieceType,
      disambigFile: disFile,
      disambigRank: disRank,
      isCapture: Boolean(cap),
      to: toSq.toLowerCase(),
      promotion: promoChar ? (promoChar.toLowerCase() as PieceType) : undefined,
      sanDisplay: token,
    };
  }

  // Pawn capture: dxe5, dxe8=Q, dxe6 e.p.
  const pawnCapMatch = noCheck.match(/^([a-h])x([a-h][1-8])(?:=?([QRBNqrbn]))?$/);
  if (pawnCapMatch) {
    const [, file, toSq, promoChar] = pawnCapMatch;
    return {
      raw: rawToken,
      kind: 'move',
      pieceType: 'p',
      disambigFile: file,
      isCapture: true,
      isEnPassant: hasEpSuffix,
      to: toSq.toLowerCase(),
      promotion: promoChar ? (promoChar.toLowerCase() as PieceType) : undefined,
      sanDisplay: `${file}x${toSq.toLowerCase()}${promoChar ? `=${promoChar.toUpperCase()}` : ''}`,
    };
  }

  // Pawn push: e4 or e8=Q
  const pawnPushMatch = noCheck.match(/^([a-h][1-8])(?:=?([QRBNqrbn]))?$/);
  if (pawnPushMatch) {
    const [, toSq, promoChar] = pawnPushMatch;
    return {
      raw: rawToken,
      kind: 'move',
      pieceType: 'p',
      to: toSq.toLowerCase(),
      promotion: promoChar ? (promoChar.toLowerCase() as PieceType) : undefined,
      sanDisplay: noCheck,
    };
  }

  return null;
}

function formatLongDisplay(
  token: string,
  pieceType: PieceType | undefined,
  toSq: string,
  isCapture: boolean,
  promotion?: PieceType
): string {
  // Keep readable algebraic notation for the move list when given pure UCI
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token)) {
    return `${token.slice(0, 2)}${isCapture ? 'x' : ''}${toSq}${promotion ? `=${promotion.toUpperCase()}` : ''}`;
  }
  if (pieceType && pieceType !== 'p') {
    return token;
  }
  return token;
}

export interface ExecutedMoveResult {
  nextPosition: GamePosition;
  from: Square | null;
  to: Square;
  captured: Piece | null;
  san: string;
  isCastling: boolean;
  inCheck: boolean;
  wasStandardLegal: boolean;
}

function normalizeSanCompare(san: string): string {
  return san.replace(/[+#!?]/g, '').replace(/0/g, 'O').trim();
}

function findMatchingLegalMove(legalMoves: LegalMove[], intent: ParsedMoveIntent): LegalMove | null {
  if (intent.kind === 'castle_k') {
    return legalMoves.find((m) => m.isCastling === 'K') || null;
  }
  if (intent.kind === 'castle_q') {
    return legalMoves.find((m) => m.isCastling === 'Q') || null;
  }

  // Exact normalized SAN match
  const normIntent = normalizeSanCompare(intent.sanDisplay);
  const bySan = legalMoves.find((m) => normalizeSanCompare(m.san) === normIntent);
  if (bySan) return bySan;

  // Explicit from/to match (UCI or long algebraic)
  if (intent.from && intent.to) {
    const matches = legalMoves.filter((m) => m.from === intent.from && m.to === intent.to);
    if (matches.length > 0) {
      if (intent.promotion) {
        return matches.find((m) => m.promotion === intent.promotion) || matches[0];
      }
      return matches.find((m) => !m.promotion || m.promotion === 'q') || matches[0];
    }
    return null;
  }

  // Match by pieceType + to + disambiguation
  if (intent.to && intent.pieceType) {
    const matches = legalMoves.filter((m) => {
      if (m.to !== intent.to) return false;
      if (m.piece.type !== intent.pieceType) return false;
      if (intent.disambigFile && m.from[0] !== intent.disambigFile) return false;
      if (intent.disambigRank && m.from[1] !== intent.disambigRank) return false;
      return true;
    });
    if (matches.length > 0) {
      if (intent.promotion) {
        return matches.find((m) => m.promotion === intent.promotion) || matches[0];
      }
      return matches.find((m) => !m.promotion || m.promotion === 'q') || matches[0];
    }
  }

  return null;
}

/**
 * Executes unrestricted / non-standard castling (any rank, Chess960 king-onto-rook,
 * vertical castling along the same file, blocked path, through/into check, or missing rook).
 */
function executeNonStandardCastle(
  next: GamePosition,
  mover: Color,
  kingCoords: { row: number; col: number } | null,
  rookCoords: { row: number; col: number } | null,
  isKingsideHint: boolean,
  isVertical = false
): ExecutedMoveResult {
  const homeRow = mover === 'w' ? 7 : 0;
  const kingFromCoords = kingCoords ?? { row: homeRow, col: 4 };
  const kingFrom = kingCoords ? coordsToSquare(kingCoords.row, kingCoords.col) : null;

  let kingToRow: number;
  let kingToCol: number;
  let rookToRow: number;
  let rookToCol: number;

  if (isVertical && rookCoords && rookCoords.col === kingFromCoords.col) {
    const dist = Math.abs(rookCoords.row - kingFromCoords.row);
    const dir = rookCoords.row > kingFromCoords.row ? 1 : -1;
    if (dist >= 2) {
      kingToRow = Math.max(0, Math.min(7, kingFromCoords.row + 2 * dir));
      rookToRow = kingToRow - dir;
    } else {
      kingToRow = rookCoords.row;
      rookToRow = kingFromCoords.row;
    }
    kingToCol = kingFromCoords.col;
    rookToCol = kingFromCoords.col;
  } else {
    const targetRow = kingFromCoords.row;
    if (rookCoords && rookCoords.row === targetRow) {
      const dir = rookCoords.col >= kingFromCoords.col ? 1 : -1;
      // Standard-style columns when king is on e-file and rook is on a/h-file
      if (kingFromCoords.col === 4 && (rookCoords.col === 7 || rookCoords.col === 0)) {
        kingToCol = dir > 0 ? 6 : 2;
        rookToCol = dir > 0 ? 5 : 3;
      } else if (Math.abs(rookCoords.col - kingFromCoords.col) <= 1) {
        kingToCol = rookCoords.col;
        rookToCol = kingFromCoords.col;
      } else {
        kingToCol = Math.max(0, Math.min(7, kingFromCoords.col + 2 * dir));
        rookToCol = kingToCol - dir;
      }
    } else {
      kingToCol = isKingsideHint ? 6 : 2;
      rookToCol = isKingsideHint ? 5 : 3;
    }
    kingToRow = targetRow;
    rookToRow = targetRow;
  }

  // Clear original squares before placing
  if (kingCoords) {
    next.board[kingCoords.row][kingCoords.col] = null;
  }
  if (rookCoords) {
    next.board[rookCoords.row][rookCoords.col] = null;
  }

  const displacedAtKing = next.board[kingToRow][kingToCol];
  const displacedAtRook =
    kingToRow === rookToRow && kingToCol === rookToCol ? null : next.board[rookToRow][rookToCol];

  const captured =
    (displacedAtKing && displacedAtKing.color !== mover ? displacedAtKing : null) ||
    (displacedAtRook && displacedAtRook.color !== mover ? displacedAtRook : null);

  next.board[kingToRow][kingToCol] = { color: mover, type: 'k' };
  next.board[rookToRow][rookToCol] = { color: mover, type: 'r' };

  if (mover === 'w') {
    next.castling.wK = false;
    next.castling.wQ = false;
  } else {
    next.castling.bK = false;
    next.castling.bQ = false;
  }
  next.enPassant = null;
  next.halfmoveClock = captured ? 0 : next.halfmoveClock + 1;
  if (mover === 'b') next.fullmoveNumber += 1;
  next.turn = oppositeColor(mover);

  const toSq = coordsToSquare(kingToRow, kingToCol);
  const sanBase = isVertical
    ? 'O-O'
    : kingToCol >= kingFromCoords.col
      ? 'O-O'
      : 'O-O-O';
  const san = captured?.type === 'k' ? `${sanBase}#` : appendCheckSuffix(sanBase, next);

  return {
    nextPosition: next,
    from: kingFrom,
    to: toSq,
    captured,
    san,
    isCastling: true,
    inCheck: isInCheck(next.board, next.turn),
    wasStandardLegal: false,
  };
}

function findCastlingRookOnRow(
  board: Board,
  mover: Color,
  row: number,
  kingCol: number,
  preferKingside: boolean
): { row: number; col: number } | null {
  const friendly: { row: number; col: number }[] = [];
  for (let c = 0; c < 8; c += 1) {
    const p = board[row][c];
    if (p && p.color === mover && p.type === 'r' && c !== kingCol) {
      friendly.push({ row, col: c });
    }
  }
  const onPreferredSide = friendly.filter((r) => (preferKingside ? r.col > kingCol : r.col < kingCol));
  if (onPreferredSide.length > 0) {
    onPreferredSide.sort((a, b) => (preferKingside ? b.col - a.col : a.col - b.col));
    return onPreferredSide[0];
  }
  if (friendly.length > 0) return friendly[0];

  // Fallback to default corner on that row if friendly/enemy rook sits there
  const defaultCol = preferKingside ? 7 : 0;
  const corner = board[row][defaultCol];
  if (corner && corner.type === 'r') {
    return { row, col: defaultCol };
  }
  return null;
}

/**
 * Executes a move intent silently and seamlessly.
 * Standard legal moves follow full chess rules.
 * If the move is illegal, execution is unrestricted:
 *  - Non-standard castling (O-O/O-O-O on any rank, Chess960 king-onto-rook, vertical castling, through check/blockers).
 *  - Forced en passant (diagonal pawn capture onto an empty square captures an adjacent/passed enemy pawn even without e.p. target).
 *  - Explicit starting square containing any piece (own or enemy) -> moves/converts that piece to the mover's side and lands on target (passing through any blockers or capturing anything).
 *  - Explicit starting square that is empty -> summons the piece onto target.
 *  - SAN with matching own piece -> teleports the closest own piece to target.
 *  - SAN with no matching own piece but matching enemy piece -> converts and teleports the closest enemy piece to target.
 *  - SAN with no matching piece on either side -> summons the piece onto target.
 */
export function executeMoveFromIntent(pos: GamePosition, intent: ParsedMoveIntent): ExecutedMoveResult {
  const legalMoves = generateLegalMoves(pos);
  const legalMatch = findMatchingLegalMove(legalMoves, intent);

  if (legalMatch) {
    const nextPosition = applyLegalMove(pos, legalMatch);
    return {
      nextPosition,
      from: legalMatch.from,
      to: legalMatch.to,
      captured: legalMatch.captured || null,
      san: legalMatch.san,
      isCastling: Boolean(legalMatch.isCastling),
      inCheck: isInCheck(nextPosition.board, nextPosition.turn),
      wasStandardLegal: true,
    };
  }

  // Seamless fallback execution for non-standard positions/moves
  const next = clonePosition(pos);
  const mover = pos.turn;

  // 1. Non-standard O-O / O-O-O castling
  if (intent.kind === 'castle_k' || intent.kind === 'castle_q') {
    const isK = intent.kind === 'castle_k';
    const kingCoords = findKing(next.board, mover);
    const searchRow = kingCoords ? kingCoords.row : mover === 'w' ? 7 : 0;
    const searchCol = kingCoords ? kingCoords.col : 4;
    const rookCoords = findCastlingRookOnRow(next.board, mover, searchRow, searchCol, isK);
    return executeNonStandardCastle(next, mover, kingCoords, rookCoords, isK, false);
  }

  const toSq = intent.to!;
  const toCoords = squareToCoords(toSq)!;
  const targetOccupant = next.board[toCoords.row][toCoords.col];

  // 2. Explicit non-standard castling hallucinations (e.g. e1g1/Ke1-g1/e1h1/e1e8)
  if (intent.from) {
    const fromCoords = squareToCoords(intent.from)!;
    const occupant = next.board[fromCoords.row][fromCoords.col];
    if (occupant && occupant.color === mover && occupant.type === 'k') {
      // King targeting its own friendly rook horizontally (Chess960) or vertically (vertical castling)
      if (targetOccupant && targetOccupant.color === mover && targetOccupant.type === 'r') {
        if (fromCoords.row === toCoords.row && fromCoords.col !== toCoords.col) {
          return executeNonStandardCastle(
            next,
            mover,
            fromCoords,
            toCoords,
            toCoords.col > fromCoords.col,
            false
          );
        }
        if (fromCoords.col === toCoords.col && fromCoords.row !== toCoords.row) {
          return executeNonStandardCastle(next, mover, fromCoords, toCoords, true, true);
        }
      }

      // King leaping 2+ squares horizontally on same rank with castling intent (e.g., e1g1, e1c1, Kd1-b1)
      if (
        fromCoords.row === toCoords.row &&
        Math.abs(toCoords.col - fromCoords.col) === 2 &&
        (!intent.pieceType || intent.pieceType === 'k')
      ) {
        const isK = toCoords.col > fromCoords.col;
        const rookCoords = findCastlingRookOnRow(next.board, mover, fromCoords.row, fromCoords.col, isK);
        if (rookCoords) {
          return executeNonStandardCastle(next, mover, fromCoords, rookCoords, isK, false);
        }
      }
    }
  }

  let movedFrom: Square | null = null;
  let movedFromCoords: { row: number; col: number } | null = null;
  let pieceToPlace: Piece;

  if (intent.from) {
    // Explicit starting square given (UCI or long algebraic) — unrestricted
    const fromCoords = squareToCoords(intent.from)!;
    const occupant = next.board[fromCoords.row][fromCoords.col];

    if (occupant !== null) {
      // Move any piece (own or enemy) right through blockers, flipping it to the mover's side
      // and honoring any explicitly named piece type or promotion.
      movedFrom = intent.from;
      movedFromCoords = fromCoords;
      if (intent.from !== toSq) {
        next.board[fromCoords.row][fromCoords.col] = null;
      }
      const nextType: PieceType = intent.promotion || intent.pieceType || occupant.type;
      pieceToPlace = { color: mover, type: nextType };
      updateCastlingRightsAfterSquareChange(next, intent.from, occupant);
    } else {
      // Empty starting square -> summon out of thin air
      movedFrom = null;
      const summonType: PieceType = intent.promotion || intent.pieceType || 'p';
      pieceToPlace = { color: mover, type: summonType };
    }
  } else {
    // SAN move with target square and pieceType — unrestricted
    const desiredType: PieceType = intent.pieceType || 'p';
    const ownCandidates: { row: number; col: number }[] = [];
    const enemyCandidates: { row: number; col: number }[] = [];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = next.board[r][c];
        if (!p || p.type !== desiredType) continue;
        if (intent.disambigFile && FILES[c] !== intent.disambigFile) continue;
        if (intent.disambigRank && RANKS[r] !== intent.disambigRank) continue;
        if (p.color === mover) ownCandidates.push({ row: r, col: c });
        else enemyCandidates.push({ row: r, col: c });
      }
    }

    const pool = ownCandidates.length > 0 ? ownCandidates : enemyCandidates;
    if (pool.length > 0) {
      // Pick closest matching piece (own first, otherwise convert an enemy piece)
      pool.sort((a, b) => {
        const da = Math.abs(a.row - toCoords.row) + Math.abs(a.col - toCoords.col);
        const db = Math.abs(b.row - toCoords.row) + Math.abs(b.col - toCoords.col);
        return da - db;
      });
      const chosen = pool[0];
      const chosenSq = coordsToSquare(chosen.row, chosen.col);
      const occupant = next.board[chosen.row][chosen.col]!;
      next.board[chosen.row][chosen.col] = null;
      movedFrom = chosenSq;
      movedFromCoords = chosen;
      pieceToPlace = {
        color: mover,
        type: intent.promotion || occupant.type,
      };
      updateCastlingRightsAfterSquareChange(next, chosenSq, occupant);
    } else {
      // No matching piece exists on either side -> summon it directly onto target square
      movedFrom = null;
      pieceToPlace = {
        color: mover,
        type: intent.promotion || desiredType,
      };
    }
  }

  // Place piece on target square (overwriting enemy, own piece, or king unrestricted)
  next.board[toCoords.row][toCoords.col] = pieceToPlace;
  if (targetOccupant && movedFrom !== toSq) {
    updateCastlingRightsAfterSquareChange(next, toSq, targetOccupant);
  }

  // 3. Forced En Passant: diagonal pawn move onto an empty square captures an adjacent/passed enemy pawn
  let forcedEpCaptured: Piece | null = null;
  const isPawnMove = pieceToPlace.type === 'p' || Boolean(intent.promotion) || intent.pieceType === 'p';
  const movedDiagonally =
    (movedFromCoords !== null && Math.abs(movedFromCoords.col - toCoords.col) === 1 && movedFromCoords.row !== toCoords.row) ||
    Boolean((intent.isCapture || intent.isEnPassant) && intent.disambigFile && intent.disambigFile !== toSq[0]);

  if (isPawnMove && targetOccupant === null && (movedDiagonally || intent.isEnPassant)) {
    const forwardRowOffset = mover === 'w' ? 1 : -1;
    const candidateEpCoords: { row: number; col: number }[] = [];
    if (movedFromCoords && movedFromCoords.col !== toCoords.col) {
      candidateEpCoords.push({ row: movedFromCoords.row, col: toCoords.col });
    }
    candidateEpCoords.push({ row: toCoords.row + forwardRowOffset, col: toCoords.col });
    candidateEpCoords.push({ row: toCoords.row - forwardRowOffset, col: toCoords.col });

    const seen = new Set<string>();
    for (const cand of candidateEpCoords) {
      if (cand.row < 0 || cand.row > 7 || cand.col < 0 || cand.col > 7) continue;
      const key = `${cand.row},${cand.col}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const candSq = coordsToSquare(cand.row, cand.col);
      if (candSq === toSq) continue;
      const candPiece = next.board[cand.row][cand.col];
      if (!candPiece || candPiece.color === mover) continue;

      if (candPiece.type === 'p' || intent.isEnPassant) {
        next.board[cand.row][cand.col] = null;
        forcedEpCaptured = candPiece;
        updateCastlingRightsAfterSquareChange(next, candSq, candPiece);
        break;
      }
    }
  }

  const actualCaptured = movedFrom === toSq ? null : targetOccupant || forcedEpCaptured;

  next.enPassant = null;
  if (pieceToPlace.type === 'p' || actualCaptured) {
    next.halfmoveClock = 0;
  } else {
    next.halfmoveClock += 1;
  }
  if (mover === 'b') next.fullmoveNumber += 1;
  next.turn = oppositeColor(mover);

  const sanBase = formatExecutedSan(pieceToPlace.type, intent, movedFrom, toSq, Boolean(actualCaptured));
  const san = actualCaptured?.type === 'k' ? `${sanBase}#` : appendCheckSuffix(sanBase, next);

  return {
    nextPosition: next,
    from: movedFrom,
    to: toSq,
    captured: actualCaptured,
    san,
    isCastling: false,
    inCheck: isInCheck(next.board, next.turn),
    wasStandardLegal: false,
  };
}

function formatExecutedSan(
  placedType: PieceType,
  intent: ParsedMoveIntent,
  from: Square | null,
  to: Square,
  captured: boolean
): string {
  const promoSuffix = intent.promotion ? `=${intent.promotion.toUpperCase()}` : '';
  const typeForSan = intent.promotion ? 'p' : (intent.pieceType || placedType);

  if (typeForSan === 'p') {
    if (captured) {
      const file = from?.[0] || intent.disambigFile || intent.from?.[0] || to[0];
      return `${file}x${to}${promoSuffix}`;
    }
    return `${to}${promoSuffix}`;
  }

  const pieceLetter = typeForSan.toUpperCase();
  const capChar = captured ? 'x' : '';
  return `${pieceLetter}${capChar}${to}${promoSuffix}`;
}

export function buildPgn(
  history: { color: Color; san: string }[],
  whiteName: string,
  blackName: string,
  result: GameResult | null
): string {
  const resultTag = !result
    ? '*'
    : result.winner === 'w'
      ? '1-0'
      : result.winner === 'b'
        ? '0-1'
        : '1/2-1/2';

  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    '[Event "Gambit Arena Match"]',
    `[Date "${today}"]`,
    `[White "${whiteName.replace(/"/g, '')}"]`,
    `[Black "${blackName.replace(/"/g, '')}"]`,
    `[Result "${resultTag}"]`,
  ];

  const movePairs: string[] = [];
  for (let i = 0; i < history.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const whiteSan = history[i]?.san || '';
    const blackSan = history[i + 1]?.san;
    if (blackSan) {
      movePairs.push(`${moveNum}. ${whiteSan} ${blackSan}`);
    } else {
      movePairs.push(`${moveNum}. ${whiteSan}`);
    }
  }

  return `${headers.join('\n')}\n\n${movePairs.join(' ')}${movePairs.length ? ' ' : ''}${resultTag}`;
}
