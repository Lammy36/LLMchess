import {
  faBolt,
  faCheck,
  faExclamation,
  faQuestion,
  faStar,
  faThumbsUp,
} from '@fortawesome/free-solid-svg-icons';
import { useUiSkin } from '../context/UiSkinContext';
import type { MoveRating } from '../game/types';
import { MOVE_RATING_META } from '../utils/moveAnalysis';
import { FaIcon } from './FaIcon';

interface MoveRatingBadgeProps {
  rating: MoveRating;
  size?: 'xs' | 'sm' | 'board';
  showLabel?: boolean;
  className?: string;
}

const CHESSCOM_BG_COLORS: Record<MoveRating, string> = {
  brilliant: '#26c2a3',
  great: '#5c8bb0',
  best: '#81b64c',
  excellent: '#96bc4b',
  good: '#96af8b',
  inaccuracy: '#f7c045',
  mistake: '#e6912c',
  blunder: '#fa412d',
  tricky: '#9333ea',
};

function OfficialAnalysisIcon({ rating }: { rating: MoveRating }) {
  switch (rating) {
    case 'brilliant':
      return (
        <span className="inline-flex items-center justify-center gap-[1px] w-[72%] h-[66%]">
          <FaIcon icon={faExclamation} className="w-[38%] h-full" />
          <FaIcon icon={faExclamation} className="w-[38%] h-full" />
        </span>
      );
    case 'great':
      return <FaIcon icon={faExclamation} className="w-[54%] h-[68%]" />;
    case 'best':
      return <FaIcon icon={faStar} className="w-[64%] h-[64%]" />;
    case 'excellent':
      return <FaIcon icon={faThumbsUp} className="w-[60%] h-[60%]" />;
    case 'good':
      return <FaIcon icon={faCheck} className="w-[62%] h-[62%]" />;
    case 'inaccuracy':
      return (
        <span className="inline-flex items-center justify-center gap-[0.5px] w-[78%] h-[64%]">
          <FaIcon icon={faQuestion} className="w-[46%] h-full" />
          <FaIcon icon={faExclamation} className="w-[30%] h-full" />
        </span>
      );
    case 'mistake':
      return <FaIcon icon={faQuestion} className="w-[58%] h-[68%]" />;
    case 'blunder':
      return (
        <span className="inline-flex items-center justify-center gap-[0.5px] w-[80%] h-[62%]">
          <FaIcon icon={faQuestion} className="w-[44%] h-full" />
          <FaIcon icon={faQuestion} className="w-[44%] h-full" />
        </span>
      );
    case 'tricky':
      return <FaIcon icon={faBolt} className="w-[58%] h-[64%]" />;
  }
}

export function MoveRatingBadge({
  rating,
  size = 'sm',
  showLabel = false,
  className = '',
}: MoveRatingBadgeProps) {
  const skin = useUiSkin();
  const meta = MOVE_RATING_META[rating];
  const isChessCom = skin === 'chesscom';
  const bg = isChessCom ? CHESSCOM_BG_COLORS[rating] : meta.bg;
  const text = isChessCom
    ? rating === 'inaccuracy'
      ? '#1c1808'
      : '#ffffff'
    : meta.text;

  if (showLabel) {
    return (
      <span
        title={meta.description}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold leading-none whitespace-nowrap ${className}`}
        style={{ backgroundColor: bg, color: text }}
      >
        {isChessCom ? (
          <span className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0">
            <OfficialAnalysisIcon rating={rating} />
          </span>
        ) : (
          <span className="font-black">{meta.symbol}</span>
        )}
        <span>{meta.label}</span>
      </span>
    );
  }

  const sizeClass =
    size === 'board'
      ? isChessCom
        ? 'w-[30%] h-[30%] min-w-[18px] min-h-[18px] max-w-[28px] max-h-[28px] border-2 border-white/90 shadow-[0_2px_8px_rgba(0,0,0,0.65)]'
        : 'w-[28%] h-[28%] min-w-[16px] min-h-[16px] max-w-[26px] max-h-[26px] text-[clamp(9px,1.2vw,12px)] border-2 border-[#1d1b18] shadow-[0_2px_6px_rgba(0,0,0,0.55)]'
      : size === 'xs'
        ? 'w-4 h-4 text-[9px]'
        : 'w-5 h-5 text-[10px]';

  return (
    <span
      title={`${meta.label}: ${meta.description}`}
      aria-label={`${meta.label} move`}
      className={`inline-flex items-center justify-center rounded-full font-black leading-none shrink-0 select-none ${sizeClass} ${className}`}
      style={{ backgroundColor: bg, color: text }}
    >
      {isChessCom ? <OfficialAnalysisIcon rating={rating} /> : meta.symbol}
    </span>
  );
}
