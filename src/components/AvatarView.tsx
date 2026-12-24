import { useEffect, useState } from 'react';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_PRESET,
  type AvatarKind,
  type AvatarPresetId,
  validateAvatarDataUrl,
  validatePhotoUrl,
} from '../utils/avatarStore';

interface AvatarViewProps {
  kind: AvatarKind;
  presetId: string;
  googlePhotoUrl?: string | null;
  customDataUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarViewProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-[4px]',
  sm: 'w-8 h-8 rounded-[5px]',
  md: 'w-10 h-10 rounded-[5px]',
  lg: 'w-16 h-16 rounded-lg',
};

function PresetEmblemSvg({ id, fg, accent }: { id: AvatarPresetId; fg: string; accent: string }) {
  switch (id) {
    case 'crown':
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <path
            d="M5 25L3.5 11.5L11.5 17L18 8L24.5 17L32.5 11.5L31 25H5Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="6" y="26.5" width="24" height="3.2" rx="1.4" fill={accent} />
        </svg>
      );
    case 'rook':
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <path
            d="M9 8H13V12H16V8H20V12H23V8H27V15L23.5 17.5L24.5 26H11.5L12.5 17.5L9 15V8Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="8.5" y="27" width="19" height="3.2" rx="1.4" fill={accent} />
        </svg>
      );
    case 'bishop':
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <circle cx="18" cy="7.5" r="2.3" fill={accent} />
          <path
            d="M18 10C13.5 13 11.5 17.5 13 22L11.5 26H24.5L23 22C24.5 17.5 22.5 13 18 10Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M18 14L22.5 19" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <rect x="9.5" y="27" width="17" height="3" rx="1.3" fill={accent} />
        </svg>
      );
    case 'queen':
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <circle cx="7" cy="11.5" r="2" fill={accent} />
          <circle cx="18" cy="8.5" r="2.2" fill={accent} />
          <circle cx="29" cy="11.5" r="2" fill={accent} />
          <path
            d="M7.5 14L11.5 24.5H24.5L28.5 14L21.5 18.5L18 11L14.5 18.5L7.5 14Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect x="9.5" y="26.2" width="17" height="3.2" rx="1.4" fill={accent} />
        </svg>
      );
    case 'king':
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <path d="M18 5.5V12M14.8 8.3H21.2" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M11 24.5C9.5 19.5 8 15 12 13.5C15 12.4 17 15 18 17C19 15 21 12.4 24 13.5C28 15 26.5 19.5 25 24.5H11Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect x="9.5" y="26.2" width="17" height="3.2" rx="1.4" fill={accent} />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <path
            d="M18 6L28 10V18.5C28 24.2 23.8 28.4 18 30.5C12.2 28.4 8 24.2 8 18.5V10L18 6Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M18 11V25.5" stroke={accent} strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <path d="M12.5 17.5H23.5" stroke={accent} strokeWidth="2" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    case 'flame':
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <path
            d="M18.5 6C19.5 11.5 25.5 14 25.5 21.2C25.5 26 22 29.5 18 29.5C14 29.5 10.5 26 10.5 21C10.5 17 12.8 14 14.5 12.2C14.8 14.8 16.5 15.8 16.5 15.8C16 11.8 17.2 8.2 18.5 6Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M18.2 18.8C19.4 20.5 21 21.8 21 24C21 25.8 19.6 27 18 27C16.4 27 15 25.8 15 24C15 21.9 16.8 20.6 18.2 18.8Z"
            fill={accent}
          />
        </svg>
      );
    case 'knight':
    default:
      return (
        <svg viewBox="0 0 36 36" className="w-[68%] h-[68%]" aria-hidden="true">
          <path
            d="M12 26.5C12.2 22 14.2 19.5 17 17.8L12.5 18.5L10.5 15.5L15.2 9.5L17.5 6.8L20 9C24.5 11 26.5 15 26.5 26.5H12Z"
            fill={fg}
            stroke={accent}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="17.2" cy="12.5" r="1.25" fill={accent} />
          <rect x="10" y="27.2" width="16.5" height="2.9" rx="1.3" fill={accent} />
        </svg>
      );
  }
}

export function AvatarView({
  kind,
  presetId,
  googlePhotoUrl,
  customDataUrl,
  size = 'md',
  className = '',
}: AvatarViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const safeGoogleUrl = kind === 'google' ? validatePhotoUrl(googlePhotoUrl) : '';
  const safeCustomUrl = kind === 'custom' ? validateAvatarDataUrl(customDataUrl) : null;
  const activeUrl = safeCustomUrl || safeGoogleUrl || '';

  useEffect(() => {
    setImgFailed(false);
  }, [activeUrl]);

  const preset =
    AVATAR_PRESETS.find((p) => p.id === presetId) ||
    AVATAR_PRESETS.find((p) => p.id === DEFAULT_AVATAR_PRESET)!;

  if (activeUrl && !imgFailed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} overflow-hidden bg-[#2f2c28] shrink-0 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] ${className}`}
      >
        <img
          src={activeUrl}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] ${className}`}
      style={{ backgroundColor: preset.bg }}
    >
      <PresetEmblemSvg id={preset.id} fg={preset.fg} accent={preset.accent} />
    </div>
  );
}
