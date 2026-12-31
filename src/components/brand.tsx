export const Logo = ({ size = 32 }: { size?: number }) => (
  <svg aria-hidden="true" height={size} viewBox="0 0 40 40" width={size}>
    <rect fill="var(--accent)" height="40" rx="12" width="40" />
    <path
      d="M11 20.5 20 13l9 7.5V28a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 11 28z"
      fill="#fff"
    />
    <path
      d="M16 24.5h8"
      stroke="var(--accent)"
      strokeLinecap="round"
      strokeWidth="2.2"
    />
    <path
      d="M16 21h8"
      stroke="#a9d8c0"
      strokeLinecap="round"
      strokeWidth="2.2"
    />
  </svg>
);
