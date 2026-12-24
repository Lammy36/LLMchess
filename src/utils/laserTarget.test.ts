import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createInitialPosition, getPieceAt, parseFen } from '../game/engine.ts';
import {
  CURSED_BOT_META,
  countKings,
  healKingAndReplaceOpponentPieces,
  pickLaserTargetSquare,
  pickRandomReviveSquare,
  removePieceAtSquare,
  rollLevyBonusLaser,
} from './laserTarget.ts';

test('Cursed Levy targets least valuable non-king pieces first and NEVER lasers the King', () => {
  const pos = parseFen('4k3/8/8/3q4/2r5/1b6/2N5/4K3 b - - 0 1');
  const first = pickLaserTargetSquare(pos.board, 'b', 'levy');
  assert.equal(first?.piece.type, 'b');
  assert.equal(first?.square, 'b3');

  // Preview excludeSquares skips the first target and selects the next non-king target
  const previewSecond = pickLaserTargetSquare(pos.board, 'b', 'levy', { excludeSquares: ['b3'] });
  assert.equal(previewSecond?.piece.type, 'r');
  assert.equal(previewSecond?.square, 'c4');

  const afterB = removePieceAtSquare(pos, first!.square).nextPosition;
  const second = pickLaserTargetSquare(afterB.board, 'b', 'levy');
  assert.equal(second?.piece.type, 'r');
  assert.equal(second?.square, 'c4');

  const afterR = removePieceAtSquare(afterB, second!.square).nextPosition;
  const third = pickLaserTargetSquare(afterR.board, 'b', 'levy');
  assert.equal(third?.piece.type, 'q');
  assert.equal(third?.square, 'd5');

  const afterQ = removePieceAtSquare(afterR, third!.square).nextPosition;
  const fourth = pickLaserTargetSquare(afterQ.board, 'b', 'levy');
  assert.equal(fourth, null, 'Levy must never target the King');
});

test('Levy coin flip gives 50% chance for bonus laser', () => {
  assert.equal(rollLevyBonusLaser(() => 0.0), true);
  assert.equal(rollLevyBonusLaser(() => 0.499), true);
  assert.equal(rollLevyBonusLaser(() => 0.5), false);
  assert.equal(rollLevyBonusLaser(() => 0.99), false);
});

test('Cursed Levy starts with pawns before knights and bishops', () => {
  const pos = createInitialPosition();
  const target = pickLaserTargetSquare(pos.board, 'b', 'levy');
  assert.equal(target?.piece.type, 'p');
});

test('Cursed Mittens ONLY lasers the illegal piece and NEVER lasers the King', () => {
  const pos = parseFen('4k3/8/8/3q4/2r5/8/8/4K3 b - - 0 1');

  // Targets exact illegal piece on d5
  const illegalQueen = pickLaserTargetSquare(pos.board, 'b', 'mittens', { illegalSquare: 'd5' });
  assert.equal(illegalQueen?.square, 'd5');
  assert.equal(illegalQueen?.piece.type, 'q');

  // Targets exact illegal piece on c4 (not random)
  const illegalRook = pickLaserTargetSquare(pos.board, 'b', 'mittens', { illegalSquare: 'c4' });
  assert.equal(illegalRook?.square, 'c4');
  assert.equal(illegalRook?.piece.type, 'r');

  // Refuses to laser the King even if the illegal move was made with the King
  const illegalKing = pickLaserTargetSquare(pos.board, 'b', 'mittens', { illegalSquare: 'e8' });
  assert.equal(illegalKing, null);

  // Refuses to pick a random piece when illegalSquare is missing or empty
  assert.equal(pickLaserTargetSquare(pos.board, 'b', 'mittens'), null);
  assert.equal(pickLaserTargetSquare(pos.board, 'b', 'mittens', { illegalSquare: 'a5' }), null);

  // Preview fallback may select a non-king piece so preview fires
  const preview = pickLaserTargetSquare(pos.board, 'b', 'mittens', { previewFallback: true, rng: () => 0.1 });
  assert.ok(preview);
  assert.notEqual(preview.piece.type, 'k');
});

test('Stockfish persona never targets pieces for lasers', () => {
  const pos = createInitialPosition();
  assert.equal(pickLaserTargetSquare(pos.board, 'b', 'stockfish', { illegalSquare: 'e7' }), null);
});

test('removePieceAtSquare clears castling rights when rook or king is vaporized', () => {
  const pos = createInitialPosition();
  const afterH8 = removePieceAtSquare(pos, 'h8');
  assert.equal(afterH8.removedPiece?.type, 'r');
  assert.equal(afterH8.nextPosition.castling.bK, false);
  assert.equal(afterH8.nextPosition.castling.bQ, true);

  const afterE8 = removePieceAtSquare(afterH8.nextPosition, 'e8');
  assert.equal(afterE8.removedPiece?.type, 'k');
  assert.equal(afterE8.nextPosition.castling.bK, false);
  assert.equal(afterE8.nextPosition.castling.bQ, false);
});

test('bot Elo display labels and authentic avatar assets match', () => {
  assert.equal(CURSED_BOT_META.levy.elo, 2500);
  assert.equal(CURSED_BOT_META.levy.displayName, 'Levy (2500)');
  assert.equal(CURSED_BOT_META.mittens.elo, 1);
  assert.equal(CURSED_BOT_META.mittens.displayName, 'Mittens (1)');

  for (const meta of Object.values(CURSED_BOT_META)) {
    for (const rel of [meta.normalAvatar, meta.cursedAvatar]) {
      const abs = path.resolve(process.cwd(), 'public', rel.replace(/^\/+/, ''));
      assert.equal(fs.existsSync(abs), true, `Missing avatar asset: ${abs}`);
    }
  }
});

test('healKingAndReplaceOpponentPieces resurrects king on random square and replaces opponent pieces with kings', () => {
  const pos = parseFen('r3k3/8/8/8/8/8/8/4q3 w - - 0 1');
  const randomSq = pickRandomReviveSquare(pos.board, 'w', () => 0.42);
  assert.equal(getPieceAt(pos.board, randomSq), null);

  const { nextPosition, opponentPiecesTransformed } = healKingAndReplaceOpponentPieces(pos, randomSq, 'w');
  assert.deepEqual(getPieceAt(nextPosition.board, randomSq), { color: 'w', type: 'k' });
  assert.equal(countKings(nextPosition.board, 'w'), 1);

  let blackPieces = 0;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const piece = nextPosition.board[r][c];
      if (piece && piece.color === 'b') {
        blackPieces += 1;
        assert.equal(piece.type, 'k', `Expected Black piece at ${r},${c} to be transformed to King`);
      }
    }
  }
  assert.equal(blackPieces, 3);
  assert.equal(opponentPiecesTransformed, 2);
  assert.equal(countKings(nextPosition.board, 'b'), 3);
});
