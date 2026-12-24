import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_FEN,
  applyLegalMove,
  buildPgn,
  createInitialPosition,
  evaluateGameResult,
  executeMoveFromIntent,
  generateLegalMoves,
  getPieceAt,
  parseFen,
  parseMoveIntent,
  toFen,
} from './engine';
import {
  classifyProviderError,
  isBlockedHostname,
  modelLikelySupportsEffort,
  normalizeBaseUrl,
  normalizeMaxOutputTokens,
  validateBaseUrl,
  validateMaxOutputTokens,
} from './validation';

test('initial position FEN roundtrip and 20 opening moves', () => {
  const pos = createInitialPosition();
  assert.equal(toFen(pos), INITIAL_FEN);
  const moves = generateLegalMoves(pos);
  assert.equal(moves.length, 20);
});

test('Fool\'s Mate triggers checkmate', () => {
  let pos = createInitialPosition();
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) {
    const move = generateLegalMoves(pos).find((m) => m.san === san || m.san === san.replace('#', ''));
    assert.ok(move, `Expected legal move ${san}`);
    pos = applyLegalMove(pos, move);
  }
  const result = evaluateGameResult(pos);
  assert.ok(result);
  assert.equal(result.status, 'checkmate');
  assert.equal(result.winner, 'b');
});

test('en passant capture works correctly', () => {
  let pos = parseFen('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2');
  const ep = generateLegalMoves(pos).find((m) => m.from === 'e5' && m.to === 'd6');
  assert.ok(ep);
  assert.equal(ep.isEnPassant, true);
  pos = applyLegalMove(pos, ep);
  assert.equal(getPieceAt(pos.board, 'd5'), null);
  assert.deepEqual(getPieceAt(pos.board, 'd6'), { color: 'w', type: 'p' });
});

test('stalemate is detected', () => {
  const pos = parseFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const result = evaluateGameResult(pos);
  assert.ok(result);
  assert.equal(result.status, 'stalemate');
  assert.equal(result.winner, null);
});

test('parseMoveIntent extracts moves from reasoning tags, prose, and UCI', () => {
  const withThink = parseMoveIntent('<think>Checking center control. Maybe e5 or Nf6.</think>\n`Nf6`');
  assert.ok(withThink);
  assert.equal(withThink.pieceType, 'n');
  assert.equal(withThink.to, 'f6');

  const prose = parseMoveIntent('I think the strongest reply here is O-O-O.');
  assert.ok(prose);
  assert.equal(prose.kind, 'castle_q');

  const uci = parseMoveIntent('e7e5');
  assert.ok(uci);
  assert.equal(uci.from, 'e7');
  assert.equal(uci.to, 'e5');

  const promo = parseMoveIntent('a7a8q');
  assert.ok(promo);
  assert.equal(promo.from, 'a7');
  assert.equal(promo.to, 'a8');
  assert.equal(promo.promotion, 'q');
});

test('executeMoveFromIntent performs normal legal moves', () => {
  const pos = parseFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  const intent = parseMoveIntent('e5')!;
  const exec = executeMoveFromIntent(pos, intent);
  assert.equal(exec.wasStandardLegal, true);
  assert.equal(exec.from, 'e7');
  assert.equal(exec.to, 'e5');
  assert.equal(getPieceAt(exec.nextPosition.board, 'e7'), null);
  assert.deepEqual(getPieceAt(exec.nextPosition.board, 'e5'), { color: 'b', type: 'p' });
});

test('right starting piece with invalid destination teleports cleanly', () => {
  // Black rook on a8 is blocked by pawn on a7, yet LLM outputs a8a4
  const pos = parseFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  const intent = parseMoveIntent('a8a4')!;
  const exec = executeMoveFromIntent(pos, intent);
  assert.equal(exec.wasStandardLegal, false);
  assert.equal(exec.from, 'a8');
  assert.equal(exec.to, 'a4');
  assert.equal(getPieceAt(exec.nextPosition.board, 'a8'), null);
  assert.deepEqual(getPieceAt(exec.nextPosition.board, 'a4'), { color: 'b', type: 'r' });
  // Blocking pawn on a7 stays untouched
  assert.deepEqual(getPieceAt(exec.nextPosition.board, 'a7'), { color: 'b', type: 'p' });
});

