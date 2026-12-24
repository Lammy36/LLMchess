import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';

interface FaIconProps {
  icon: IconDefinition;
  className?: string;
}

export function FaIcon({ icon, className = 'w-4 h-4' }: FaIconProps) {
  const [width, height, , , svgPathData] = icon.icon;
  const paths = Array.isArray(svgPathData) ? svgPathData : [svgPathData];
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
    >
      {paths.map((d, idx) => (
        <path key={idx} d={d} />
      ))}
    </svg>
  );
}
