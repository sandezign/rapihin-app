import type { Category } from "@/lib/inventory";
import { suggestCategory } from "./category";

/**
 * IV-02 and AI-02, simulated. There is no image model: the "understanding" is
 * the file's own name and the photo's main colour, worked out on the device.
 * The interface labels it as simulated and the person confirms every field.
 */

export const COLORS = [
  "black",
  "white",
  "grey",
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "brown",
] as const;
export type ColorName = (typeof COLORS)[number];

export interface PhotoSuggestion {
  category: Category | null;
  color: ColorName | null;
  name: string | null;
}

/** Names cameras and chat apps give files. They say nothing about the item. */
const CAMERA_WORDS = new Set([
  "img",
  "image",
  "pxl",
  "dsc",
  "dcim",
  "photo",
  "foto",
  "gambar",
  "picture",
  "pic",
  "camera",
  "screenshot",
  "whatsapp",
  "wa",
  "mvimg",
  "signal",
  "telegram",
  "edited",
  "copy",
  "salinan",
  "scaled",
  "jpg",
  "jpeg",
  "png",
  "heic",
  "webp",
  "at",
  "am",
  "pm",
  "scan",
  "video",
]);
const EXTENSION = /\.[a-z0-9]{2,5}$/iu;
const SEPARATORS = /[\s._\-+()[\]]+/u;
const LETTERS = /^\p{L}{2,}$/u;
const NAME_WORDS_MAX = 6;

/** "jaket-hitam_01.jpg" becomes "Jaket hitam"; "IMG_2041.jpg" becomes null. */
export const nameFromFile = (fileName: string): string | null => {
  const kept = fileName
    .replace(EXTENSION, "")
    .split(SEPARATORS)
    .filter(
      (part) => LETTERS.test(part) && !CAMERA_WORDS.has(part.toLowerCase())
    )
    .slice(0, NAME_WORDS_MAX)
    .map((part) => part.toLowerCase());
  if (!kept.length) {
    return null;
  }
  const text = kept.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const MAX_CHANNEL = 255;
const DARK = 0.18;
const LIGHT = 0.88;
/** Below this much colour, a pixel reads as white, grey or black. */
const GREY_CHROMA = 0.12;
const BROWN_LIGHTNESS = 0.45;

/** The everyday name of a colour, from its red, green and blue values. */
export const nameColor = (
  red: number,
  green: number,
  blue: number
): ColorName => {
  const r = red / MAX_CHANNEL;
  const g = green / MAX_CHANNEL;
  const b = blue / MAX_CHANNEL;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (lightness < DARK) {
    return "black";
  }
  if (delta < GREY_CHROMA) {
    if (lightness > LIGHT) {
      return "white";
    }
    return lightness < DARK * 2 ? "black" : "grey";
  }
  return nameHue(hueOf(r, g, b, max, delta), lightness);
};

const hueOf = (r: number, g: number, b: number, max: number, delta: number) => {
  let hue = 0;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  return (hue * 60 + 360) % 360;
};

const nameHue = (hue: number, lightness: number): ColorName => {
  if (hue < 15 || hue >= 345) {
    return lightness > 0.7 ? "pink" : "red";
  }
  if (hue < 45) {
    return lightness < BROWN_LIGHTNESS ? "brown" : "orange";
  }
  if (hue < 70) {
    return lightness < BROWN_LIGHTNESS - 0.1 ? "brown" : "yellow";
  }
  if (hue < 170) {
    return "green";
  }
  if (hue < 255) {
    return "blue";
  }
  if (hue < 300) {
    return "purple";
  }
  return "pink";
};

const SAMPLE_EDGE = 24;

/** The average colour of the middle of the photo, where the item usually is. */
const mainColor = async (file: File): Promise<ColorName | null> => {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_EDGE;
  canvas.height = SAMPLE_EDGE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    image.close();
    return null;
  }
  const cropX = image.width / 4;
  const cropY = image.height / 4;
  context.drawImage(
    image,
    cropX,
    cropY,
    image.width / 2,
    image.height / 2,
    0,
    0,
    SAMPLE_EDGE,
    SAMPLE_EDGE
  );
  image.close();
  const { data } = context.getImageData(0, 0, SAMPLE_EDGE, SAMPLE_EDGE);
  let red = 0;
  let green = 0;
  let blue = 0;
  const pixels = data.length / 4;
  for (let index = 0; index < data.length; index += 4) {
    red += data[index] ?? 0;
    green += data[index + 1] ?? 0;
    blue += data[index + 2] ?? 0;
  }
  return nameColor(red / pixels, green / pixels, blue / pixels);
};

export const describePhoto = async (file: File): Promise<PhotoSuggestion> => {
  const name = nameFromFile(file.name);
  return {
    name,
    category: name ? suggestCategory(name) : null,
    color: await mainColor(file),
  };
};
