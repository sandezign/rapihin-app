export const Logo = ({ size = 28 }: { size?: number }) => (
  <svg aria-hidden="true" height={size} viewBox="0 0 28 28" width={size}>
    <rect fill="var(--accent)" height="28" rx="8" width="28" />
    <path
      d="M8 20V9.5h7a3.6 3.6 0 0 1 0 7.2H8m6.4 0L19 20"
      fill="none"
      stroke="#fff"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.4"
    />
  </svg>
);
