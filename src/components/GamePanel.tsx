import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BrainCircuit,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Flag,
  KeyRound,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Repeat2,
  Sparkles,
  Undo2,
  Zap,
} from 'lucide-react';
import type {
  ApiErrorState,
  Color,
  GameResult,
  HelperPersona,
  MoveRating,
  MoveRecord,
  PieceType,
  ReasoningEffort,
  StockfishMode,
  StockfishStrengthId,
} from '../game/types';
import { EFFORT_OPTIONS } from '../game/validation';
import { CURSED_BOT_META } from '../utils/laserTarget';
import { STOCKFISH_PRESETS } from '../utils/stockfishEngine';
import { ChessPiece } from './ChessPiece';
import { MoveRatingBadge } from './MoveRatingBadge';

interface GamePanelProps {
  history: MoveRecord[];
  viewPly: number;
  onJumpToPly: (ply: number) => void;
  turn: Color;
  playerColor: Color;
  gameStarted: boolean;
  gameResult: GameResult | null;
  thinking: boolean;
  apiConnected: boolean;
  modelId: string;
  effort: ReasoningEffort;
  runtimeError: ApiErrorState | null;
  copiedPgn: boolean;
  onStartOrNewGame: () => void;
  onOpenApiTab: () => void;
  onOpenThoughtsForPly: (ply: number) => void;
  onRetryMove: () => void;
  onUndo: () => void;
  onFlipBoard: () => void;
  onResign: () => void;
  onCopyPgn: () => void;
  stockfishEnabled: boolean;
  stockfishStrength: StockfishStrengthId;
  stockfishMode: StockfishMode;
  stockfishThinking: boolean;
  helperPersona: HelperPersona;
  onToggleStockfish: () => void;
  onChangeStockfishStrength: (strength: StockfishStrengthId) => void;
  onChangeStockfishMode: (mode: StockfishMode) => void;
  onChangeHelperPersona: (persona: HelperPersona) => void;
  onPreviewLaser: (persona: Exclude<HelperPersona, 'stockfish'>) => void;
  onPreviewLaserHeal?: (persona: Exclude<HelperPersona, 'stockfish'>) => void;
  moveRatings?: Record<number, MoveRating>;
  onOpenReview?: () => void;
}

const FIGURINE_PIECE_MAP: Record<string, PieceType> = {
  K: 'k',
  Q: 'q',
  R: 'r',
  B: 'b',
  N: 'n',
};

function renderFigurineSan(san: string, color: Color) {
  if (!san || san.startsWith('O-O') || san.startsWith('0-0')) return san;
  const first = san[0];
  const pieceType = FIGURINE_PIECE_MAP[first];
  if (!pieceType) return san;
  const rest = san.slice(1);
  return (
    <span className="inline-flex items-center gap-0.5 align-middle">
      <ChessPiece
        color={color}
        type={pieceType}
        figurine
        className="w-[15px] h-[15px] shrink-0 -mt-px"
      />
      <span>{rest}</span>
    </span>
  );
}

