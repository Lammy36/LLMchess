import { BarChart3, Loader2, RefreshCw } from 'lucide-react';
import { faMagnifyingGlassChart } from '@fortawesome/free-solid-svg-icons';
import { useUiSkin } from '../context/UiSkinContext';
import type { MatchAnalysis, MoveRating, MoveRecord } from '../game/types';
import {
  formatEvalCp,
  MOVE_RATING_META,
  MOVE_RATING_ORDER,
} from '../utils/moveAnalysis';
import { FaIcon } from './FaIcon';
import { ModelLogoAvatar } from './ModelLogoAvatar';
import { MoveRatingBadge } from './MoveRatingBadge';

interface ReviewPanelProps {
  history: MoveRecord[];
  viewPly: number;
  whiteName: string;
  blackName: string;
  analysis: MatchAnalysis | null;
  analyzing: boolean;
  progress: { done: number; total: number };
  onAnalyze: () => void;
  onJumpToPly: (ply: number) => void;
}

const SUMMARY_ROWS: MoveRating[] = [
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

export function ReviewPanel({
  history,
  viewPly,
  whiteName,
  blackName,
  analysis,
  analyzing,
  progress,
  onAnalyze,
  onJumpToPly,
}: ReviewPanelProps) {
  const skin = useUiSkin();
  const isChessCom = skin === 'chesscom';
  const pct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  // Build SVG evaluation chart points (clamped to -8..+8 pawns for readability)
  const chartPoints = analysis
    ? analysis.moves.map((m, i) => {
        const clamped = Math.max(-800, Math.min(800, m.evalAfterCp));
        const x =
          analysis.moves.length === 1
            ? 50
            : (i / (analysis.moves.length - 1)) * 100;
        const y = 50 - (clamped / 800) * 44;
        return { x, y, ply: m.ply, cp: m.evalAfterCp, rating: m.rating };
      })
    : [];

  const polylinePath = chartPoints.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
  const areaPath =
    chartPoints.length > 0
      ? `M 0,50 L ${chartPoints.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' L ')} L 100,50 Z`
      : '';

  return (
    <div className="flex flex-col flex-1 min-h-0 anim-panel-enter">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-3 border-b border-[#383530] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isChessCom && (
            <div className="w-8 h-8 rounded-md bg-[#81b64c]/18 border border-[#81b64c]/30 flex items-center justify-center shrink-0 text-[#81b64c]">
              <FaIcon icon={faMagnifyingGlassChart} className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#f5f5f4] truncate">
              {isChessCom ? 'Game Review' : 'Match Review'}
            </h2>
            <p className="text-xs text-[#9c9891] truncate mt-0.5">
              {analysis
                ? `${analysis.moves.length} moves rated · ${analysis.usedStockfishApi ? 'Stockfish API' : 'Local heuristic'}`
                : 'Move ratings, accuracy, and performance Elo'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={history.length === 0 || analyzing}
          className="h-8 px-2.5 rounded-md chess-btn-primary text-xs font-bold flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          {analyzing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{pct}%</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{analysis ? 'Re-analyze' : 'Analyze'}</span>
            </>
          )}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-[200px] overflow-y-auto chess-scroll px-4 py-3.5 space-y-4">
        {analyzing && (
          <div className="p-3 rounded-lg bg-[#201e1b] border border-[#3a3732] space-y-2 anim-pop-in">
            <div className="flex items-center justify-between text-xs text-[#d4d1cb] font-semibold">
              <span>Evaluating positions…</span>
              <span className="font-mono tabular-nums text-[#a4cf77]">
                {progress.done}/{progress.total}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#302d28] overflow-hidden">
              <div
                className="h-full bg-[#81b64c] transition-[width] duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {!analysis && !analyzing && (
          <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-5 gap-3 text-[#918d86]">
            <BarChart3 className="w-9 h-9 opacity-45" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#d6d3cd]">
                {history.length === 0
                  ? 'Play a game to unlock match review.'
                  : 'Ready to analyze this match.'}
              </p>
              <p className="text-[11px] leading-relaxed">
                Rates every move from <span className="text-[#1bada6] font-semibold">Brilliant</span> to{' '}
                <span className="text-[#e0726f] font-semibold">Blunder</span> (with unconventional moves marked{' '}
                <span className="text-[#c084fc] font-semibold">Tricky</span>) and estimates player ratings.
              </p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onAnalyze}
                className="h-9 px-4 rounded-md chess-btn-primary text-xs font-extrabold whitespace-nowrap"
              >
                Analyze {history.length} Moves
              </button>
            )}
          </div>
        )}

        {analysis && (
          <>
            {/* Side-by-side Accuracy & Rating Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { side: 'White', name: whiteName, summary: analysis.white, isWhite: true },
                  { side: 'Black', name: blackName, summary: analysis.black, isWhite: false },
                ] as const
              ).map(({ side, name, summary, isWhite }) => (
                <div
                  key={side}
                  className="p-3 rounded-lg bg-[#201e1b] border border-[#383530] flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ModelLogoAvatar name={name} size="xs" />
                    <span
                      className={`w-2.5 h-2.5 rounded-sm shrink-0 border ${
                        isWhite
                          ? 'bg-[#f5f5f4] border-[#5f5b54]'
                          : 'bg-[#2c2a26] border-[#78746d]'
                      }`}
                    />
                    <span className="text-[11px] font-bold text-[#e5e3de] truncate">{name}</span>
                  </div>

                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#8f8b84]">Accuracy</div>
                      <div className="text-xl font-black font-mono tabular-nums text-white leading-tight">
                        {summary.accuracy.toFixed(1)}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-bold text-[#8f8b84]">Rating</div>
                      <div className="text-sm font-extrabold font-mono tabular-nums text-[#a4cf77]">
                        {summary.estimatedRating || '—'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Evaluation Sparkline */}
            {chartPoints.length > 0 && (
              <div className="p-3 rounded-lg bg-[#1c1a17] border border-[#34312d] space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#9c9891]">
                  <span className="font-semibold text-[#d6d3cd]">Advantage Graph</span>
                  <span className="font-mono text-[10px]">Click to jump</span>
                </div>
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="w-full h-20 rounded bg-[#141311] overflow-visible"
                >
                  <line x1="0" y1="50" x2="100" y2="50" stroke="#3c3934" strokeWidth="0.8" />
                  <path d={areaPath} fill="rgba(245, 245, 244, 0.16)" />
                  <polyline
                    fill="none"
                    stroke="#f5f5f4"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                    points={polylinePath}
                  />
                  {chartPoints.map((pt) => {
                    const isActive = viewPly === pt.ply;
                    const color =
                      pt.rating === 'tricky'
                        ? MOVE_RATING_META.tricky.bg
                        : pt.rating === 'blunder'
                          ? MOVE_RATING_META.blunder.bg
                          : isActive
                            ? '#81b64c'
                            : 'transparent';
                    return (
                      <circle
                        key={pt.ply}
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 3.4 : pt.rating === 'tricky' || pt.rating === 'blunder' ? 2.5 : 2.2}
                        fill={color}
                        className="cursor-pointer"
                        onClick={() => onJumpToPly(pt.ply)}
                      />
                    );
                  })}
                </svg>
              </div>
            )}

            {/* Breakdown Table */}
            <div className="rounded-lg bg-[#201e1b] border border-[#34312d] overflow-hidden">
              <div className="grid grid-cols-[1fr_48px_48px] px-3 py-2 bg-[#272522] border-b border-[#34312d] text-[10px] font-bold uppercase text-[#8f8b84]">
                <span>Move Rating</span>
                <span className="text-center">White</span>
                <span className="text-center">Black</span>
              </div>
              <div className="divide-y divide-[#2d2a26]">
                {SUMMARY_ROWS.filter((r) => MOVE_RATING_ORDER.includes(r)).map((rating) => {
                  const meta = MOVE_RATING_META[rating];
                  const wCount = analysis.white.counts[rating];
                  const bCount = analysis.black.counts[rating];
                  const highlight = rating === 'tricky' && (wCount > 0 || bCount > 0);
                  return (
                    <div
                      key={rating}
                      className={`grid grid-cols-[1fr_48px_48px] items-center px-3 py-1.5 text-xs ${
                        highlight ? 'bg-[#2a1d36]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MoveRatingBadge rating={rating} size="xs" />
                        <span
                          className={`font-semibold truncate ${
                            highlight ? 'text-[#d8b4fe]' : 'text-[#dedbd5]'
                          }`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <span
                        className={`text-center font-mono tabular-nums font-bold ${
                          wCount > 0 ? 'text-white' : 'text-[#6e6a64]'
                        }`}
                      >
                        {wCount}
                      </span>
                      <span
                        className={`text-center font-mono tabular-nums font-bold ${
                          bCount > 0 ? 'text-white' : 'text-[#6e6a64]'
                        }`}
                      >
                        {bCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rated Move Feed */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-[#e5e3de] px-0.5">Move-by-Move Ratings</h3>
              <div className="rounded-lg bg-[#1d1b18] border border-[#34312d] divide-y divide-[#2b2824] max-h-[260px] overflow-y-auto chess-scroll">
                {analysis.moves.map((m) => {
                  const moveNum = Math.ceil(m.ply / 2);
                  const active = viewPly === m.ply;
                  return (
                    <button
                      key={m.ply}
                      type="button"
                      onClick={() => onJumpToPly(m.ply)}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                        active ? 'bg-[#36332e]' : 'hover:bg-[#292723]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-mono tabular-nums text-[#8f8b84] w-7 shrink-0">
                          {moveNum}
                          {m.color === 'b' ? '…' : '.'}
                        </span>
                        <span className="text-xs font-mono font-bold text-white shrink-0">
                          {m.san}
                        </span>
                        <MoveRatingBadge rating={m.rating} showLabel />
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[#a6a29b] shrink-0">
                        {formatEvalCp(m.evalAfterCp)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
