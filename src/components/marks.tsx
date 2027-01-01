import type { ReactNode } from "react";

const MARKER = "\u0000";

/** Splits a translated sentence around the word that gets a mark. */
const around = (
  sentence: (word: string) => string,
  render: () => ReactNode
) => {
  const [before, after] = sentence(MARKER).split(MARKER);
  return (
    <>
      {before}
      {render()}
      {after}
    </>
  );
};

/** A highlighter stroke. At most one per screen. */
export const Highlighted = ({
  sentence,
  word,
}: {
  sentence: (word: string) => string;
  word: string;
}) => around(sentence, () => <span className="highlighted">{word}</span>);

/** A pen circle, for something that is finished. */
export const Circled = ({
  sentence,
  word,
}: {
  sentence: (word: string) => string;
  word: string;
}) =>
  around(sentence, () => (
    <span className="circled">
      {word}
      <svg
        aria-hidden="true"
        fill="none"
        preserveAspectRatio="none"
        viewBox="0 0 200 42"
      >
        <path
          d="M30 9 C70 1 170 1 192 16 C206 29 160 39 100 38.5 C40 38 2 33 6 19 C9 9 60 3 128 4.5"
          stroke="#ff4b2b"
          strokeLinecap="round"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  ));
