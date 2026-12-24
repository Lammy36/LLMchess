interface EvalBarProps {
  materialAdvantage: number; // positive = White ahead
  flipped: boolean;
}

/**
 * Classic Chess.com side material advantage bar with smooth compositor-only scaleY transitions.
 */
export function EvalBar({ materialAdvantage, flipped }: EvalBarProps) {
  // Map material difference (-15..+15) to white share (4%..96%) using a smooth tanh curve.
  const clamped = Math.max(-15, Math.min(15, materialAdvantage));
  const whiteFraction = 0.5 + 0.45 * Math.tanh(clamped / 7);
  const label =
    materialAdvantage === 0
      ? '0.0'
      : materialAdvantage > 0
        ? `+${materialAdvantage}`
        : `${materialAdvantage}`;

  const whiteOnBottom = !flipped;
  const whiteLeads = materialAdvantage >= 0;

  return (
    <div
      aria-label={`Material balance ${label}`}
      className="hidden sm:flex relative w-6 md:w-7 self-stretch rounded-[3px] overflow-hidden bg-[#2b2926] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.35)] shrink-0 select-none"
    >
      {/* White share fill smoothly animated via scaleY */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 top-0 bg-[#f0efe9] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          transformOrigin: whiteOnBottom ? 'bottom center' : 'top center',
          transform: `scaleY(${whiteFraction})`,
        }}
      />

      {/* Midline tick */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-black/25 z-10"
      />

      {/* Numeric balance anchored to leading side */}
      <span
        className={`pointer-events-none absolute inset-x-0 text-center text-[9px] font-bold font-mono tabular-nums z-20 ${
          whiteLeads
            ? whiteOnBottom
              ? 'bottom-1.5 text-[#302e2b]'
              : 'top-1.5 text-[#302e2b]'
            : whiteOnBottom
              ? 'top-1.5 text-[#f0efe9]'
              : 'bottom-1.5 text-[#f0efe9]'
        }`}
      >
        {materialAdvantage === 0 ? '' : Math.abs(materialAdvantage)}
      </span>
    </div>
  );
}
