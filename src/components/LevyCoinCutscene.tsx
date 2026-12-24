import { CURSED_BOT_META } from '../utils/laserTarget';

export interface LevyCoinEvent {
  id: number;
  result: 'heads' | 'tails';
}

interface LevyCoinCutsceneProps {
  event: LevyCoinEvent | null;
}

/**
 * 0.5s coin roll cutscene when Cursed Levy's laser activates (50% chance for a 2nd laser).
 */
export function LevyCoinCutscene({ event }: LevyCoinCutsceneProps) {
  if (!event) return null;

  const isHeads = event.result === 'heads';

  return (
    <div
      key={event.id}
      data-testid="levy-coin-cutscene"
      data-coin-result={event.result}
      aria-live="assertive"
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[1px] anim-levy-coin-pop"
    >
      <div className="flex flex-col items-center gap-2.5 select-none">
        <div
          className={`relative w-24 h-24 rounded-full p-1 shadow-[0_0_40px_rgba(250,204,21,0.45)] anim-levy-coin-flip ${
            isHeads
              ? 'bg-gradient-to-br from-[#fef08a] via-[#f59e0b] to-[#dc2626]'
              : 'bg-gradient-to-br from-[#e7e5e4] via-[#a8a29e] to-[#57534e]'
          }`}
        >
          <div className="w-full h-full rounded-full border-2 border-white/70 bg-[#1c1917] flex items-center justify-center overflow-hidden relative">
            <img
              src={CURSED_BOT_META.levy.cursedAvatar}
              alt="Levy Coin"
              className="w-full h-full object-cover opacity-90 levy-cursed-filter"
            />
            <span
              className={`absolute inset-x-0 bottom-1 text-center text-[10px] font-black tracking-widest uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                isHeads ? 'text-[#fef08a]' : 'text-[#e7e5e4]'
              }`}
            >
              {isHeads ? '2x' : '1x'}
            </span>
          </div>
        </div>

        <div
          className={`px-3.5 py-1 rounded-md border text-xs font-extrabold tracking-wider uppercase shadow-lg ${
            isHeads
              ? 'bg-[#7f1d1d]/95 border-[#facc15] text-[#fef08a]'
              : 'bg-[#262421]/95 border-[#78716c] text-[#e7e5e4]'
          }`}
        >
          {isHeads ? 'HEADS · DOUBLE LASER!' : 'TAILS · SINGLE LASER'}
        </div>
      </div>
    </div>
  );
}
