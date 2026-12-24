import { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, Trophy } from 'lucide-react';
import type { ReasoningEffort } from '../game/types';
import { EFFORT_OPTIONS } from '../game/validation';
import { matchModelLogo } from '../utils/modelLogos';
import { ChessPiece } from './ChessPiece';
import { ModelLogoAvatar } from './ModelLogoAvatar';

interface TournamentCutsceneProps {
  open: boolean;
  whiteModel: string;
  whiteEffort: ReasoningEffort;
  blackModel: string;
  blackEffort: ReasoningEffort;
  onComplete: () => void;
}

const TOTAL_CUTSCENE_MS = 3350;

export function TournamentCutscene({
  open,
  whiteModel,
  whiteEffort,
  blackModel,
  blackEffort,
  onComplete,
}: TournamentCutsceneProps) {
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null);
  const completedRef = useRef(false);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    if (!open) {
      completedRef.current = false;
      setCountdownLabel(null);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      const quickTimer = window.setTimeout(finish, 900);
      return () => window.clearTimeout(quickTimer);
    }

    const timers: number[] = [
      window.setTimeout(() => setCountdownLabel('3'), 1100),
      window.setTimeout(() => setCountdownLabel('2'), 1720),
      window.setTimeout(() => setCountdownLabel('1'), 2340),
      window.setTimeout(() => setCountdownLabel('FIGHT!'), 2780),
      window.setTimeout(finish, TOTAL_CUTSCENE_MS),
    ];

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, finish]);

  if (!open) return null;

  const whiteEffortLabel = EFFORT_OPTIONS.find((o) => o.id === whiteEffort)?.label || 'Auto';
  const blackEffortLabel = EFFORT_OPTIONS.find((o) => o.id === blackEffort)?.label || 'Auto';
  const whiteLabel = whiteModel.trim() || 'White LLM';
  const blackLabel = blackModel.trim() || 'Black LLM';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tournament match introduction"
      onClick={finish}
      className="fixed inset-0 z-50 overflow-hidden bg-[#141311]/96 flex flex-col items-center justify-center px-4 select-none anim-backdrop-fade"
    >
      {/* Perspective chessboard floor grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-20%] bottom-[-18%] h-[68%] cs-grid-drift"
        style={{
          backgroundImage:
            'linear-gradient(45deg, rgba(129,182,76,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(129,182,76,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(129,182,76,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(129,182,76,0.16) 75%)',
          backgroundSize: '64px 64px',
          backgroundPosition: '0 0, 0 32px, 32px -32px, -32px 0',
          maskImage: 'radial-gradient(ellipse 75% 75% at 50% 60%, black 15%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(ellipse 75% 75% at 50% 60%, black 15%, transparent 72%)',
        }}
      />

      {/* Arena dual spotlights */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-[8%] w-[42vw] max-w-[520px] h-[120vh] origin-top cs-spotlight-l"
        style={{
          background:
            'linear-gradient(180deg, rgba(245,245,244,0.22) 0%, rgba(129,182,76,0.08) 48%, rgba(20,19,17,0) 88%)',
          clipPath: 'polygon(40% 0%, 60% 0%, 100% 100%, 0% 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[8%] w-[42vw] max-w-[520px] h-[120vh] origin-top cs-spotlight-r"
        style={{
          background:
            'linear-gradient(180deg, rgba(129,182,76,0.24) 0%, rgba(245,245,244,0.06) 48%, rgba(20,19,17,0) 88%)',
          clipPath: 'polygon(40% 0%, 60% 0%, 100% 100%, 0% 100%)',
        }}
      />

      {/* Impact flash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[#e6f5d5] cs-flash-out"
      />

      {/* Top banner */}
      <div className="relative z-10 mb-6 sm:mb-9 flex items-center gap-2 text-[#c9e8a8] text-xs sm:text-sm font-extrabold uppercase tracking-[0.26em] anim-pop-in">
        <Trophy className="w-4 h-4 text-[#81b64c]" />
        <span>Arena Showdown</span>
      </div>

      {/* Main VS clash stage */}
      <div className="relative z-10 w-full max-w-[920px] flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-0">
        {/* Diagonal slash across center */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[-10%] top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-transparent via-[#9fd26b] to-transparent cs-diagonal-slash"
        />

        {/* White Contender Card */}
        <div className="w-full max-w-[330px] sm:flex-1 rounded-xl bg-gradient-to-br from-[#2e2c28] to-[#1e1d1a] border border-[#f5f5f4]/25 shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-5 sm:p-6 flex flex-col items-center text-center cs-card-left">
          {matchModelLogo(whiteLabel) ? (
            <div className="mb-3">
              <ModelLogoAvatar name={whiteLabel} size="lg" className="shadow-lg" />
            </div>
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#f5f5f4]/10 border border-[#f5f5f4]/20 flex items-center justify-center mb-3 shadow-inner">
              <ChessPiece color="w" type="k" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)]" />
            </div>
          )}
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#e5e3de]/80">
            White Pieces
          </span>
          <h2 className="mt-1.5 text-base sm:text-xl font-extrabold font-mono text-white max-w-full truncate px-2">
            {whiteLabel}
          </h2>
          <div className="mt-3 text-xs font-semibold text-[#c5d4b6]">
            Effort: <span className="text-white font-bold">{whiteEffortLabel}</span>
          </div>
        </div>

        {/* Center VS emblem with shockwave rings */}
        <div className="relative flex items-center justify-center w-24 h-24 sm:w-28 sm:h-28 shrink-0 sm:-mx-5 z-20">
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-[#9fd26b] cs-shockwave"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-[#f5f5f4]/60 cs-shockwave-delay"
          />
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-[#81b64c] to-[#4f7b29] border-4 border-[#1b1a17] shadow-[0_0_40px_rgba(129,182,76,0.55)] flex items-center justify-center cs-vs-slam">
            <span className="text-2xl sm:text-3xl font-black italic tracking-tighter text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]">
              VS
            </span>
          </div>
        </div>

        {/* Black Contender Card */}
        <div className="w-full max-w-[330px] sm:flex-1 rounded-xl bg-gradient-to-bl from-[#22201d] to-[#131210] border border-[#81b64c]/35 shadow-[0_24px_60px_rgba(0,0,0,0.75)] p-5 sm:p-6 flex flex-col items-center text-center cs-card-right">
          {matchModelLogo(blackLabel) ? (
            <div className="mb-3">
              <ModelLogoAvatar name={blackLabel} size="lg" className="shadow-lg" />
            </div>
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-gradient-to-br from-[#d9e5cc]/25 to-[#81b64c]/20 border border-[#9fd26b]/35 flex items-center justify-center mb-3 shadow-inner">
              <ChessPiece color="b" type="k" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]" />
            </div>
          )}
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#a4cf77]">
            Black Pieces
          </span>
          <h2 className="mt-1.5 text-base sm:text-xl font-extrabold font-mono text-white max-w-full truncate px-2">
            {blackLabel}
          </h2>
          <div className="mt-3 text-xs font-semibold text-[#b8b4ad]">
            Effort: <span className="text-white font-bold">{blackEffortLabel}</span>
          </div>
        </div>
      </div>

      {/* Countdown stage */}
      <div className="relative z-10 h-16 sm:h-20 mt-6 sm:mt-8 flex items-center justify-center">
        {countdownLabel && (
          <span
            key={countdownLabel}
            className={`font-black tracking-tight ${
              countdownLabel === 'FIGHT!'
                ? 'text-4xl sm:text-6xl text-[#a4cf77] drop-shadow-[0_0_24px_rgba(129,182,76,0.75)] cs-fight-pop'
                : 'text-5xl sm:text-7xl text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.7)] cs-countdown-pop'
            }`}
          >
            {countdownLabel}
          </span>
        )}
      </div>

      {/* Skip button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          finish();
        }}
        className="absolute bottom-6 right-6 z-20 h-9 px-3.5 rounded-md bg-[#2a2824]/90 hover:bg-[#3a3732] border border-[#4a4742] text-xs font-bold text-[#e5e3de] flex items-center gap-1.5 transition-colors"
      >
        <span>Skip Intro</span>
        <FastForward className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