export function GamePanel({
  history,
  viewPly,
  onJumpToPly,
  turn,
  playerColor,
  gameStarted,
  gameResult,
  thinking,
  apiConnected,
  modelId,
  effort,
  runtimeError,
  copiedPgn,
  onStartOrNewGame,
  onOpenApiTab,
  onOpenThoughtsForPly,
  onRetryMove,
  onUndo,
  onFlipBoard,
  onResign,
  onCopyPgn,
  stockfishEnabled,
  stockfishStrength,
  stockfishMode,
  stockfishThinking,
  helperPersona,
  onToggleStockfish,
  onChangeStockfishStrength,
  onChangeStockfishMode,
  onChangeHelperPersona,
  onPreviewLaser,
  onPreviewLaserHeal,
  moveRatings = {},
  onOpenReview,
}: GamePanelProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [showBotOptions, setShowBotOptions] = useState(false);
  const activeCursedMeta = helperPersona === 'stockfish' ? null : CURSED_BOT_META[helperPersona];
  const activeBotName = activeCursedMeta ? activeCursedMeta.displayName : 'Stockfish';

  useEffect(() => {
    if (viewPly === history.length && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [history.length, viewPly]);

  const movePairs: { moveNumber: number; white?: MoveRecord; black?: MoveRecord }[] = [];
  for (let i = 0; i < history.length; i += 2) {
    movePairs.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: history[i],
      black: history[i + 1],
    });
  }

  const effortLabel = EFFORT_OPTIONS.find((e) => e.id === effort)?.label || 'Auto';
  const statusText = gameResult
    ? gameResult.winner === null
      ? `Draw · ${gameResult.reason}`
      : gameResult.winner === playerColor
        ? `${stockfishEnabled ? activeBotName : 'You'} won · ${gameResult.reason}`
        : `Opponent won · ${gameResult.reason}`
    : !gameStarted
      ? 'Ready to play'
      : thinking
        ? 'Opponent is thinking…'
        : stockfishThinking
          ? `${activeBotName} is thinking…`
          : turn === playerColor
            ? stockfishEnabled
              ? `${activeBotName} turn`
              : 'Your turn'
            : "Opponent's turn";

  const canPlay = !gameResult && gameStarted;
  const atStart = viewPly <= 0;
  const atEnd = viewPly >= history.length;

  return (
    <div className="flex flex-col flex-1 min-h-0 anim-panel-enter">
      {/* Match summary */}
      <div className="px-4 pt-3.5 pb-3 border-b border-[#383530]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#f5f5f4] truncate">{statusText}</h2>
          {viewPly < history.length && (
            <button
              type="button"
              onClick={() => onJumpToPly(history.length)}
              className="text-xs font-semibold text-[#9fd26b] hover:underline whitespace-nowrap shrink-0"
            >
              Live
            </button>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#a6a29b]">
          <span className="truncate">
            {apiConnected && modelId ? (
              <>
                <span className="text-[#dedbd5] font-medium font-mono">{modelId}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{effortLabel}</span>
              </>
            ) : (
              'No API key connected'
            )}
          </span>
          <button
            type="button"
            onClick={onOpenApiTab}
            className="text-xs font-semibold text-[#c9c6bf] hover:text-white underline-offset-2 hover:underline whitespace-nowrap shrink-0"
          >
            {apiConnected ? 'Change' : 'Set up'}
          </button>
        </div>

        {/* Stockfish Auto-Play control */}
        <div className="mt-2.5 pt-2.5 border-t border-[#322f2b] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#dedbd5]">
              {activeCursedMeta ? (
                <img
                  src={activeCursedMeta.normalAvatar}
                  alt=""
                  aria-hidden="true"
                  className="w-4 h-4 rounded-[3px] object-cover shrink-0 bg-[#1c1a17]"
                />
              ) : (
                <Cpu className={`w-3.5 h-3.5 ${stockfishEnabled ? 'text-[#81b64c]' : 'text-[#8f8b84]'}`} />
              )}
              {activeCursedMeta ? `${activeCursedMeta.displayName} plays for you` : 'Stockfish plays for you'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="More options"
                aria-expanded={showBotOptions}
                title="More bot options"
                onClick={() => setShowBotOptions((v) => !v)}
                className={`w-6 h-5 rounded flex items-center justify-center border transition-colors ${
                  showBotOptions
                    ? 'bg-[#3d3a35] border-[#5b564f] text-white'
                    : 'bg-[#1d1b18] border-[#34312d] text-[#a6a29b] hover:text-white hover:border-[#4e4a43]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={stockfishEnabled}
                aria-label="Let bot play for you"
                onClick={onToggleStockfish}
                className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                  stockfishEnabled ? 'bg-[#81b64c]' : 'bg-[#3d3a35]'
                }`}
              >
                <span
                  className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform duration-150 ${
                    stockfishEnabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
          </div>

          {showBotOptions && (
            <div className="p-1.5 rounded-md bg-[#1a1815] border border-[#34312d] space-y-1.5 anim-row-enter">
              <div
                role="group"
                aria-label="Bot persona"
                className="grid grid-cols-3 gap-1"
              >
                <button
                  type="button"
                  aria-pressed={helperPersona === 'stockfish'}
                  onClick={() => onChangeHelperPersona('stockfish')}
                  className={`p-1.5 rounded border flex flex-col items-center gap-1 transition-all ${
                    helperPersona === 'stockfish'
                      ? 'bg-[#313829] border-[#81b64c] text-white'
                      : 'bg-[#1b1917] border-[#34312d] text-[#a39f98] hover:border-[#4e4a43] hover:text-white'
                  }`}
                >
                  <div className="w-7 h-7 rounded-[4px] bg-[#2a2723] flex items-center justify-center">
                    <Cpu className="w-3.5 h-3.5 text-[#9fd26b]" />
                  </div>
                  <span className="text-[10px] font-bold truncate w-full text-center">
                    Stockfish
                  </span>
                </button>

                {(['levy', 'mittens'] as const).map((id) => {
                  const meta = CURSED_BOT_META[id];
                  const active = helperPersona === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeHelperPersona(id)}
                      className={`p-1.5 rounded border flex flex-col items-center gap-1 transition-all ${
                        active
                          ? 'bg-[#361b1b] border-red-500 text-white shadow-[0_0_10px_rgba(239,68,68,0.28)]'
                          : 'bg-[#1b1917] border-[#34312d] text-[#a39f98] hover:border-[#4e4a43] hover:text-white'
                      }`}
                    >
                      <img
                        src={active ? meta.cursedAvatar : meta.normalAvatar}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className={`w-7 h-7 rounded-[4px] object-cover bg-[#2a2723] ${
                          active
                            ? id === 'mittens'
                              ? 'mittens-cursed-filter'
                              : 'levy-cursed-filter'
                            : ''
                        }`}
                      />
                      <span className="text-[10px] font-bold truncate w-full text-center">
                        {meta.displayName}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeCursedMeta && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPreviewLaser(activeCursedMeta.id)}
                    className="h-7 px-2 rounded bg-red-600/90 hover:bg-red-500 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                  >
                    <Zap className="w-3 h-3 shrink-0" />
                    <span>Preview Laser</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPreviewLaserHeal?.(activeCursedMeta.id)}
                    className="h-7 px-2 rounded bg-amber-500 hover:bg-amber-400 text-amber-950 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors shadow-sm"
                  >
                    <Sparkles className="w-3 h-3 shrink-0 text-amber-900" />
                    <span>Preview Heal</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {stockfishEnabled && (
            <div className="space-y-1.5 anim-row-enter">

              <div
                role="group"
                aria-label="Stockfish engine mode"
                className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#1d1b18] border border-[#34312d]"
              >
                <button
                  type="button"
                  aria-pressed={stockfishMode === 'api'}
                  title="Use public Stockfish API (falls back to local if unavailable)"
                  onClick={() => onChangeStockfishMode('api')}
                  className={`h-7 rounded text-[11px] font-semibold transition-all whitespace-nowrap ${
                    stockfishMode === 'api'
                      ? 'bg-[#46433e] text-white'
                      : 'text-[#a6a29b] hover:bg-[#2d2b27] hover:text-[#f5f5f4]'
                  }`}
                >
                  API
                </button>
                <button
                  type="button"
                  aria-pressed={stockfishMode === 'local'}
                  title="Run Stockfish 19 WASM locally in your browser"
                  onClick={() => onChangeStockfishMode('local')}
                  className={`h-7 rounded text-[11px] font-semibold transition-all whitespace-nowrap ${
                    stockfishMode === 'local'
                      ? 'bg-[#46433e] text-white'
                      : 'text-[#a6a29b] hover:bg-[#2d2b27] hover:text-[#f5f5f4]'
                  }`}
                >
                  Local
                </button>
              </div>
              <div
                role="group"
                aria-label="Stockfish strength"
                className="grid grid-cols-4 gap-1 p-0.5 rounded bg-[#1d1b18] border border-[#34312d]"
              >
                {STOCKFISH_PRESETS.map((preset) => {
                  const active = stockfishStrength === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      title={preset.description}
                      onClick={() => onChangeStockfishStrength(preset.id)}
                      className={`h-7 rounded text-[11px] font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-[#81b64c] text-[#151e0c]'
                          : 'text-[#a6a29b] hover:bg-[#2d2b27] hover:text-[#f5f5f4]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline API error banner */}
      {runtimeError && (
        <div
          role="alert"
          className="mx-4 mt-3 p-3 rounded-md bg-[#3c2322] border border-[#7c3734] text-[#ffd7d5] anim-pop-in"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#f27873] shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs leading-relaxed font-medium">{runtimeError.message}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenApiTab}
                  className="px-2.5 py-1 text-xs font-semibold rounded bg-[#f5f5f4] text-[#1f1e1b] hover:bg-white transition-colors whitespace-nowrap shrink-0"
                >
                  Re-enter API Key
                </button>
                {apiConnected && (
                  <button
                    type="button"
                    onClick={onRetryMove}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-[#543230] text-[#ffd7d5] hover:bg-[#693e3c] transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Setup callout when not yet connected */}
      {!apiConnected && !runtimeError && (
        <div className="mx-4 mt-3 p-3 rounded-md bg-[#302e2a] border border-[#423f3a]">
          <div className="flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-[#9fd26b] shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-[#d6d3cd] leading-relaxed">
                Connect your OpenAI-compatible API key and base URL to play against any model.
              </p>
              <button
                type="button"
                onClick={onOpenApiTab}
                className="mt-2 text-xs font-semibold text-[#9fd26b] hover:text-[#b4e085] transition-colors whitespace-nowrap shrink-0"
              >
                Connect API Key →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chess.com figurine move sheet */}
      <div
        ref={listRef}
        className="flex-1 min-h-[160px] max-h-[380px] lg:max-h-none overflow-y-auto chess-scroll bg-[#211f1c] my-3 mx-4 rounded-md border border-[#34312d]"
        aria-label="Move list"
      >
        {movePairs.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center px-6 text-center text-xs text-[#8f8b84]">
            <span>Moves appear here once the game begins.</span>
          </div>
        ) : (
          <table className="w-full border-collapse text-sm font-mono tabular-nums">
            <thead className="sr-only">
              <tr>
                <th>Move</th>
                <th>White</th>
                <th>Black</th>
              </tr>
            </thead>
            <tbody>
              {movePairs.map((pair, idx) => (
                <tr
                  key={pair.moveNumber}
                  className={`anim-row-enter ${idx % 2 === 0 ? 'bg-[#262421]' : 'bg-[#211f1c]'}`}
                >
                  <td className="w-10 py-1.5 pl-3 pr-1.5 text-xs text-[#8f8b84] select-none">
                    {pair.moveNumber}.
                  </td>
                  <td className="w-[43%] py-1 px-1">
                    {pair.white && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onJumpToPly(pair.white!.ply)}
                          aria-label={`Move ${pair.moveNumber} White ${pair.white.san}`}
                          className={`flex-1 flex items-center gap-1.5 text-left px-2 py-1 rounded text-xs font-semibold transition-all whitespace-nowrap truncate ${
                            viewPly === pair.white.ply
                              ? 'bg-[#48453f] text-white shadow-sm'
                              : 'text-[#e2dfda] hover:bg-[#33302c]'
                          }`}
                        >
                          <span className="truncate">{renderFigurineSan(pair.white.san, 'w')}</span>
                          {moveRatings[pair.white.ply] && (
                            <MoveRatingBadge rating={moveRatings[pair.white.ply]} size="xs" className="ml-auto" />
                          )}
                        </button>
                        {pair.white.thoughts && (
                          <button
                            type="button"
                            title="View thoughts"
                            aria-label={`View thoughts for ${pair.white.san}`}
                            onClick={() => onOpenThoughtsForPly(pair.white!.ply)}
                            className="w-6 h-6 rounded text-[#9fd26b] hover:bg-[#33302c] flex items-center justify-center shrink-0 transition-colors"
                          >
                            <BrainCircuit className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="w-[43%] py-1 pr-2 pl-1">
                    {pair.black && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onJumpToPly(pair.black!.ply)}
                          aria-label={`Move ${pair.moveNumber} Black ${pair.black.san}`}
                          className={`flex-1 flex items-center gap-1.5 text-left px-2 py-1 rounded text-xs font-semibold transition-all whitespace-nowrap truncate ${
                            viewPly === pair.black.ply
                              ? 'bg-[#48453f] text-white shadow-sm'
                              : 'text-[#e2dfda] hover:bg-[#33302c]'
                          }`}
                        >
                          <span className="truncate">{renderFigurineSan(pair.black.san, 'b')}</span>
                          {moveRatings[pair.black.ply] && (
                            <MoveRatingBadge rating={moveRatings[pair.black.ply]} size="xs" className="ml-auto" />
                          )}
                        </button>
                        {pair.black.thoughts && (
                          <button
                            type="button"
                            title="View thoughts"
                            aria-label={`View thoughts for ${pair.black.san}`}
                            onClick={() => onOpenThoughtsForPly(pair.black!.ply)}
                            className="w-6 h-6 rounded text-[#9fd26b] hover:bg-[#33302c] flex items-center justify-center shrink-0 transition-colors"
                          >
                            <BrainCircuit className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* History navigation bar */}
      <div className="px-4 pb-3 flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => onJumpToPly(0)}
          disabled={atStart}
          aria-label="First move"
          className="flex-1 h-9 rounded chess-btn-secondary disabled:opacity-35 flex items-center justify-center"
        >
          <ChevronFirst className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onJumpToPly(Math.max(0, viewPly - 1))}
          disabled={atStart}
          aria-label="Previous move"
          className="flex-1 h-9 rounded chess-btn-secondary disabled:opacity-35 flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onJumpToPly(Math.min(history.length, viewPly + 1))}
          disabled={atEnd}
          aria-label="Next move"
          className="flex-1 h-9 rounded chess-btn-secondary disabled:opacity-35 flex items-center justify-center"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onJumpToPly(history.length)}
          disabled={atEnd}
          aria-label="Latest move"
          className="flex-1 h-9 rounded chess-btn-secondary disabled:opacity-35 flex items-center justify-center"
        >
          <ChevronLast className="w-4 h-4" />
        </button>
      </div>

      {/* Primary & utility actions */}
      <div className="px-4 pb-4 pt-2 border-t border-[#383530] space-y-2.5">
        {gameResult && history.length > 0 && onOpenReview && (
          <button
            type="button"
            onClick={onOpenReview}
            className="w-full h-9 rounded-md chess-btn-secondary font-bold text-xs flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#9fd26b]" />
            Analyze Match &amp; Ratings
          </button>
        )}

        <button
          type="button"
          data-start="true"
          onClick={onStartOrNewGame}
          className="w-full h-11 rounded-md chess-btn-primary font-extrabold text-sm tracking-tight flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.6]" />
          {!gameStarted ? 'Play Game' : 'New Game'}
        </button>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={history.length === 0 || thinking}
            title="Undo last turn"
            aria-label="Undo move"
            className="h-9 px-2 rounded chess-btn-secondary disabled:opacity-35 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={onFlipBoard}
            title="Flip board"
            aria-label="Flip board"
            className="h-9 px-2 rounded chess-btn-secondary text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Repeat2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Flip</span>
          </button>
          <button
            type="button"
            onClick={onCopyPgn}
            disabled={history.length === 0}
            title="Copy PGN"
            aria-label="Copy PGN"
            className="h-9 px-2 rounded chess-btn-secondary disabled:opacity-35 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
          >
            {copiedPgn ? (
              <Check className="w-3.5 h-3.5 text-[#9fd26b] shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">{copiedPgn ? 'Copied' : 'PGN'}</span>
          </button>
          <button
            type="button"
            onClick={onResign}
            disabled={!canPlay}
            title="Resign game"
            aria-label="Resign game"
            className="h-9 px-2 rounded chess-btn-secondary hover:!bg-[#4e2d2b] hover:!text-[#ffb4b0] disabled:opacity-35 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Flag className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Resign</span>
          </button>
        </div>
      </div>
    </div>
  );
}
