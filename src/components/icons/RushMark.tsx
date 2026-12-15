interface RushMarkProps {
  size?: number | string;
  className?: string;
}

export function RushMark({ size = 18, className }: RushMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="13.2" y="4.8" width="2.4" height="14.4" rx="1.2" />
      <rect x="8.4" y="10.9" width="3" height="2.2" rx="1.1" opacity="0.9" />
      <rect x="4.8" y="10.9" width="2.4" height="2.2" rx="1.1" opacity="0.55" />
      <rect x="2.4" y="10.9" width="1.4" height="2.2" rx="1.1" opacity="0.3" />
    </svg>
  );
}
