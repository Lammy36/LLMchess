import { useEffect, useState } from 'react';
import { Bot, Clock } from 'lucide-react';
import type { Color, HelperPersona, PieceType } from '../game/types';
import type { AvatarKind } from '../utils/avatarStore';
import { CURSED_BOT_META } from '../utils/laserTarget';
import { matchModelLogo } from '../utils/modelLogos';
import { AvatarView } from './AvatarView';
import { ChessPiece } from './ChessPiece';
import { ModelLogoAvatar } from './ModelLogoAvatar';

interface PlayerBarProps {
  name: string;
  subtitle?: string;
  isOpponent: boolean;
  pieceColor: Color;
  capturedPieces: PieceType[];
  materialDelta: number;
  clockSeconds: number | null;
  active: boolean;
  thinking?: boolean;
  showClock: boolean;
  avatarKind?: AvatarKind;
  avatarPreset?: string;
  googlePhotoUrl?: string | null;
  customAvatarDataUrl?: string | null;
  helperPersona?: Exclude<HelperPersona, 'stockfish'> | null;
  cursedActive?: boolean;
  laserHealActive?: boolean;
  onClickAvatar?: () => void;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (clamped < 20 && totalSeconds > 0 && totalSeconds < 20) {
    const tenths = Math.floor((totalSeconds % 1) * 10);
    return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function PlayerBar({
  name,
  subtitle,
  isOpponent,
  pieceColor,
  capturedPieces,
  materialDelta,
  clockSeconds,
  active,
  thinking = false,
  showClock,
  avatarKind = 'preset',
  avatarPreset = 'knight',
  googlePhotoUrl = null,
  customAvatarDataUrl = null,
  helperPersona = null,
  cursedActive = false,
  laserHealActive = false,
  onClickAvatar,
}: PlayerBarProps) {
  const botMeta = !isOpponent && helperPersona ? CURSED_BOT_META[helperPersona] : null;
  const [elapsedSec, setElapsedSec] = useState(0);
  const capturedColor: Color = pieceColor === 'w' ? 'b' : 'w';
  const lowTime = clockSeconds !== null && clockSeconds < 20 && clockSeconds > 0;

  useEffect(() => {
    if (!thinking) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec((Date.now() - start) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [thinking]);

  return (
    <div className="relative flex items-center justify-between gap-3 py-2 min-h-[54px]">
      <div className="flex items-center gap-3 min-w-0">
        {/* Chess.com rounded square avatar frame with automatic official model logo */}
        {isOpponent ? (
          matchModelLogo(name) ? (
            <div className={`relative rounded-[5px] shrink-0 transition-all duration-200 ${active ? 'ring-2 ring-[#81b64c]/70' : ''}`}>
              <ModelLogoAvatar name={name} size="md" />
            </div>
          ) : (
            <div
              className={`relative w-10 h-10 rounded-[5px] flex items-center justify-center shrink-0 transition-all duration-200 bg-[#3b3833] text-[#dedbd5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${
                active ? 'ring-2 ring-[#81b64c]/70' : ''
              }`}
            >
              <Bot className="w-5 h-5" />
            </div>
          )
        ) : botMeta ? (
          <div
            data-laser-avatar="true"
            title={cursedActive ? (laserHealActive ? `DIVINE ${botMeta.displayName}` : botMeta.cursedName) : botMeta.displayName}
            className={`relative w-10 h-10 rounded-[5px] overflow-hidden shrink-0 bg-[#1a1816] transition-shadow duration-150 ${
              cursedActive
                ? laserHealActive
                  ? 'ring-2 ring-yellow-400 shadow-[0_0_22px_6px_rgba(250,204,21,0.92)] anim-laser-avatar-shake'
                  : 'ring-2 ring-red-500 shadow-[0_0_20px_4px_rgba(239,68,68,0.88)] anim-laser-avatar-shake'
                : active
                  ? 'ring-2 ring-[#81b64c]/70'
                  : 'ring-1 ring-[#44403a]'
            }`}
          >
            <img
              src={cursedActive ? botMeta.cursedAvatar : botMeta.normalAvatar}
              alt={cursedActive ? botMeta.cursedName : botMeta.displayName}
              draggable={false}
              className={`w-full h-full object-cover ${
                cursedActive
                  ? laserHealActive
                    ? 'brightness-110 saturate-150'
                    : helperPersona === 'mittens'
                      ? 'mittens-cursed-filter'
                      : 'levy-cursed-filter'
                  : ''
              }`}
            />
            {cursedActive &&
              [botMeta.eyes.left, botMeta.eyes.right].map((eye, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full anim-laser-eye-pulse"
                  style={{
                    left: `${eye.x * 100}%`,
                    top: `${eye.y * 100}%`,
                    background: laserHealActive
                      ? 'radial-gradient(circle, #ffffff 0%, #bbf7d0 32%, #facc15 68%, rgba(74,222,128,0) 100%)'
                      : 'radial-gradient(circle, #ffffff 0%, #fff1a8 30%, #ff2222 62%, rgba(255,0,0,0) 100%)',
                    boxShadow: laserHealActive
                      ? '0 0 12px 5px rgba(250,204,21,0.95)'
                      : '0 0 10px 4px rgba(255,34,34,0.95)',
                  }}
                />
              ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={onClickAvatar}
            title="Edit profile and picture"
            aria-label="Edit profile and picture"
            className={`relative rounded-[5px] shrink-0 transition-all duration-200 hover:ring-2 hover:ring-[#81b64c]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81b64c] ${
              active ? 'ring-2 ring-[#81b64c]/70' : ''
            }`}
          >
            {avatarKind === 'preset' && matchModelLogo(name) ? (
              <ModelLogoAvatar name={name} size="md" />
            ) : (
              <AvatarView
                kind={avatarKind}
                presetId={avatarPreset}
                googlePhotoUrl={googlePhotoUrl}
                customDataUrl={customAvatarDataUrl}
                size="md"
              />
            )}
          </button>
        )}

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`text-sm font-bold truncate max-w-[260px] transition-colors ${
                cursedActive ? 'text-red-400 tracking-wide' : 'text-[#f5f5f4]'
              }`}
            >
              {name}
            </span>
            {subtitle && (
              <span className="text-xs text-[#9e9a93] truncate hidden sm:inline">
                {subtitle}
              </span>
            )}
            {thinking && (
              <span
                className="text-xs text-[#a8cf7b] font-medium font-mono tabular-nums whitespace-nowrap shrink-0"
                aria-live="polite"
              >
                Thinking {elapsedSec.toFixed(1)}s
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 min-h-[18px] mt-0.5">
            {capturedPieces.length > 0 && (
              <div className="flex items-center -space-x-1.5">
                {capturedPieces.slice(0, 15).map((pt, idx) => (
                  <span
                    key={`${pt}-${idx}`}
                    className="w-4 h-4 inline-flex items-center justify-center anim-badge-slide"
                  >
                    <ChessPiece color={capturedColor} type={pt} />
                  </span>
                ))}
              </div>
            )}
            {materialDelta > 0 && (
              <span
                key={`mat-${materialDelta}`}
                className="text-[11px] font-bold font-mono tabular-nums text-[#bab6af] ml-1.5 anim-badge-pop"
              >
                +{materialDelta}
              </span>
            )}
          </div>
        </div>
      </div>

      {showClock && clockSeconds !== null && (
        <div
          className={`chess-clock flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] font-mono tabular-nums text-lg font-bold leading-none shrink-0 transition-all duration-200 ${
            active
              ? lowTime
                ? 'bg-[#b33430] text-white shadow-[0_2px_10px_rgba(179,52,48,0.45)] anim-clock-urgent'
                : 'bg-[#f5f5f4] text-[#1e1d1a] shadow-[0_2px_10px_rgba(0,0,0,0.28)]'
              : 'bg-[#262421] text-[#8f8b84]'
          }`}
          aria-label={`${name} clock`}
        >
          {active && <Clock className="w-3.5 h-3.5 opacity-60" />}
          {formatClock(clockSeconds)}
        </div>
      )}

      {/* Subtle animated thinking shimmer line along opponent bar bottom edge */}
      {thinking && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[#81b64c]/20 rounded-full thinking-shimmer"
        />
      )}
    </div>
  );
}
