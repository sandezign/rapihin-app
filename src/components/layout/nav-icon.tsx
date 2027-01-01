import type { ReactNode } from "react";

/** Filled icons, used only in the main navigation. */
const SHAPES = {
  home: (
    <>
      <path
        d="M10.7 2.5a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 .7-1.5zM9.5 21h5v-6a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1z"
        fillRule="evenodd"
      />
    </>
  ),
  items: (
    <>
      <g stroke="currentColor" strokeLinejoin="round" strokeWidth="1.4">
        <path d="M12 2.6 19.6 7 12 11.3 4.4 7z" />
        <path d="M3.7 9.1 10.9 13.2V21.2L3.7 17z" />
        <path d="M20.3 9.1 13.1 13.2V21.2L20.3 17z" />
      </g>
    </>
  ),
  assistant: (
    <>
      <g stroke="currentColor" strokeLinejoin="round" strokeWidth="1.6">
        <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      </g>
    </>
  ),
  spaces: (
    <>
      <rect height="8" rx="2" width="8" x="3" y="3" />
      <rect height="8" rx="2" width="8" x="13" y="3" />
      <rect height="8" rx="2" width="8" x="13" y="13" />
      <rect height="8" rx="2" width="8" x="3" y="13" />
    </>
  ),
  activity: (
    <>
      <path d="M12 2a6 6 0 0 0-6 6c0 4.5-1.41 5.96-2.74 7.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8a6 6 0 0 0-6-6z" />
      <path d="M9.2 18.8h5.6a3 3 0 0 1-5.6 0z" />
    </>
  ),
  cabinet: (
    <path d="M6 3h12a2 2 0 0 1 2 2v4H4V5a2 2 0 0 1 2-2zm4 2.4a.8.8 0 0 0 0 1.6h4a.8.8 0 0 0 0-1.6zM4 10.5h7.25V19H6a2 2 0 0 1-2-2zm8.75 0H20V17a2 2 0 0 1-2 2h-5.25zM6 20h2.5v1a1 1 0 0 1-2 0zm9.5 0H18v1a1.2 1.2 0 0 1-2.500 0z" />
  ),
  heart: (
    <path d="M12 20.6C5.4 16.4 2 12.6 2 8.7A5.3 5.3 0 0 1 12 6.2a5.300 5.3 0 0 1 10 2.5c0 3.9-3.4 7.7-10 11.9z" />
  ),
  family: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 20a7 7 0 0 1 14 0 1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" />
      <path d="M15.5 4.3a4 4 0 0 1 0 7.4 5.6 5.6 0 0 0 0-7.4zM17.5 14.3A7 7 0 0 1 22 20a1 1 0 0 1-1 1h-3a3 3 0 0 0 .1-1 9 9 0 0 0-.6-5.7z" />
    </>
  ),
  archive: (
    <path d="M3 4h18a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm0 6.5h18V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm6.5 2a1 1 0 0 0 0 2h5a1 1 0 0 0 0-2z" />
  ),
} satisfies Record<string, ReactNode>;

export const NavIcon = ({ name }: { name: keyof typeof SHAPES }) => (
  <svg
    aria-hidden="true"
    fill="currentColor"
    height="24"
    viewBox="0 0 24 24"
    width="24"
  >
    {SHAPES[name]}
  </svg>
);
