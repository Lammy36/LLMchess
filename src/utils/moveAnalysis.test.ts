import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialPosition, toFen } from '../game/engine.ts';
import type { AnalyzedMove, MoveRecord } from '../game/types.ts';
import {
  analyzeSingleMove,
  buildSideSummary,
  classifyLegalMove,
  computeAccuracyFromAcpl,
  estimatePerformanceRating,
  evaluateBoardHeuristicCp,
  MOVE_RATING_META,
} from './moveAnalysis.ts';

test('computeAccuracyFromAcpl maps centipawn loss to sensible 0..100 percentages', () => {
  assert.equal(computeAccuracyFromAcpl(0), 100);
  assert.ok(computeAccuracyFromAcpl(15) > 50 && computeAccuracyFromAcpl(15) < 60);
  assert.ok(computeAccuracyFromAcpl(100) < 10);
  assert.equal(computeAccuracyFromAcpl(1000), 0);
});

test('estimatePerformanceRating scales with accuracy and handles empty games', () => {
  assert.equal(estimatePerformanceRating(95, 0, 0), 0);
  const high = estimatePerformanceRating(95, 0, 20);
  const low = estimatePerformanceRating(25, 0, 20);
  assert.ok(high > low);
  assert.ok(high <= 3000 && low >= 400);
});

test('classifyLegalMove assigns accurate Chess.com-style ratings', () => {
  assert.equal(
    classifyLegalMove({ cpLoss: 0, evalBeforeForMover: 50, evalAfterForMover: 1900, isEngineBest: true, san: 'Qh7#', isCapture: false }),
    'brilliant'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 0, evalBeforeForMover: -120, evalAfterForMover: 220, isEngineBest: true, san: 'Rxf7+', isCapture: true }),
    'brilliant'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 0, evalBeforeForMover: 10, evalAfterForMover: 160, isEngineBest: true, san: 'Nxd5', isCapture: true }),
    'great'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 5, evalBeforeForMover: 20, evalAfterForMover: 15, isEngineBest: false, san: 'e4', isCapture: false }),
    'best'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 22, evalBeforeForMover: 20, evalAfterForMover: -2, isEngineBest: false, san: 'Nf3', isCapture: false }),
    'excellent'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 50, evalBeforeForMover: 20, evalAfterForMover: -30, isEngineBest: false, san: 'd3', isCapture: false }),
    'good'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 90, evalBeforeForMover: 20, evalAfterForMover: -70, isEngineBest: false, san: 'h4', isCapture: false }),
    'inaccuracy'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 180, evalBeforeForMover: 20, evalAfterForMover: -160, isEngineBest: false, san: 'Ke2', isCapture: false }),
    'mistake'
  );
  assert.equal(
    classifyLegalMove({ cpLoss: 420, evalBeforeForMover: 20, evalAfterForMover: -400, isEngineBest: false, san: 'Qh5??', isCapture: false }),
    'blunder'
  );
});

test('evaluateBoardHeuristicCp scores starting board evenly and detects missing kings', () => {
  const initial = createInitialPosition();
  assert.equal(evaluateBoardHeuristicCp(initial.board), 0);

  const withoutBlackKing = initial.board.map((row) => row.map((cell) => (cell?.type === 'k' && cell.color === 'b' ? null : cell)));
  assert.equal(evaluateBoardHeuristicCp(withoutBlackKing), 2000);
});

test('buildSideSummary counts tricky moves separately without penalizing ACPL', () => {
  const moves: AnalyzedMove[] = [
    { ply: 1, color: 'w', san: 'e4', rating: 'best', evalBeforeCp: 20, evalAfterCp: 25, cpLoss: 0, bestUci: 'e2e4', wasStandardLegal: true },
    { ply: 2, color: 'b', san: 'Qe1+', rating: 'tricky', evalBeforeCp: 25, evalAfterCp: -300, cpLoss: 0, bestUci: null, wasStandardLegal: false },
    { ply: 3, color: 'w', san: 'Nf3', rating: 'inaccuracy', evalBeforeCp: -300, evalAfterCp: -380, cpLoss: 80, bestUci: 'd2d4', wasStandardLegal: true },
  ];

  const white = buildSideSummary(moves, 'w');
  assert.equal(white.moveCount, 2);
  assert.equal(white.counts.best, 1);
  assert.equal(white.counts.inaccuracy, 1);
  assert.equal(white.counts.tricky, 0);
  assert.equal(white.acpl, 40);

  const black = buildSideSummary(moves, 'b');
  assert.equal(black.moveCount, 1);
  assert.equal(black.counts.tricky, 1);
  assert.equal(black.acpl, 0);
  assert.equal(black.accuracy, 100);
});

test('analyzeSingleMove immediately classifies hallucinated moves as Tricky', async () => {
  const initial = createInitialPosition();
  const prevFen = toFen(initial);
  const move: MoveRecord = {
    ply: 1,
    color: 'w',
    san: 'Qd1xe8',
    from: 'd1',
    to: 'e8',
    fenAfter: prevFen,
    boardAfter: initial.board,
    lastMoveFrom: 'd1',
    lastMoveTo: 'e8',
    inCheck: false,
    wasStandardLegal: false,
  };

  const result = await analyzeSingleMove(prevFen, initial.board, move);
  assert.equal(result.rating, 'tricky');
  assert.equal(result.wasStandardLegal, false);
  assert.equal(result.cpLoss, 0);
  assert.equal(MOVE_RATING_META.tricky.label, 'Tricky');
});
