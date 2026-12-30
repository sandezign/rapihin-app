const MARKER = 0xff;
const START_OF_IMAGE = 0xd8;
const START_OF_SCAN = 0xda;
const COMMENT = 0xfe;
const APP1 = 0xe1;
const APP15 = 0xef;
/** Adobe color information. Without it some photos decode with wrong colors. */
const APP14 = 0xee;
const SEGMENT_HEADER = 4;

const isPrivateMetadata = (marker: number) =>
  marker === COMMENT || (marker >= APP1 && marker <= APP15 && marker !== APP14);

/**
 * Checks that the bytes are a JPEG and removes embedded metadata such as the
 * place and time a photo was taken. Returns null for anything else.
 */
export const cleanJpeg = (bytes: Uint8Array): Uint8Array | null => {
  if (bytes[0] !== MARKER || bytes[1] !== START_OF_IMAGE) {
    return null;
  }
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + SEGMENT_HEADER <= bytes.length) {
    const marker = bytes[offset + 1] ?? 0;
    if (bytes[offset] !== MARKER || marker < 0xc0) {
      return null;
    }
    if (marker === START_OF_SCAN) {
      kept.push(bytes.subarray(offset));
      return concatenate(kept);
    }
    const length = (bytes[offset + 2] ?? 0) * 256 + (bytes[offset + 3] ?? 0);
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length) {
      return null;
    }
    if (!isPrivateMetadata(marker)) {
      kept.push(bytes.subarray(offset, end));
    }
    offset = end;
  }
  return null;
};

const concatenate = (parts: Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0)
  );
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};
