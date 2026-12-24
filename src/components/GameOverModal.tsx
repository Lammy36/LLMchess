import { BarChart3, Crown, Handshake, RotateCcw } from 'lucide-react';
import type { Color, GameResult } from '../game/types';

interface GameOverModalProps {
  result: GameResult;
  playerColor: Color;
  moveCount: number;
  opponentName: string;
  onPlayAgain: () => void;
  onReviewBoard: () => void;
  onAnalyzeMatch: () => void;
}

export function GameOverModal({
  result,
  playerColor,
  moveCount,
  opponentName,
  onPlayAgain,
  onReviewBoard,
  onAnalyzeMatch,
}: GameOverModalProps) {
  const playerWon = result.winner === playerColor;
  const isDraw = result.winner === null;
  const headline = isDraw ? 'Game Drawn' : playerWon ? 'You Won' : 'You Lost';
  const fullMoves = Math.ceil(moveCount / 2);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 anim-backdrop-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-over-title"
    >
      <div className="w-full max-w-[340px] rounded-xl bg-[#262421] border border-[#4a4640] shadow-[0_24px_60px_rgba(0,0,0,0.7)] overflow-hidden anim-pop-in">
        <div
          className={`px-6 pt-6 pb-5 text-center border-b border-[#383530] ${
            isDraw ? 'bg-[#302e2b]' : playerWon ? 'bg-[#2b3820]' : 'bg-[#372624]'
          }`}
        >
          <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-black/25 flex items-center justify-center anim-trophy-pop">
            {isDraw ? (
              <Handshake className="w-6 h-6 text-[#d6d3cd]" />
            ) : (
              <Crown className={`w-6 h-6 ${playerWon ? 'text-[#9fd26b]' : 'text-[#e88985]'}`} />
            )}
          </div>
          <h2 id="game-over-title" className="text-2xl font-extrabold tracking-tight text-white">
            {headline}
          </h2>
          <p className="mt-1 text-sm text-[#c6c3bd]">by {result.reason.toLowerCase()}</p>
        </div>

        <div className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="py-2.5 px-3 rounded-md bg-[#1f1d1a]">
              <div className="text-[11px] text-[#9c9891]">Moves</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-white">
                {fullMoves}
              </div>
            </div>
            <div className="py-2.5 px-3 rounded-md bg-[#1f1d1a]">
              <div className="text-[11px] text-[#9c9891]">Opponent</div>
              <div className="mt-0.5 text-xs font-semibold font-mono text-[#e5e3de] truncate leading-6">
                {opponentName}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onAnalyzeMatch}
            className="w-full h-11 rounded-md chess-btn-primary font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4 stroke-[2.5]" />
            Analyze Moves &amp; Ratings
          </button>

          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="w-full h-9 rounded-md chess-btn-secondary text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Play Again
          </button>

          <button
            type="button"
            onClick={onReviewBoard}
            className="w-full h-9 rounded-md chess-btn-secondary text-xs font-semibold whitespace-nowrap"
          >
            Review Board
          </button>
        </div>
      </div>
    </div>
  );
}
