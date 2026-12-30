import { deletePhoto, uploadPhoto } from "@/server/items/functions";
import { ASSISTANT_PHOTO_EDGE } from "./assistant";

const FULL_EDGE = 1600;
const THUMB_EDGE = 240;
const QUALITY = 0.82;

const toJpeg = (image: ImageBitmap, longestEdge: number): Promise<File> => {
  const scale = Math.min(1, longestEdge / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas is unavailable");
  }
  // Transparent areas would turn black in a JPEG.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], "photo.jpg", { type: "image/jpeg" }))
          : reject(new Error("Could not encode the photo")),
      "image/jpeg",
      QUALITY
    );
  });
};

/** Shrinks the photo on the device, then uploads it with a small version for lists. */
export const sendPhoto = async (itemId: string, file: File) => {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) {
    return { ok: false, code: "photo_invalid" } as const;
  }
  const [full, thumb] = await Promise.all([
    toJpeg(image, FULL_EDGE),
    toJpeg(image, THUMB_EDGE),
  ]);
  image.close();
  const data = new FormData();
  data.set("itemId", itemId);
  data.set("full", full);
  data.set("thumb", thumb);
  return uploadPhoto({ data });
};

/** A smaller copy for the assistant (AI-02). Null when the file isn't an image. */
export const shrinkForAssistant = async (file: File): Promise<File | null> => {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) {
    return null;
  }
  try {
    return await toJpeg(image, ASSISTANT_PHOTO_EDGE);
  } finally {
    image.close();
  }
};

export const erasePhoto = (id: string) => deletePhoto({ data: { id } });

export const photoUrl = (id: string, size: "full" | "thumb") =>
  `/api/photos/${id}?size=${size}`;
