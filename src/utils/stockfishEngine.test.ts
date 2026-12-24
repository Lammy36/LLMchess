import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialPosition, generateLegalMoves, parseFen } from '../game/engine';
import {
  findLegalMoveForUci,
  getStockfishPreset,
  parseUciMove,
  pickFallbackLegalMove,
} from './stockfishEngine';

test('parseUciMove parses standard and promotion UCI moves and ignores empty sentinels', () => {
  assert.deepEqual(parseUciMove('e2e4'), { from: 'e2', to: 'e4', promotion: undefined });
  assert.deepEqual(parseUciMove('a7a8q'), { from: 'a7', to: 'a8', promotion: 'q' });
  assert.equal(parseUciMove('(none)'), null);
  assert.equal(parseUciMove('0000'), null);
  assert.equal(parseUciMove('invalid'), null);
});

test('findLegalMoveForUci matches legal moves and promotions accurately', () => {
  const pos = createInitialPosition();
  const legal = generateLegalMoves(pos);
  const e4 = findLegalMoveForUci(legal, 'e2e4');
  assert.ok(e4);
  assert.equal(e4.san, 'e4');
  assert.equal(findLegalMoveForUci(legal, 'e2e5'), null);

  const promoPos = parseFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  const promoMoves = generateLegalMoves(promoPos);
  const underPromo = findLegalMoveForUci(promoMoves, 'a7a8n');
  assert.ok(underPromo);
  assert.equal(underPromo.promotion, 'n');
});

test('pickFallbackLegalMove prefers checkmate, king captures, and high-value captures', () => {
  const capPos = parseFen('4k3/8/8/4q3/4R3/8/8/4K3 w - - 0 1');
  const capChoice = pickFallbackLegalMove(generateLegalMoves(capPos));
  assert.ok(capChoice);
  assert.equal(capChoice.to, 'e5');
  assert.equal(capChoice.captured?.type, 'q');

  const matePos = parseFen('6k1/5Q2/6K1/8/8/8/8/8 w - - 0 1');
  const mateChoice = pickFallbackLegalMove(generateLegalMoves(matePos));
  assert.ok(mateChoice);
  assert.ok(mateChoice.san.endsWith('#'));
});

test('getStockfishPreset returns valid configured presets', () => {
  assert.equal(getStockfishPreset('club').skillLevel, 5);
  assert.equal(getStockfishPreset('max').skillLevel, 20);
});
