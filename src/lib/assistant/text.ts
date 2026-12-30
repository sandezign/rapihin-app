/**
 * Text helpers for the simulated assistant. Everything here is rule-based and
 * runs the same way in the browser and on the server: no model, no network.
 */

const WHITESPACE = /\s+/u;
const PUNCTUATION = /[?!.,;:"“”'’()]/gu;

export const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(PUNCTUATION, " ")
    .trim()
    .split(WHITESPACE)
    .filter(Boolean)
    .join(" ");

export const words = (text: string) => {
  const normalized = normalize(text);
  return normalized ? normalized.split(" ") : [];
};

/** Words that carry no meaning for a search, in Indonesian and English. */
export const FILLER = new Set([
  // English
  "a",
  "an",
  "the",
  "is",
  "are",
  "was",
  "my",
  "our",
  "of",
  "for",
  "please",
  "where",
  "find",
  "search",
  "show",
  "me",
  "all",
  "any",
  "i",
  "do",
  "we",
  "have",
  "can",
  "you",
  "it",
  "at",
  "in",
  "on",
  "inside",
  "dalam",
  "items",
  "item",
  "things",
  "stuff",
  // Indonesian
  "di",
  "mana",
  "dimana",
  "manakah",
  "ada",
  "yang",
  "itu",
  "ini",
  "cari",
  "carikan",
  "tunjukkan",
  "tampilkan",
  "tolong",
  "dong",
  "ya",
  "kah",
  "aku",
  "saya",
  "kita",
  "kami",
  "semua",
  "barang",
  "barangku",
  "punya",
  "nya",
  "sih",
  "deh",
]);

/** Words that limit a search to the person's own items. */
export const MINE = new Set([
  "mine",
  "personal",
  "milikku",
  "punyaku",
  "pribadi",
  "pribadiku",
]);

/** Words that limit a search to shared items. */
export const SHARED = new Set(["shared", "family", "bersama", "keluarga"]);
