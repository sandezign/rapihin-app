/**
 * The app's hand-drawn pictures: a coloured fill, slightly offset, under an ink
 * outline. They name categories, rooms and moments; navigation keeps plain icons.
 */
const DRAWINGS = {
  clothing: {
    color: "#8FB2FF",
    shape:
      "M14 7.5 L6.5 11.5 L9 18.5 L12.6 17 L12.2 33 C18 33.8 23 33.6 28 32.8 L27.6 17 L31.4 18.2 L33.6 11.2 L26 7.3 C24.5 11 16 11.4 14 7.5Z",
    lines: "",
  },
  books: {
    color: "#FF8C73",
    shape:
      "M8 9 C12 7 17 7.4 20 10 C23.2 7.2 28 7 32.4 8.6 L32 31 C27.5 29.5 23 30 20 32.4 C16.8 30 12.5 29.6 7.6 31.2Z",
    lines: "M20 10.5 L20.2 32",
  },
  papers: {
    color: "#FFC629",
    shape: "M11 5.5 L24 5.2 L30.5 12 L30 34.3 L10.6 34.6Z",
    lines:
      "M23.6 5.6 L23.9 12.3 L30.2 12.2 M15 19 L25.5 18.7 M15.2 25 L23 24.8",
  },
  komono: {
    color: "#8CCBA8",
    shape: "M6 13.5 L20 7 L34 13 L33.5 28 L20.3 34.5 L6.4 28.3Z",
    lines: "M6.2 13.6 L20 19.6 L33.8 13.2 M20 19.8 L20.2 34",
  },
  sentimental: {
    color: "#FF7A5E",
    shape:
      "M20 33 C10 26 5.5 20 7 13.5 C8.5 7.8 16 6.8 20 13 C23.5 6.8 31.5 7.4 33 13.5 C34.4 20 29 26.5 20 33Z",
    lines: "M11.5 15.5 C11.7 13.3 13 12.2 14.6 12.2",
  },
  uncategorized: {
    color: "#D8D2C4",
    shape: "M7 8.5 L19.5 7 L34 21.8 L22 34 L7.2 20.4Z",
    lines:
      "M13.6 12 C15.4 12 16.4 13.2 16.3 14.6 C16.2 16 15 16.9 13.6 16.8 C12.2 16.7 11.2 15.6 11.3 14.2 C11.4 12.9 12.4 12 13.6 12Z",
  },
  bell: {
    color: "#FF8A70",
    shape:
      "M20 6 C27 6 30 11 30 17 C30 23 31.5 26 34 28.5 L6 28.7 C8.6 26 10 23 10 17 C10 11 13 6 20 6Z",
    lines: "M16.5 32.4 C17.5 35 22.5 35 23.5 32.3",
  },
  arch: {
    color: "#8FB2FF",
    shape:
      "M5.5 9 L34.5 8.6 L34.2 16 L31.8 16.2 L31.2 33 L8.8 33.2 L8.2 16.3 L5.8 16.2Z",
    lines: "M8 16.3 L32 16.1 M16.5 22.5 L23.5 22.4",
  },
  camera: {
    color: "#8FB2FF",
    shape:
      "M6 13 L13 12.6 L15.5 8.5 L25 8.3 L27.5 12.5 L34 12.8 L33.7 31 L6.3 31.4Z",
    lines:
      "M20.2 16 C24 16 26.5 18.6 26.3 22 C26 25.4 23.5 27.6 20 27.5 C16.5 27.4 14.2 25 14.2 21.8 C14.2 18.4 16.7 16 20.2 16Z",
  },
  lens: {
    color: "#FFC629",
    shape:
      "M17 6.5 C24 6.3 28.6 11 28.5 17 C28.4 23.5 23.6 28.2 17.2 28 C10.8 27.8 6.3 23 6.5 16.8 C6.7 10.8 11 6.7 17 6.5Z",
    lines: "M25.6 25.4 L34 33.8 M11.5 16.5 C11.8 13.5 13.8 11.8 16.5 11.6",
  },
  done: {
    color: "#8CCBA8",
    shape:
      "M20 5.5 C29 5 35 11.5 34.5 20.3 C34 29.5 28 34.8 19.5 34.5 C10.5 34.2 5.3 28 5.5 19.5 C5.8 11 11.5 6 20 5.5Z",
    lines: "M12.5 20.8 L18 26.2 L28 14.3",
  },
  bed: {
    color: "#8FB2FF",
    shape: "M5.9 19.6 L33.8 19.4 L34.4 25.3 L5.7 25.6Z",
    lines:
      "M5.5 31 L5.8 9.5 M34.5 25 L34.3 31 M6 19.3 C7.5 15.3 14.5 15 16.5 19.3",
  },
  pot: {
    color: "#FF8C73",
    shape: "M8.5 17 L31.5 16.6 L30.5 30.5 C24 32.8 16 32.7 9.8 30.8Z",
    lines:
      "M4.8 21 L8.8 20.7 M31.3 20.5 L35.2 20.3 M11 16.5 C14 11 26 10.8 29 16.2 M20 12 L20.1 8.8",
  },
  sofa: {
    color: "#8CCBA8",
    shape:
      "M6 19.5 C3.8 16.5 9.5 15 10 19.5 L10.2 24 L29.9 23.8 L30 19.5 C30.6 15 36.2 16.5 34 19.5 L33.6 30.5 L6.5 30.7Z",
    lines:
      "M9 16.2 C8.5 10.5 11 9.6 20 9.6 C29 9.5 31.5 10.5 31 16 M10 31 L9.8 34.2 M30.2 30.8 L30.4 34",
  },
  shelf: {
    color: "#FFC629",
    shape: "M12 24.6 L12.2 17.5 L20 17.3 L20.2 24.5Z",
    lines:
      "M8 5.5 L8.3 34.5 M32 5.5 L31.8 34.3 M8.2 13.5 L31.9 13.2 M8.2 25 L31.9 24.7 M8.2 33 L31.9 32.7 M22 13 L22.2 7.5 L28 7.3 L28 13",
  },
  lamp: {
    color: "#FFC629",
    shape: "M17.5 8.5 C22 4 31 9.5 29.5 18.5Z",
    lines: "M11 33.3 L27.5 33 M19 33 L11 21 L21.5 12",
  },
  door: {
    color: "#FF8C73",
    shape: "M10.5 34 L10.8 6 L28.5 5.7 L29 34Z",
    lines: "M5.5 34.2 L34.5 33.9 M24.3 19.8 L24.5 21.6",
  },
} as const;
export type DrawingName = keyof typeof DRAWINGS;

export const Drawing = ({
  className = "",
  name,
  size,
}: {
  className?: string;
  name: DrawingName;
  size: number;
}) => {
  const { color, lines, shape } = DRAWINGS[name];
  return (
    <svg
      aria-hidden="true"
      className={`drawing ${className}`}
      fill="none"
      height={size}
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 40 40"
      width={size}
    >
      <path d={shape} fill={color} transform="translate(1.6 1.4)" />
      <path d={`${shape} ${lines}`} stroke="var(--ink)" strokeWidth="2.3" />
    </svg>
  );
};
