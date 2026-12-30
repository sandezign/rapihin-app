import type { Category, Place } from "@/lib/inventory";
import { CATEGORIES } from "@/lib/inventory";
import { FILLER, MINE, normalize, SHARED, words } from "./text";

/** FD-02. A plain-language request turned into the filters the item list already has. */
export interface SearchPlan {
  category?: Category;
  owner: "all" | "mine" | "shared";
  placeId?: string;
  /** Words still to match against item names. */
  query: string;
}

export type Intent =
  | {
      type: "add";
      name: string;
      placeId?: string;
      /** A place the person named that does not exist. */
      placeText?: string;
      quantity: number;
    }
  | { type: "count"; search: SearchPlan }
  | { type: "decide"; search: SearchPlan }
  | { type: "find"; search: SearchPlan }
  | { type: "help" }
  | { type: "move"; search: SearchPlan; place: Place | null; placeText: string }
  | { type: "review" };

/** Category names and plurals, in both languages, that filter by category. */
const CATEGORY_WORDS: Record<string, Category> = {
  clothing: "clothing",
  clothes: "clothing",
  pakaian: "clothing",
  books: "books",
  book: "books",
  buku: "books",
  papers: "papers",
  documents: "papers",
  kertas: "papers",
  dokumen: "papers",
  komono: "komono",
  sentimental: "sentimental",
  kenangan: "sentimental",
};

const QUANTITY_MAX = 999;
const NUMBER = /^\d{1,3}$/u;
const NUMBER_WORDS: Record<string, number> = {
  satu: 1,
  sebuah: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
};

/** The longest place name found in the text, so "kamar tidur utama" wins over "kamar". */
const findPlace = (text: string, places: Place[]) => {
  const padded = ` ${normalize(text)} `;
  let best: { place: Place; name: string } | null = null;
  for (const place of places) {
    const name = normalize(place.name);
    if (
      name &&
      padded.includes(` ${name} `) &&
      (!best || name.length > best.name.length)
    ) {
      best = { place, name };
    }
  }
  return best;
};

const without = (text: string, part: string) =>
  ` ${normalize(text)} `.replace(` ${part} `, " ").trim();

export const planSearch = (text: string, places: Place[]): SearchPlan => {
  const found = findPlace(text, places);
  const rest = found ? without(text, found.name) : normalize(text);
  let category: Category | undefined;
  let owner: SearchPlan["owner"] = "all";
  const terms: string[] = [];
  for (const word of words(rest)) {
    if (MINE.has(word)) {
      owner = "mine";
    } else if (SHARED.has(word)) {
      owner = "shared";
    } else if (CATEGORY_WORDS[word] && !category) {
      category = CATEGORY_WORDS[word];
    } else if (!FILLER.has(word)) {
      terms.push(word);
    }
  }
  return {
    owner,
    query: terms.join(" "),
    ...(category ? { category } : {}),
    ...(found ? { placeId: found.place.id } : {}),
  };
};

const MOVE =
  /^(?:tolong\s+)?(?:pindahkan|pindah|taruh|move|put)\s+(?<what>.+?)\s+(?:ke dalam|ke|to|into|in)\s+(?<where>.+)$/u;
const ADD =
  /^(?:tolong\s+)?(?:tambahkan|tambah|catat|catatkan|add|record)\s+(?<what>.+)$/u;
const ADD_PLACE =
  /^(?<what>.+?)\s+(?:ke dalam|ke|di|to|into|in)\s+(?<where>.+)$/u;
const COUNT =
  /^(?:berapa(?:\s+banyak|\s+jumlah)?|how many|how much)\s+(?<what>.+)$/u;
const DECIDE =
  /^(?:should i|haruskah aku|haruskah saya|apakah aku harus|apakah saya harus|perlukah|bantu(?:\s+aku)?\s+putuskan|help me decide(?:\s+on|\s+about)?)\s+(?:keep|simpan|menyimpan|buang|membuang|donate|donasikan)?\s*(?<what>.+?)(?:\s+(?:or|atau)\s+.+)?$/u;
const KEEP_OR = /^(?:keep|simpan)\s+(?:or|atau)\s+\w+\s+(?<what>.+)$/u;
const REVIEW =
  /(?:needs? review|to review|perlu ditinjau|perlu dicek|perlu dirapikan|apa yang (?:harus|perlu)|what should i (?:do|tidy)|what needs)/u;
const HELP =
  /^(?:help|bantuan|halo|hai|hi|hello|apa yang bisa|thanks|thank you|terima kasih|makasih|ok|oke)/u;

const parseQuantity = (text: string) => {
  const [first, ...rest] = words(text);
  if (!first) {
    return { quantity: 1, name: "" };
  }
  const number = NUMBER.test(first) ? Number(first) : NUMBER_WORDS[first];
  return number && rest.length
    ? {
        quantity: Math.min(Math.max(number, 1), QUANTITY_MAX),
        name: rest.join(" "),
      }
    : { quantity: 1, name: words(text).join(" ") };
};

const parseAdd = (body: string, places: Place[]): Intent => {
  const groups = ADD_PLACE.exec(body)?.groups;
  const found = groups?.where ? findPlace(groups.where, places) : null;
  // The words after "ke" or "to" are where it goes, even when that place is
  // unknown: they never become part of the item's name.
  const { name, quantity } = parseQuantity(groups?.what ?? body);
  if (found) {
    return { type: "add", name, quantity, placeId: found.place.id };
  }
  return groups?.where
    ? { type: "add", name, quantity, placeText: groups.where }
    : { type: "add", name, quantity };
};

/** AI-01. Reads one message and decides what the person is asking for. */
export const readIntent = (message: string, places: Place[]): Intent => {
  const text = normalize(message);
  if (!text) {
    return { type: "help" };
  }
  const move = MOVE.exec(text)?.groups;
  if (move?.what && move.where) {
    const found = findPlace(move.where, places);
    return {
      type: "move",
      search: planSearch(move.what, places),
      place: found?.place ?? null,
      placeText: move.where,
    };
  }
  const add = ADD.exec(text)?.groups;
  if (add?.what) {
    return parseAdd(add.what, places);
  }
  const decide = (DECIDE.exec(text) ?? KEEP_OR.exec(text))?.groups;
  if (decide?.what) {
    return { type: "decide", search: planSearch(decide.what, places) };
  }
  const count = COUNT.exec(text)?.groups;
  if (count?.what) {
    return { type: "count", search: planSearch(count.what, places) };
  }
  if (REVIEW.test(text)) {
    return { type: "review" };
  }
  if (HELP.test(text)) {
    return { type: "help" };
  }
  const search = planSearch(text, places);
  return search.query || search.category || search.placeId
    ? { type: "find", search }
    : { type: "help" };
};

export const isCategory = (value: string): value is Category =>
  (CATEGORIES as readonly string[]).includes(value);
