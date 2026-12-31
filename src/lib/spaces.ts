import type { DrawingName } from "@/components/drawing";
import type { ItemSummary, Place } from "./inventory";

/** Undefined means the item keeps the place it has. */
export type Drop = { placeId: string | null } | undefined;

export type PlaceKind = "box" | "drawer" | "low" | "open" | "rail";

const PLACE_KINDS: [RegExp, PlaceKind][] = [
  [/gantung|hang|rail/iu, "rail"],
  [/laci|nakas|drawer|nightstand/iu, "drawer"],
  [/kolong|under/iu, "low"],
  [/kotak|kardus|box|bin/iu, "box"],
];

/** The drawing follows the name the family gave the place, or is an open shelf. */
export const placeKind = (name: string): PlaceKind =>
  PLACE_KINDS.find(([pattern]) => pattern.test(name))?.[1] ?? "open";

const ROOM_DRAWINGS: [RegExp, DrawingName][] = [
  [/tamu|guest/iu, "door"],
  [/kerja|study|office/iu, "lamp"],
  [/tidur|kamar|bed/iu, "bed"],
  [/dapur|kitchen/iu, "pot"],
  [/keluarga|living/iu, "sofa"],
  [/gudang|stor/iu, "shelf"],
];

export const roomDrawing = (name: string): DrawingName =>
  ROOM_DRAWINGS.find(([pattern]) => pattern.test(name))?.[1] ?? "door";

const PUNCTUATION = /[?.,!’'“”"]/gu;
const SPACES = /\s+/u;
const ASKING =
  /^(?:di|mana|dimana|ada|cari|letak|simpan|disimpan|where|is|are|the|my|find|wheres|s)$/iu;

/** “Paspor di mana?” and “where’s the passport?” both look for the item's name. */
export const searchWords = (question: string) =>
  question
    .toLowerCase()
    .replace(PUNCTUATION, " ")
    .split(SPACES)
    .filter((word) => word && !ASKING.test(word));

export const matchItems = (items: ItemSummary[], question: string) => {
  const words = searchWords(question);
  return words.length
    ? items.filter((item) => {
        const name = item.name.toLowerCase();
        return words.every((word) => name.includes(word));
      })
    : [];
};

export const childrenOf = (places: Place[], parentId: string) =>
  places.filter((place) => place.parentId === parentId);

/** A room with everything nested in it, parents before children. */
export const insideRoom = (places: Place[], roomId: string) =>
  childrenOf(places, roomId).flatMap((storage) => [
    storage,
    ...childrenOf(places, storage.id),
  ]);

/** The room that holds this place, or the place itself when it is a room. */
export const roomOf = (
  places: Place[],
  placeId: string | null
): string | undefined => {
  const place = places.find((candidate) => candidate.id === placeId);
  return place?.parentId ? roomOf(places, place.parentId) : place?.id;
};

/** Something can be ordered once two places share a parent. */
export const canArrange = (places: Place[], roomId: string) => {
  const storage = childrenOf(places, roomId);
  return (
    storage.length > 1 ||
    storage.some((place) => childrenOf(places, place.id).length > 1)
  );
};

export const reorder = (ids: string[], id: string, to: number) => {
  const rest = ids.filter((candidate) => candidate !== id);
  return [...rest.slice(0, to), id, ...rest.slice(to)];
};