test('SAN move with own piece blocked still teleports that piece', () => {
  const pos = parseFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  const intent = parseMoveIntent('Qxd4')!;
  const exec = executeMoveFromIntent(pos, intent);
  assert.equal(exec.wasStandardLegal, false);
  assert.equal(exec.from, 'd8');
  assert.equal(exec.to, 'd4');
  assert.equal(getPieceAt(exec.nextPosition.board, 'd8'), null);
  assert.deepEqual(getPieceAt(exec.nextPosition.board, 'd4'), { color: 'b', type: 'q' });
});

test('missing piece type in SAN converts enemy piece if present, or summons if neither side has one', () => {
  // Black has no Queen left, White still has Queen on d1 -> converts White's Queen to Black and moves it to f4
  const posWithEnemyQ = parseFen('rnb1kbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  const execConvert = executeMoveFromIntent(posWithEnemyQ, parseMoveIntent('Qxf4')!);
  assert.equal(execConvert.wasStandardLegal, false);
  assert.equal(execConvert.from, 'd1');
  assert.equal(execConvert.to, 'f4');
  assert.equal(getPieceAt(execConvert.nextPosition.board, 'd1'), null);
  assert.deepEqual(getPieceAt(execConvert.nextPosition.board, 'f4'), { color: 'b', type: 'q' });

  // Neither side has a Queen -> summons a Black Queen onto f4 out of thin air
  const posNoQueens = parseFen('rnb1kbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 0 1');
  const execSummon = executeMoveFromIntent(posNoQueens, parseMoveIntent('Qxf4')!);
  assert.equal(execSummon.wasStandardLegal, false);
  assert.equal(execSummon.from, null);
  assert.equal(execSummon.to, 'f4');
  assert.deepEqual(getPieceAt(execSummon.nextPosition.board, 'f4'), { color: 'b', type: 'q' });
});

test('UCI with enemy or empty starting square converts, flips in place, morphs, or summons unrestricted', () => {
  // e4 holds a White pawn; Black outputs e4e5 -> converts White pawn to Black and moves it to e5
  const pos = parseFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  const execConvert = executeMoveFromIntent(pos, parseMoveIntent('e4e5')!);
  assert.equal(execConvert.wasStandardLegal, false);
  assert.equal(execConvert.from, 'e4');
  assert.equal(getPieceAt(execConvert.nextPosition.board, 'e4'), null);
  assert.deepEqual(getPieceAt(execConvert.nextPosition.board, 'e5'), { color: 'b', type: 'p' });

  // Same square e4e4 flips White's pawn to Black in place
  const execFlip = executeMoveFromIntent(pos, parseMoveIntent('e4e4')!);
  assert.equal(execFlip.wasStandardLegal, false);
  assert.deepEqual(getPieceAt(execFlip.nextPosition.board, 'e4'), { color: 'b', type: 'p' });

  // Long algebraic with different piece type morphs and converts: Black outputs Qe4-f6
  const execMorph = executeMoveFromIntent(pos, parseMoveIntent('Qe4-f6')!);
  assert.equal(getPieceAt(execMorph.nextPosition.board, 'e4'), null);
  assert.deepEqual(getPieceAt(execMorph.nextPosition.board, 'f6'), { color: 'b', type: 'q' });

  // Empty starting square e5 -> e3 summons a Black pawn onto e3
  const execEmpty = executeMoveFromIntent(pos, parseMoveIntent('e5e3')!);
  assert.equal(execEmpty.from, null);
  assert.deepEqual(getPieceAt(execEmpty.nextPosition.board, 'e3'), { color: 'b', type: 'p' });
});

test('illegal castling still moves king and rook', () => {
  const pos = parseFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  const intent = parseMoveIntent('O-O')!;
  const exec = executeMoveFromIntent(pos, intent);
  assert.equal(exec.isCastling, true);
  assert.deepEqual(getPieceAt(exec.nextPosition.board, 'g8'), { color: 'b', type: 'k' });
  assert.deepEqual(getPieceAt(exec.nextPosition.board, 'f8'), { color: 'b', type: 'r' });
});

test('non-standard castling works on arbitrary ranks, Chess960 layouts, UCI leaps, and vertical castling', () => {
  // Displaced king & rook on rank 5 with no castling rights and blockers
  const midRankPos = parseFen('8/8/8/2k1n2r/8/8/8/4K3 b - - 0 1');
  const castleMid = executeMoveFromIntent(midRankPos, parseMoveIntent('short castle')!);
  assert.equal(castleMid.isCastling, true);
  assert.equal(castleMid.wasStandardLegal, false);
  assert.equal(getPieceAt(castleMid.nextPosition.board, 'c5'), null);
  assert.equal(getPieceAt(castleMid.nextPosition.board, 'h5'), null);
  assert.deepEqual(getPieceAt(castleMid.nextPosition.board, 'e5'), { color: 'b', type: 'k' });
  assert.deepEqual(getPieceAt(castleMid.nextPosition.board, 'd5'), { color: 'b', type: 'r' });

  // Chess960 king-onto-rook notation (Ke8-h8)
  const chess960Pos = parseFen('4k2r/8/8/8/8/8/8/4K3 b - - 0 1');
  const castle960 = executeMoveFromIntent(chess960Pos, parseMoveIntent('Ke8-h8')!);
  assert.equal(castle960.isCastling, true);
  assert.deepEqual(getPieceAt(castle960.nextPosition.board, 'g8'), { color: 'b', type: 'k' });
  assert.deepEqual(getPieceAt(castle960.nextPosition.board, 'f8'), { color: 'b', type: 'r' });

  // Explicit UCI 2-square castling leap (e8c8) when castling rights are gone
  const uciCastle = executeMoveFromIntent(parseFen('r3k3/8/8/8/8/8/8/4K3 b - - 0 1'), parseMoveIntent('e8c8')!);
  assert.equal(uciCastle.isCastling, true);
  assert.deepEqual(getPieceAt(uciCastle.nextPosition.board, 'c8'), { color: 'b', type: 'k' });
  assert.deepEqual(getPieceAt(uciCastle.nextPosition.board, 'd8'), { color: 'b', type: 'r' });

  // Vertical castling (e8e1 when Black has king on e8 and rook on e1)
  const verticalPos = parseFen('4k3/8/8/8/8/8/8/K3r3 b - - 0 1');
  const verticalCastle = executeMoveFromIntent(verticalPos, parseMoveIntent('e8e1')!);
  assert.equal(verticalCastle.isCastling, true);
  assert.deepEqual(getPieceAt(verticalCastle.nextPosition.board, 'e6'), { color: 'b', type: 'k' });
  assert.deepEqual(getPieceAt(verticalCastle.nextPosition.board, 'e7'), { color: 'b', type: 'r' });
});

test('forced en passant captures adjacent enemy pawns even without e.p. target or on arbitrary ranks', () => {
  // No enPassant square in FEN, yet Black plays "exd3 e.p."
  const posNoEp = parseFen('4k3/8/8/8/3Pp3/8/8/4K3 b - - 0 1');
  const intentEp = parseMoveIntent('exd3 e.p.')!;
  assert.equal(intentEp.isEnPassant, true);
  const execEp = executeMoveFromIntent(posNoEp, intentEp);
  assert.equal(execEp.wasStandardLegal, false);
  assert.equal(execEp.from, 'e4');
  assert.equal(execEp.to, 'd3');
  assert.deepEqual(execEp.captured, { color: 'w', type: 'p' });
  assert.equal(getPieceAt(execEp.nextPosition.board, 'd4'), null);
  assert.deepEqual(getPieceAt(execEp.nextPosition.board, 'd3'), { color: 'b', type: 'p' });

  // Compact "cxd3ep" or plain diagonal "c4d3" when White pawn sits on d4 (not on 2-square jump)
  const posArbitraryRank = parseFen('4k3/8/8/8/2pP4/8/8/4K3 b - - 0 1');
  const execCompact = executeMoveFromIntent(posArbitraryRank, parseMoveIntent('cxd3ep')!);
  assert.deepEqual(execCompact.captured, { color: 'w', type: 'p' });
  assert.equal(getPieceAt(execCompact.nextPosition.board, 'd4'), null);
  assert.deepEqual(getPieceAt(execCompact.nextPosition.board, 'd3'), { color: 'b', type: 'p' });

  // Non-standard 6th/3rd rank forced en passant: Black pawn on e6 captures White pawn on d6 -> d5
  const posHighRank = parseFen('4k3/8/3Pp3/8/8/8/8/4K3 b - - 0 1');
  const execHigh = executeMoveFromIntent(posHighRank, parseMoveIntent('e6d5')!);
  assert.deepEqual(execHigh.captured, { color: 'w', type: 'p' });
  assert.equal(getPieceAt(execHigh.nextPosition.board, 'd6'), null);
  assert.deepEqual(getPieceAt(execHigh.nextPosition.board, 'd5'), { color: 'b', type: 'p' });
});

test('capturing opponent king ends the game cleanly', () => {
  const pos = parseFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1');
  const intent = parseMoveIntent('Qxe1')!;
  const exec = executeMoveFromIntent(pos, intent);
  const result = evaluateGameResult(exec.nextPosition);
  assert.ok(result);
  assert.equal(result.status, 'king_captured');
  assert.equal(result.winner, 'b');
});

test('buildPgn formats headers and move pairs', () => {
  const pgn = buildPgn(
    [
      { color: 'w', san: 'e4' },
      { color: 'b', san: 'e5' },
      { color: 'w', san: 'Nf3' },
    ],
    'You',
    'gpt-4o',
    null
  );
  assert.ok(pgn.includes('[White "You"]'));
  assert.ok(pgn.includes('[Black "gpt-4o"]'));
  assert.ok(pgn.includes('1. e4 e5 2. Nf3 *'));
});

test('URL validation and SSRF host blocking work cleanly', () => {
  assert.equal(normalizeBaseUrl('https://api.openai.com/v1/chat/completions/'), 'https://api.openai.com/v1');
  assert.equal(normalizeBaseUrl('https://api.openai.com/v1/models'), 'https://api.openai.com/v1');

  assert.equal(validateBaseUrl('https://api.openai.com/v1').ok, true);
  assert.equal(validateBaseUrl('http://localhost:11434/v1').ok, false);
  assert.equal(validateBaseUrl('http://127.0.0.1:8000/v1').ok, false);
  assert.equal(validateBaseUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateBaseUrl('http://192.168.1.1/v1').ok, false);
  assert.equal(validateBaseUrl('ftp://api.openai.com/v1').ok, false);
  assert.equal(isBlockedHostname('10.0.0.1'), true);
  assert.equal(isBlockedHostname('openrouter.ai'), false);
});

test('error classification and reasoning model detection', () => {
  assert.equal(classifyProviderError(401).code, 'auth');
  assert.equal(classifyProviderError(403).code, 'forbidden');
  assert.equal(classifyProviderError(404).code, 'not_found');
  assert.equal(classifyProviderError(429).code, 'rate_limit');
  assert.equal(classifyProviderError(500).code, 'server');
  assert.equal(modelLikelySupportsEffort('o3-mini'), true);
  assert.equal(modelLikelySupportsEffort('gpt-4o'), false);
});

test('max output tokens validation and normalization', () => {
  assert.deepEqual(validateMaxOutputTokens(null), { ok: true, value: null });
  assert.deepEqual(validateMaxOutputTokens(undefined), { ok: true, value: null });
  assert.deepEqual(validateMaxOutputTokens(''), { ok: true, value: null });
  assert.deepEqual(validateMaxOutputTokens(1024), { ok: true, value: 1024 });
  assert.deepEqual(validateMaxOutputTokens('4096'), { ok: true, value: 4096 });
  assert.equal(validateMaxOutputTokens(8).ok, false);
  assert.equal(validateMaxOutputTokens(200_000).ok, false);
  assert.equal(validateMaxOutputTokens(12.5).ok, false);
  assert.equal(validateMaxOutputTokens('abc').ok, false);
  assert.equal(normalizeMaxOutputTokens(256), 256);
  assert.equal(normalizeMaxOutputTokens(5), null);
  assert.equal(normalizeMaxOutputTokens('invalid'), null);
});
