import { useEffect, useRef, useState } from 'react';
import { BrainCircuit, Check, ChevronDown, Copy, Sparkles } from 'lucide-react';
import type { Color, MoveRecord } from '../game/types';

interface ThoughtsPanelProps {
  history: MoveRecord[];
  viewPly: number;
  opponentColor: Color;
  modelId: string;
  thinking: boolean;
  onJumpToPly: (ply: number) => void;
  tournamentMode?: boolean;
  liveThoughts?: string;
  liveThoughtsColor?: Color | null;
  liveThoughtsModel?: string | null;
  whiteModel?: string;
  blackModel?: string;
}

function formatDuration(ms?: number): string | null {
  if (!ms || ms <= 0) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function ThoughtsPanel({
  history,
  viewPly,
  opponentColor,
  modelId,
  thinking,
  onJumpToPly,
  tournamentMode = false,
  liveThoughts = '',
  liveThoughtsColor = null,
  liveThoughtsModel = null,
  whiteModel,
  blackModel,
}: ThoughtsPanelProps) {
  const [expandedPlys, setExpandedPlys] = useState<Set<number>>(new Set());
  const [copiedPly, setCopiedPly] = useState<number | null>(null);
  const [copiedLive, setCopiedLive] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const livePreRef = useRef<HTMLPreElement | null>(null);

  const visibleMoves = tournamentMode
    ? history
    : history.filter((m) => m.color === opponentColor);

  // Automatically expand the currently inspected LLM move's thoughts
  useEffect(() => {
    const active = history[viewPly - 1];
    if (active && (tournamentMode || active.color === opponentColor)) {
      setExpandedPlys((prev) => {
        if (prev.has(active.ply)) return prev;
        const next = new Set(prev);
        next.add(active.ply);
        return next;
      });
    }
  }, [viewPly, history, opponentColor, tournamentMode]);

  // Keep feed pinned to the latest reasoning output during streaming
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    if (livePreRef.current) {
      livePreRef.current.scrollTop = livePreRef.current.scrollHeight;
    }
  }, [visibleMoves.length, thinking, liveThoughts]);

  const togglePly = (ply: number) => {
    setExpandedPlys((prev) => {
      const next = new Set(prev);
      if (next.has(ply)) next.delete(ply);
      else next.add(ply);
      return next;
    });
  };

  const handleCopy = async (ply: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPly(ply);
      window.setTimeout(() => setCopiedPly((cur) => (cur === ply ? null : cur)), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyLive = async () => {
    if (!liveThoughts.trim()) return;
    try {
      await navigator.clipboard.writeText(liveThoughts);
      setCopiedLive(true);
      window.setTimeout(() => setCopiedLive(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const anyWithThoughts = visibleMoves.some((m) => Boolean(m.thoughts && m.thoughts.trim()));
  const allExpanded =
    visibleMoves.length > 0 && visibleMoves.every((m) => expandedPlys.has(m.ply));

  const headerSubtitle = tournamentMode
    ? `${whiteModel?.trim() || 'White LLM'} vs ${blackModel?.trim() || 'Black LLM'}`
    : modelId
      ? modelId
      : 'Connect a model in API';

  const activeSideLabel = liveThoughtsColor === 'w' ? 'White' : liveThoughtsColor === 'b' ? 'Black' : null;
  const activeModelLabel =
    liveThoughtsModel?.trim() ||
    (liveThoughtsColor === 'w' ? whiteModel?.trim() : liveThoughtsColor === 'b' ? blackModel?.trim() : modelId) ||
    'LLM';

  return (
    <div className="flex flex-col flex-1 min-h-0 anim-panel-enter">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-3 border-b border-[#383530] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#f5f5f4] truncate">
            {tournamentMode ? 'Arena Live Thoughts' : 'LLM Thoughts'}
          </h2>
          <p className="text-xs text-[#9c9891] truncate mt-0.5">
            <span>{headerSubtitle}</span>
            {visibleMoves.length > 0 && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="tabular-nums">{visibleMoves.length} moves</span>
              </>
            )}
          </p>
        </div>

        {visibleMoves.length > 0 && anyWithThoughts && (
          <button
            type="button"
            onClick={() => {
              if (allExpanded) {
                setExpandedPlys(new Set());
              } else {
                setExpandedPlys(new Set(visibleMoves.map((m) => m.ply)));
              }
            }}
            className="text-xs font-semibold text-[#b8b4ad] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        )}
      </div>

      {/* Thought feed */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-[200px] overflow-y-auto chess-scroll px-4 py-3 space-y-2.5"
        aria-label="Model reasoning stream"
      >
        {visibleMoves.length === 0 && !thinking && (
          <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-5 gap-2.5 text-[#918d86]">
            <BrainCircuit className="w-8 h-8 opacity-45" />
            <p className="text-xs leading-relaxed">
              {tournamentMode
                ? 'Live word-for-word reasoning from both White and Black models streams here during the tournament.'
                : (
                  <>
                    Live word-for-word reasoning from models that emit <span className="font-mono text-[#c5c1ba]">&lt;think&gt;</span> tags or{' '}
                    <span className="font-mono text-[#c5c1ba]">reasoning_content</span> streams here in real time.
                  </>
                )}
            </p>
          </div>
        )}

        {visibleMoves.map((m) => {
          const moveNum = Math.ceil(m.ply / 2);
          const isSelected = viewPly === m.ply;
          const isExpanded = expandedPlys.has(m.ply);
          const duration = formatDuration(m.durationMs);
          const hasThoughts = Boolean(m.thoughts && m.thoughts.trim());
          const moveModelLabel = m.modelName?.trim() || (tournamentMode ? (m.color === 'w' ? whiteModel : blackModel) : null);

          return (
            <div
              key={m.ply}
              className={`rounded-md border overflow-hidden transition-colors anim-row-enter ${
                isSelected
                  ? 'bg-[#2e2c28] border-[#6a8f43]'
                  : 'bg-[#201e1b] border-[#35322e]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <button
                  type="button"
                  onClick={() => {
                    onJumpToPly(m.ply);
                    togglePly(m.ply);
                  }}
                  aria-expanded={isExpanded}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                >
                  {tournamentMode && (
                    <span
                      aria-label={m.color === 'w' ? 'White' : 'Black'}
                      className={`w-2.5 h-2.5 rounded-sm shrink-0 border ${
                        m.color === 'w'
                          ? 'bg-[#f5f5f4] border-[#5f5b54]'
                          : 'bg-[#2c2a26] border-[#78746d]'
                      }`}
                    />
                  )}
                  <span className="text-xs font-mono tabular-nums text-[#8f8b84] shrink-0">
                    {moveNum}{m.color === 'b' ? '…' : '.'}
                  </span>
                  <span className="text-xs font-mono font-bold text-white shrink-0">
                    {m.san}
                  </span>
                  {tournamentMode && moveModelLabel && (
                    <span className="text-[11px] font-mono text-[#a6a29b] truncate">
                      {moveModelLabel}
                    </span>
                  )}
                  {duration && (
                    <span className="text-[11px] font-mono tabular-nums text-[#8f8b84] shrink-0 ml-auto">
                      {duration}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#9c9891] shrink-0 transition-transform duration-150 ${
                      !duration ? 'ml-auto' : ''
                    } ${isExpanded ? 'rotate-180' : ''}`}
                  />
                </button>

                {hasThoughts && (
                  <button
                    type="button"
                    aria-label={`Copy thoughts for ${m.san}`}
                    onClick={() => handleCopy(m.ply, m.thoughts!)}
                    className="w-6 h-6 rounded text-[#9c9891] hover:text-white hover:bg-[#383530] flex items-center justify-center shrink-0 transition-colors"
                  >
                    {copiedPly === m.ply ? (
                      <Check className="w-3.5 h-3.5 text-[#9fd26b]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>

              {isExpanded && (
                <div className="px-3 pb-3 pt-1 border-t border-[#322f2b] anim-row-enter">
                  {hasThoughts ? (
                    <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#d4d1ca] max-h-[260px] overflow-y-auto chess-scroll">
                      {m.thoughts}
                    </pre>
                  ) : (
                    <p className="text-xs text-[#8f8b84] leading-relaxed">
                      No reasoning trace was returned for this move.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Live word-for-word streaming thought window */}
        {thinking && (
          <div
            aria-live="polite"
            className="rounded-md border border-[#547536] bg-[#1f261a] overflow-hidden anim-pop-in"
          >
            <div className="px-3 py-2 border-b border-[#344626] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-[#a4cf77] shrink-0" />
                {activeSideLabel && (
                  <span
                    className={`w-2.5 h-2.5 rounded-sm shrink-0 border ${
                      liveThoughtsColor === 'w'
                        ? 'bg-[#f5f5f4] border-[#5f5b54]'
                        : 'bg-[#2c2a26] border-[#78746d]'
                    }`}
                  />
                )}
                <span className="text-xs font-bold text-[#c9eba4] truncate">
                  {activeSideLabel ? `${activeSideLabel} · ${activeModelLabel}` : activeModelLabel}
                </span>
              </div>
              {liveThoughts.trim() && (
                <button
                  type="button"
                  onClick={handleCopyLive}
                  aria-label="Copy live thoughts"
                  className="w-6 h-6 rounded text-[#9cc276] hover:text-white hover:bg-[#314223] flex items-center justify-center shrink-0 transition-colors"
                >
                  {copiedLive ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
            </div>

            <div className="px-3 py-2.5">
              {liveThoughts.length > 0 ? (
                <pre
                  ref={livePreRef}
                  className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#e6f0db] max-h-[280px] overflow-y-auto chess-scroll"
                >
                  {liveThoughts}
                  <span className="streaming-caret" aria-hidden="true" />
                </pre>
              ) : (
                <p className="font-mono text-[11px] text-[#9eb985] flex items-center">
                  <span>Waiting for reasoning stream…</span>
                  <span className="streaming-caret" aria-hidden="true" />
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
