export type RapiMood = "" | "found" | "hi" | "listen" | "lost" | "think";

/** Below this size the drawing uses heavier strokes and larger eyes. */
const SMALL = 60;

/** Rapi, a storage box: the lid is its expression, the handle is its mouth. */
export const Rapi = ({
  mood = "",
  size,
}: {
  mood?: RapiMood;
  size: number;
}) => {
  const small = size < SMALL;
  const eye = { rx: small ? 5.4 : 4.4, ry: small ? 8 : 6.8 };
  const box =
    "M17 50 L104 48.4 L102.6 103 C102.5 106 101 107.4 98 107.5 L23.5 109 C20.5 109 19 107.6 18.8 105Z";
  return (
    <svg
      aria-hidden="true"
      className={`rapi ${mood}`}
      fill="none"
      height={size}
      stroke="var(--ink)"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={small ? 6 : 4.4}
      viewBox="0 0 120 120"
      width={size}
    >
      <g className="rapi-paper">
        <path d="M42 22 L70 17 L77 58 L48 62Z" fill="#8FB2FF" />
        <path d="M53 31 L64 29 M55 39 L66 37" />
      </g>
      <path
        d={box}
        fill="#EDB98A"
        stroke="none"
        transform="translate(3.4 2.6)"
      />
      <path d={box} />
      <g className="rapi-eyes" fill="var(--ink)" stroke="none">
        <ellipse className="rapi-eye" cx="46" cy="74" {...eye} />
        <ellipse className="rapi-eye" cx="74" cy="73.4" {...eye} />
      </g>
      <path
        className="rapi-smile"
        d="M51 88 C54 95 66 95 69 87.6 C64 89.6 56 89.8 51 88Z"
        fill="var(--ink)"
      />
      <path className="rapi-flat" d="M54 91 L66 90.6" />
      <g className="rapi-lid">
        <path
          d="M13 36 L108 33.4 C110 33.4 111 34.6 111 36.6 L110.6 46.6 C110.5 49 109.4 50 107.2 50 L15 52.4 C12.8 52.4 11.6 51 11.6 49 L11 39 C11 37 11.4 36 13 36Z"
          fill="#F6D3AE"
        />
        <path
          d="M53 35.4 L53.6 50.6 M68 35 L68.4 50.2"
          strokeWidth={small ? 4 : 3}
        />
      </g>
    </svg>
  );
};
