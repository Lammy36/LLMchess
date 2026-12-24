import { useId } from 'react';
import { useUiSkinState } from '../context/UiSkinContext';
import type { Color, PieceType } from '../game/types';

interface ChessPieceProps {
  color: Color;
  type: PieceType;
  className?: string;
  figurine?: boolean;
}

/**
 * Renders either the default Neo vector set or genuine external Lichess SVG
 * piece assets (/public/pieces/<pieceSet>/) when Chess.com/Lichess mode is enabled.
 */
export function ChessPiece({
  color,
  type,
  className = 'w-full h-full',
  figurine = false,
}: ChessPieceProps) {
  const { skin, pieceSet } = useUiSkinState();
  const rawId = useId();

  if (skin === 'chesscom') {
    const code = `${color}${type.toUpperCase()}`;
    return (
      <img
        src={`/pieces/${pieceSet}/${code}.svg`}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${className} object-contain select-none pointer-events-none ${
          figurine ? 'brightness-110' : ''
        }`}
        style={
          figurine
            ? undefined
            : {
                filter: 'drop-shadow(0 2px 2px rgba(0, 0, 0, 0.34))',
              }
        }
      />
    );
  }

  const isWhite = color === 'w';

  // Chess.com Neo palette: crisp warm ivory-white & sculpted slate-charcoal black
  const fill = isWhite ? '#f9f9f9' : figurine ? '#c4c0b8' : '#585552';
  const shade = isWhite ? '#d0d3d4' : figurine ? '#98948c' : '#3d3b38';
  const baseShade = isWhite ? '#e2e4e4' : figurine ? '#aca8a0' : '#494744';
  const stroke = isWhite ? '#2c2b28' : figurine ? '#1b1a18' : '#242220';
  const hi = isWhite ? '#ffffff' : figurine ? '#e6e3dc' : '#7a7671';
  const detail = isWhite ? '#2c2b28' : figurine ? '#201e1c' : '#242220';
  const sw = figurine ? 4.2 : 3.2;
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `neo-${color}-${type}-${safeId}`;

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
      focusable="false"
      style={
        figurine
          ? undefined
          : {
              filter: 'drop-shadow(0 2.5px 1.6px rgba(0, 0, 0, 0.34))',
            }
      }
    >
      {/* ===================== PAWN ===================== */}
      {type === 'p' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <defs>
            <clipPath id={`${clipId}-body`}>
              <path d="M 27,80 C 27,65 36,57 40,49 L 60,49 C 64,57 73,65 73,80 Z" />
            </clipPath>
            <clipPath id={`${clipId}-head`}>
              <circle cx="50" cy="30" r="14.5" />
            </clipPath>
          </defs>

          {/* Skirt body */}
          <path
            d="M 27,80 C 27,65 36,57 40,49 L 60,49 C 64,57 73,65 73,80 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-body)`}>
            <path d="M 52,48 L 76,48 L 76,82 L 50,82 C 58,72 58,59 52,48 Z" fill={shade} />
            <path d="M 33,77 C 35,66 40,59 43,52" fill="none" stroke={hi} strokeWidth="3.2" opacity={isWhite ? 0.9 : 0.45} />
          </g>
          <path
            d="M 27,80 C 27,65 36,57 40,49 L 60,49 C 64,57 73,65 73,80 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Base plinth */}
          <rect
            x="22"
            y="80"
            width="56"
            height="9"
            rx="4.2"
            fill={baseShade}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="52" y="81.6" width="24.2" height="5.8" rx="2.5" fill={shade} />
          <path
            d="M 26,83.2 L 50,83.2"
            stroke={hi}
            strokeWidth="1.8"
            opacity={isWhite ? 0.8 : 0.32}
          />

          {/* Collar ring */}
          <rect
            x="33.5"
            y="43"
            width="33"
            height="7.5"
            rx="3.75"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="52" y="44.5" width="12.8" height="4.5" rx="2.2" fill={shade} />

          {/* Spherical head */}
          <circle
            cx="50"
            cy="29.5"
            r="14.5"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-head)`}>
            <circle cx="57" cy="31" r="14.5" fill={shade} opacity={isWhite ? 0.95 : 0.95} />
            <circle cx="49" cy="28" r="12.5" fill={fill} />
            <path
              d="M 41,25 A 9.5,9.5 0 0,1 48,19"
              fill="none"
              stroke={hi}
              strokeWidth="3.2"
              opacity={isWhite ? 0.95 : 0.45}
            />
          </g>
          <circle
            cx="50"
            cy="29.5"
            r="14.5"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />
        </g>
      )}

      {/* ===================== ROOK ===================== */}
      {type === 'r' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <defs>
            <clipPath id={`${clipId}-tower`}>
              <path d="M 27,73 L 30,38 L 70,38 L 73,73 Z" />
            </clipPath>
            <clipPath id={`${clipId}-top`}>
              <path d="M 20,30 L 20,16 L 33,16 L 33,24 L 43.5,24 L 43.5,16 L 56.5,16 L 56.5,24 L 67,24 L 67,16 L 80,16 L 80,30 L 70,38 L 30,38 Z" />
            </clipPath>
          </defs>

          {/* Tower shaft */}
          <path
            d="M 27,73 L 30,38 L 70,38 L 73,73 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-tower)`}>
            <path d="M 55,36 L 75,36 L 75,75 L 55,75 Z" fill={shade} />
            <path d="M 35.5,42 L 34,69" stroke={hi} strokeWidth="3.4" opacity={isWhite ? 0.9 : 0.4} />
          </g>
          <path
            d="M 27,73 L 30,38 L 70,38 L 73,73 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Lower tier step */}
          <rect
            x="23.5"
            y="72"
            width="53"
            height="8.5"
            rx="3.2"
            fill={baseShade}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="54.5" y="73.6" width="20.2" height="5.3" rx="2" fill={shade} />

          {/* Wide bottom plinth */}
          <rect
            x="19"
            y="80"
            width="62"
            height="9"
            rx="4"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="54" y="81.6" width="25.2" height="5.8" rx="2.4" fill={shade} />
          <path
            d="M 23.5,83.2 L 50,83.2"
            stroke={hi}
            strokeWidth="1.9"
            opacity={isWhite ? 0.85 : 0.34}
          />

          {/* Battlements & merlons */}
          <path
            d="M 20,30 L 20,16 L 33,16 L 33,24 L 43.5,24 L 43.5,16 L 56.5,16 L 56.5,24 L 67,24 L 67,16 L 80,16 L 80,30 L 70,38 L 30,38 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-top)`}>
            <path d="M 55,14 L 82,14 L 82,40 L 55,40 Z" fill={shade} />
            <path d="M 24.5,19 L 24.5,28" stroke={hi} strokeWidth="2.8" opacity={isWhite ? 0.85 : 0.38} />
          </g>
          <path
            d="M 20,30 L 20,16 L 33,16 L 33,24 L 43.5,24 L 43.5,16 L 56.5,16 L 56.5,24 L 67,24 L 67,16 L 80,16 L 80,30 L 70,38 L 30,38 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />
          {/* Subtle lip line */}
          <path
            d="M 21.5,30.5 L 78.5,30.5"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 2.6 : 2.1}
            opacity="0.78"
          />
          <path
            d="M 30.5,38 L 69.5,38"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 2.2 : 1.7}
            opacity="0.55"
          />
        </g>
      )}

      {/* ===================== KNIGHT ===================== */}
      {type === 'n' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <defs>
            <clipPath id={`${clipId}-horse`}>
              <path d="M 26,74 C 26,64 33,57 42,50 C 44,48 45,45 43,43 C 39,45 34,49 29,51 C 23,53 16,51 14,45 C 12.5,40.5 14.5,36 19,32.5 L 33,22 C 36,19.5 39,16.5 41.5,12.5 C 45,14 48,17.5 49,21.5 C 58,21 67,25.5 72.5,33.5 C 78,41.5 79.5,55 77.5,74 Z" />
            </clipPath>
          </defs>

          {/* Iconic Chess.com Neo horse silhouette */}
          <path
            d="M 26,74 C 26,64 33,57 42,50 C 44,48 45,45 43,43 C 39,45 34,49 29,51 C 23,53 16,51 14,45 C 12.5,40.5 14.5,36 19,32.5 L 33,22 C 36,19.5 39,16.5 41.5,12.5 C 45,14 48,17.5 49,21.5 C 58,21 67,25.5 72.5,33.5 C 78,41.5 79.5,55 77.5,74 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-horse)`}>
            {/* Sweeping Neo back-mane shadow */}
            <path
              d="M 48,18 C 60,21 67,31 66,46 C 65,57 60,67 52,76 L 84,76 L 84,18 Z"
              fill={shade}
            />
            {/* Sleek muzzle underside shadow */}
            <path
              d="M 12,44 C 19,48.5 31,47 43,41 L 46,49 L 12,56 Z"
              fill={shade}
              opacity={isWhite ? 0.55 : 0.65}
            />
            {/* Bold ear crest highlight */}
            <path
              d="M 22,34 L 36,23.5 C 39,21 41,18.5 42.5,16"
              fill="none"
              stroke={hi}
              strokeWidth="3.2"
              opacity={isWhite ? 0.92 : 0.42}
            />
            {/* Curved neck highlight */}
            <path
              d="M 33,69 C 35,61 41,56 48,50"
              fill="none"
              stroke={hi}
              strokeWidth="3"
              opacity={isWhite ? 0.78 : 0.34}
            />
          </g>
          <path
            d="M 26,74 C 26,64 33,57 42,50 C 44,48 45,45 43,43 C 39,45 34,49 29,51 C 23,53 16,51 14,45 C 12.5,40.5 14.5,36 19,32.5 L 33,22 C 36,19.5 39,16.5 41.5,12.5 C 45,14 48,17.5 49,21.5 C 58,21 67,25.5 72.5,33.5 C 78,41.5 79.5,55 77.5,74 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Crisp mane dividing line */}
          {!figurine && (
            <path
              d="M 49,21.5 C 55.5,24 61.5,29 65,37"
              fill="none"
              stroke={detail}
              strokeWidth="2.1"
              opacity="0.45"
            />
          )}

          {/* Sculpted ear notch */}
          <path
            d="M 38.5,19.5 C 40,21.5 41,23.5 41,25.5"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 2.8 : 2.2}
            opacity="0.65"
          />

          {/* Iconic Chess.com Neo eye & nostril */}
          <ellipse
            cx="32"
            cy="32.2"
            rx={figurine ? 2.4 : 2.1}
            ry={figurine ? 2.9 : 2.7}
            transform="rotate(-20 32 32.2)"
            fill={detail}
          />
          {!figurine && !isWhite && (
            <path
              d="M 29.8,29.8 C 31.2,28.8 33.2,29 34.4,30"
              fill="none"
              stroke={hi}
              strokeWidth="1.6"
              opacity="0.55"
            />
          )}

          {/* Nostril */}
          <ellipse
            cx="20.5"
            cy="43.5"
            rx="1.9"
            ry="2.6"
            transform="rotate(28 20.5 43.5)"
            fill={detail}
          />

          {/* Chin lip groove */}
          <path
            d="M 15.5,47.5 C 19,48.5 22.5,48.2 25.5,46.8"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 2.4 : 1.9}
            opacity="0.6"
          />

          {/* Lower tier pedestal */}
          <rect
            x="23.5"
            y="72"
            width="53"
            height="8.5"
            rx="3.2"
            fill={baseShade}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="54" y="73.6" width="20.7" height="5.3" rx="2" fill={shade} />

          {/* Wide bottom plinth */}
          <rect
            x="19"
            y="80"
            width="62"
            height="9"
            rx="4"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="54" y="81.6" width="25.2" height="5.8" rx="2.4" fill={shade} />
          <path
            d="M 23.5,83.2 L 50,83.2"
            stroke={hi}
            strokeWidth="1.9"
            opacity={isWhite ? 0.85 : 0.34}
          />
        </g>
      )}

      {/* ===================== BISHOP ===================== */}
      {type === 'b' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <defs>
            <clipPath id={`${clipId}-mitre`}>
              <path d="M 50,20 C 37,29 29,43 32.5,55.5 C 33.8,60 36.5,63 39.5,65 L 60.5,65 C 63.5,63 66.2,60 67.5,55.5 C 71,43 63,29 50,20 Z" />
            </clipPath>
            <clipPath id={`${clipId}-finial`}>
              <circle cx="50" cy="14.5" r="5.8" />
            </clipPath>
          </defs>

          {/* Skirt base flare */}
          <path
            d="M 27,80 C 27,71 33,66 39,64 L 61,64 C 67,66 73,71 73,80 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M 52,64.8 L 61,64.8 C 66,66.6 71.5,71.2 71.5,79 L 52,79 Z"
            fill={shade}
          />
          <path
            d="M 27,80 C 27,71 33,66 39,64 L 61,64 C 67,66 73,71 73,80 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Wide rounded plinth */}
          <rect
            x="21"
            y="80"
            width="58"
            height="9"
            rx="4"
            fill={baseShade}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="52.5" y="81.6" width="24.8" height="5.8" rx="2.4" fill={shade} />
          <path
            d="M 25.5,83.2 L 50,83.2"
            stroke={hi}
            strokeWidth="1.9"
            opacity={isWhite ? 0.85 : 0.34}
          />

          {/* Mitre dome */}
          <path
            d="M 50,20 C 37,29 29,43 32.5,55.5 C 33.8,60 36.5,63 39.5,65 L 60.5,65 C 63.5,63 66.2,60 67.5,55.5 C 71,43 63,29 50,20 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-mitre)`}>
            <path d="M 51,18 C 63,29 66,46 58,66 L 74,66 L 74,18 Z" fill={shade} />
            <path
              d="M 38.5,51 C 36.5,42 40,33 46.5,26.5"
              fill="none"
              stroke={hi}
              strokeWidth="3.2"
              opacity={isWhite ? 0.92 : 0.42}
            />
          </g>
          <path
            d="M 50,20 C 37,29 29,43 32.5,55.5 C 33.8,60 36.5,63 39.5,65 L 60.5,65 C 63.5,63 66.2,60 67.5,55.5 C 71,43 63,29 50,20 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Iconic clean Chess.com Neo diagonal mitre slash notch */}
          <path
            d="M 63.2,30.5 L 51.2,42.5"
            fill="none"
            stroke={stroke}
            strokeWidth={figurine ? 5.6 : 4.8}
          />
          {!figurine && (
            <path
              d="M 41.5,47.5 C 44.5,50 55.5,50 58.5,47.5"
              fill="none"
              stroke={detail}
              strokeWidth="2.1"
              opacity="0.28"
            />
          )}

          {/* Collar ring */}
          <rect
            x="33.5"
            y="60"
            width="33"
            height="7"
            rx="3.5"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="52" y="61.5" width="12.8" height="4" rx="2" fill={shade} />

          {/* Top finial sphere */}
          <circle cx="50" cy="14.5" r="5.8" fill={fill} stroke={stroke} strokeWidth={sw} />
          <g clipPath={`url(#${clipId}-finial)`}>
            <circle cx="53" cy="15.5" r="5.5" fill={shade} />
            <circle cx="49" cy="13.5" r="4.2" fill={fill} />
          </g>
          <circle cx="50" cy="14.5" r="5.8" fill="none" stroke={stroke} strokeWidth={sw} />
        </g>
      )}

      {/* ===================== QUEEN ===================== */}
      {type === 'q' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <defs>
            <clipPath id={`${clipId}-crown`}>
              <path d="M 27,64 L 15,32.5 L 33,50 L 31.5,24 L 44.5,47.5 L 50,19.5 L 55.5,47.5 L 68.5,24 L 67,50 L 85,32.5 L 73,64 Z" />
            </clipPath>
          </defs>

          {/* Crown spikes body */}
          <path
            d="M 27,64 L 15,32.5 L 33,50 L 31.5,24 L 44.5,47.5 L 50,19.5 L 55.5,47.5 L 68.5,24 L 67,50 L 85,32.5 L 73,64 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-crown)`}>
            <path d="M 50,18 L 88,18 L 88,66 L 50,66 Z" fill={shade} />
            <path
              d="M 22,40 L 29,57"
              stroke={hi}
              strokeWidth="3"
              opacity={isWhite ? 0.88 : 0.36}
            />
            <path
              d="M 48,29 L 47,54"
              stroke={hi}
              strokeWidth="2.4"
              opacity={isWhite ? 0.8 : 0.3}
            />
          </g>
          <path
            d="M 27,64 L 15,32.5 L 33,50 L 31.5,24 L 44.5,47.5 L 50,19.5 L 55.5,47.5 L 68.5,24 L 67,50 L 85,32.5 L 73,64 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Waist skirt */}
          <path
            d="M 24.5,80 L 27,63.5 C 35,60.5 65,60.5 73,63.5 L 75.5,80 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M 50,61.6 C 59,61.6 67,62.5 72,64.2 L 74.2,79 L 50,79 Z"
            fill={shade}
          />
          <path
            d="M 24.5,80 L 27,63.5 C 35,60.5 65,60.5 73,63.5 L 75.5,80 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Curved crown headband lines */}
          <path
            d="M 27.5,69.5 C 37,66.2 63,66.2 72.5,69.5"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 2.8 : 2.1}
            opacity="0.72"
          />
          <path
            d="M 26,75 C 36,71.8 64,71.8 74,75"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 2.4 : 1.8}
            opacity="0.58"
          />

          {/* Wide rounded plinth */}
          <rect
            x="20"
            y="80"
            width="60"
            height="9"
            rx="4"
            fill={baseShade}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="52" y="81.6" width="26.2" height="5.8" rx="2.4" fill={shade} />
          <path
            d="M 24.5,83.2 L 49,83.2"
            stroke={hi}
            strokeWidth="1.9"
            opacity={isWhite ? 0.85 : 0.34}
          />

          {/* 5 signature Neo crown orbs with consistent clean fill & subtle highlight */}
          {[
            { cx: 14, cy: 29, r: 5.2 },
            { cx: 31, cy: 20.5, r: 5.2 },
            { cx: 50, cy: 16, r: 5.7 },
            { cx: 69, cy: 20.5, r: 5.2 },
            { cx: 86, cy: 29, r: 5.2 },
          ].map((orb) => (
            <g key={`${orb.cx}-${orb.cy}`}>
              <circle
                cx={orb.cx}
                cy={orb.cy}
                r={orb.r}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
              {!figurine && (
                <circle
                  cx={orb.cx - 1.3}
                  cy={orb.cy - 1.3}
                  r={orb.r * 0.28}
                  fill={hi}
                  opacity={isWhite ? 0.95 : 0.45}
                />
              )}
            </g>
          ))}
        </g>
      )}

      {/* ===================== KING ===================== */}
      {type === 'k' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <defs>
            <clipPath id={`${clipId}-lobes`}>
              <path d="M 26.5,69 C 17,61.5 11.5,51.5 13.5,41.5 C 16,30 29,25.5 41.5,33.5 C 45,35.8 48,39.5 50,43.5 C 52,39.5 55,35.8 58.5,33.5 C 71,25.5 84,30 86.5,41.5 C 88.5,51.5 83,61.5 73.5,69 Z" />
            </clipPath>
          </defs>

          {/* Iconic stout Neo Latin cross */}
          <path
            d="M 45.8,8 L 54.2,8 L 54.2,14.2 L 60.5,14.2 L 60.5,22 L 54.2,22 L 54.2,32 L 45.8,32 L 45.8,22 L 39.5,22 L 39.5,14.2 L 45.8,14.2 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path d="M 50.5,9.6 L 52.8,9.6 L 52.8,15.6 L 58.9,15.6 L 58.9,20.4 L 50.5,20.4 Z" fill={shade} opacity={isWhite ? 0.8 : 0.75} />
          <path
            d="M 45.8,8 L 54.2,8 L 54.2,14.2 L 60.5,14.2 L 60.5,22 L 54.2,22 L 54.2,32 L 45.8,32 L 45.8,22 L 39.5,22 L 39.5,14.2 L 45.8,14.2 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Center dome cap behind cross stem */}
          <path
            d="M 39.5,39.5 C 40.5,29.5 44.5,25.5 50,25.5 C 55.5,25.5 59.5,29.5 60.5,39.5 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M 50,26.8 C 54.8,26.8 58.2,30.5 59,39 L 50,39 Z"
            fill={shade}
          />

          {/* Broad rounded heart-crown lobes */}
          <path
            d="M 26.5,69 C 17,61.5 11.5,51.5 13.5,41.5 C 16,30 29,25.5 41.5,33.5 C 45,35.8 48,39.5 50,43.5 C 52,39.5 55,35.8 58.5,33.5 C 71,25.5 84,30 86.5,41.5 C 88.5,51.5 83,61.5 73.5,69 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <g clipPath={`url(#${clipId}-lobes)`}>
            <path d="M 50,26 L 90,26 L 90,72 L 50,72 Z" fill={shade} />
            <path
              d="M 22,56 C 19,48 20.5,39 27,36"
              fill="none"
              stroke={hi}
              strokeWidth="3.6"
              opacity={isWhite ? 0.92 : 0.42}
            />
          </g>
          <path
            d="M 26.5,69 C 17,61.5 11.5,51.5 13.5,41.5 C 16,30 29,25.5 41.5,33.5 C 45,35.8 48,39.5 50,43.5 C 52,39.5 55,35.8 58.5,33.5 C 71,25.5 84,30 86.5,41.5 C 88.5,51.5 83,61.5 73.5,69 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />

          {/* Center vertical divider crease */}
          <path
            d="M 50,43.5 L 50,65"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 3.2 : 2.3}
            opacity="0.72"
          />

          {/* Inner lobe arcs */}
          {!figurine && (
            <>
              <path
                d="M 41,58 C 34,53 26,46 27,39"
                fill="none"
                stroke={detail}
                strokeWidth="2.1"
                opacity="0.32"
              />
              <path
                d="M 59,58 C 66,53 74,46 73,39"
                fill="none"
                stroke={detail}
                strokeWidth="2.1"
                opacity="0.38"
              />
            </>
          )}

          {/* Lower collar skirt */}
          <path
            d="M 24.5,80 L 26,68 C 35,64.2 65,64.2 74,68 L 75.5,80 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M 50,65.2 C 59,65.2 67.5,66.4 73,68.8 L 74.2,79 L 50,79 Z"
            fill={shade}
          />
          <path
            d="M 24.5,80 L 26,68 C 35,64.2 65,64.2 74,68 L 75.5,80 Z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M 26,74 C 36,70.2 64,70.2 74,74"
            fill="none"
            stroke={detail}
            strokeWidth={figurine ? 2.6 : 2}
            opacity="0.72"
          />

          {/* Wide rounded plinth */}
          <rect
            x="20"
            y="80"
            width="60"
            height="9"
            rx="4"
            fill={baseShade}
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x="52" y="81.6" width="26.2" height="5.8" rx="2.4" fill={shade} />
          <path
            d="M 24.5,83.2 L 49,83.2"
            stroke={hi}
            strokeWidth="1.9"
            opacity={isWhite ? 0.85 : 0.34}
          />
        </g>
      )}
    </svg>
  );
}
