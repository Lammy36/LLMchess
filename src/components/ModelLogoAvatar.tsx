import { matchModelLogo } from '../utils/modelLogos';

interface ModelLogoAvatarProps {
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ModelLogoAvatarProps['size']>, { box: string; img: string }> = {
  xs: { box: 'w-5 h-5 rounded-[4px]', img: 'w-3.5 h-3.5' },
  sm: { box: 'w-7 h-7 rounded-[5px]', img: 'w-4.5 h-4.5' },
  md: { box: 'w-10 h-10 rounded-[5px]', img: 'w-6 h-6' },
  lg: { box: 'w-16 h-16 sm:w-20 sm:h-20 rounded-xl', img: 'w-10 h-10 sm:w-12 sm:h-12' },
};

export function ModelLogoAvatar({ name, size = 'md', className = '' }: ModelLogoAvatarProps) {
  const logo = matchModelLogo(name);
  if (!logo) return null;
  const dims = SIZE_CLASSES[size];

  return (
    <div
      title={logo.label}
      className={`flex items-center justify-center shrink-0 overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ${
        logo.monochrome ? 'bg-[#f4f3ef]' : 'bg-[#2a2824] border border-[#3e3b36]'
      } ${dims.box} ${className}`}
    >
      <img
        src={logo.src}
        alt={`${logo.label} logo`}
        className={`${dims.img} object-contain select-none pointer-events-none`}
        draggable={false}
      />
    </div>
  );
}
