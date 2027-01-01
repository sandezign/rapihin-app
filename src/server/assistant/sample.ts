import type { Locale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { translate } from "@/i18n/translate";
import type { DecisionChoice } from "@/lib/declutter";
import type { Category, ItemSummary, Place } from "@/lib/inventory";
import type { AssistantModel, ModelRequest } from "./model";
import { ANY, NONE } from "./prompts";

/**
 * Made-up answers for trying the app without a Claude API key (D-46). They are
 * built from the same records Claude would see and follow the same reply
 * shapes, so the service validates them the same way. Nothing here is AI.
 */

const WORD = /[\p{L}\p{N}]+/gu;
const MIN_WORD = 3;
const MAX_TERMS = 2;
const MAX_ITEMS = 8;
const REVIEW_DAYS = 30;

const STOP_WORDS = new Set([
  "ada",
  "apa",
  "aku",
  "and",
  "any",
  "are",
  "berapa",
  "bisa",
  "can",
  "dan",
  "dengan",
  "did",
  "dimana",
  "does",
  "for",
  "have",
  "how",
  "ini",
  "itu",
  "kamu",
  "kita",
  "many",
  "mana",
  "milik",
  "much",
  "our",
  "punya",
  "saya",
  "the",
  "this",
  "untuk",
  "what",
  "where",
  "which",
  "yang",
  "you",
]);

const CATEGORY_WORDS: [Category, string[]][] = [
  [
    "clothing",
    [
      "baju",
      "kaos",
      "kemeja",
      "celana",
      "rok",
      "jaket",
      "sepatu",
      "tas",
      "shirt",
      "pants",
      "dress",
      "jacket",
      "shoe",
      "shoes",
      "bag",
      "clothes",
    ],
  ],
  [
    "books",
    ["buku", "novel", "komik", "majalah", "book", "books", "comic", "magazine"],
  ],
  [
    "papers",
    [
      "kertas",
      "dokumen",
      "paspor",
      "surat",
      "akta",
      "ijazah",
      "kwitansi",
      "garansi",
      "paper",
      "papers",
      "document",
      "passport",
      "letter",
      "receipt",
      "warranty",
      "certificate",
    ],
  ],
  [
    "sentimental",
    [
      "foto",
      "album",
      "kenangan",
      "hadiah",
      "photo",
      "photos",
      "keepsake",
      "gift",
      "souvenir",
    ],
  ],
  [
    "komono",
    [
      "selimut",
      "handuk",
      "piring",
      "gelas",
      "panci",
      "mainan",
      "kabel",
      "blanket",
      "towel",
      "plate",
      "cup",
      "pan",
      "toy",
      "cable",
      "charger",
      "lamp",
      "lampu",
    ],
  ],
];

const DECISION_WORDS: [DecisionChoice, string[]][] = [
  ["donate", ["donasi", "donasikan", "sumbang", "sumbangkan", "donate"]],
  ["sell", ["jual", "sell"]],
  ["discard", ["buang", "discard", "throw"]],
  ["recycle", ["daur", "recycle"]],
  ["repair", ["perbaiki", "repair", "fix"]],
  ["review_later", ["nanti", "later"]],
  ["keep", ["simpan", "keep"]],
];

const MOVE_WORDS = ["pindah", "pindahkan", "taruh", "move", "put"];

/**
 * English words for the Indonesian names of the sample items (D-47, D-48), so
 * the English example question, "Where is the passport?", finds "Paspor".
 * Only the sample answers use this; Claude translates on its own.
 */
const INDONESIAN: Record<string, string> = {
  blanket: "selimut",
  book: "buku",
  books: "buku",
  cable: "kabel",
  electricity: "listrik",
  fan: "kipas",
  fridge: "kulkas",
  grandma: "nenek",
  grandmother: "nenek",
  jacket: "jaket",
  letter: "surat",
  magazine: "majalah",
  magazines: "majalah",
  passport: "paspor",
  photo: "foto",
  photos: "foto",
  raincoat: "jaket",
  receipt: "kwitansi",
  recipe: "resep",
  recipes: "resep",
  shirt: "kaus",
  shoes: "sepatu",
  toy: "mainan",
  toys: "mainan",
  warranty: "garansi",
  wedding: "pernikahan",
};

/** The words, each followed by its Indonesian word when that differs. */
const withIndonesian = (words: string[]) => [
  ...new Set(
    words.flatMap((word) => {
      const indonesian = INDONESIAN[word];
      return indonesian ? [word, indonesian] : [word];
    })
  ),
];

const wordsOf = (text = "") =>
  (text.toLowerCase().match(WORD) ?? []).filter(
    (word) => word.length >= MIN_WORD && !STOP_WORDS.has(word)
  );

const categoryOf = (words: string[]) => {
  for (const [category, keywords] of CATEGORY_WORDS) {
    const word = words.find((entry) => keywords.includes(entry));
    if (word) {
      return { category, word };
    }
  }
  return null;
};

/** The place whose own name appears in the words, the most specific first. */
const placeIn = (words: string[], places: Place[] = []) =>
  [...places]
    .sort((a, b) => b.path.length - a.path.length)
    .find((place) => wordsOf(place.name).every((part) => words.includes(part)));

const say = (locale: Locale, key: MessageKey, variables = {}) =>
  translate(locale, key, variables);

const photo = (request: ModelRequest) => ({
  name: say(request.locale, "sample.photo.name"),
  category: "uncategorized",
  condition: "unknown",
  quantity: 1,
  notes: say(request.locale, "sample.photo.notes"),
  confidence: "low",
  otherItems: [],
});

const category = (request: ModelRequest) => {
  const found = categoryOf(wordsOf(request.context.text));
  return found
    ? {
        category: found.category,
        reason: say(request.locale, "sample.category.reason", {
          word: found.word,
        }),
      }
    : {
        category: "komono",
        reason: say(request.locale, "sample.category.fallback"),
      };
};

const search = (request: ModelRequest) => {
  const words = wordsOf(request.context.text);
  const place = placeIn(words, request.context.places);
  const placeWords = new Set(place ? wordsOf(place.name) : []);
  return {
    terms: withIndonesian(
      words.filter((word) => !placeWords.has(word)).slice(0, MAX_TERMS)
    ),
    category: ANY,
    owner: words.some((word) => ["punyaku", "mine"].includes(word))
      ? "mine"
      : "all",
    place: place?.id ?? ANY,
  };
};

const matching = (items: ItemSummary[], words: string[]) =>
  items.filter((item) => {
    const name = item.name.toLowerCase();
    return words.some((word) => name.includes(word));
  });

const NO_ACTION = {
  kind: NONE,
  itemId: "",
  decision: NONE,
  reviewOn: "",
  placeId: "",
};

/** A decision or a move, when the question asks for one about one item. */
const actionFor = (
  words: string[],
  item: ItemSummary | undefined,
  places: Place[] = []
) => {
  if (!item) {
    return NO_ACTION;
  }
  const decision = DECISION_WORDS.find(([, keywords]) =>
    words.some((word) => keywords.includes(word))
  )?.[0];
  const place = placeIn(words, places);
  if (place && words.some((word) => MOVE_WORDS.includes(word))) {
    return { ...NO_ACTION, kind: "move", itemId: item.id, placeId: place.id };
  }
  return decision
    ? { ...NO_ACTION, kind: "decide", itemId: item.id, decision }
    : NO_ACTION;
};

const chat = (request: ModelRequest) => {
  const { locale } = request;
  const items = request.context.items ?? [];
  const words = wordsOf(request.context.text);
  const found = matching(items, withIndonesian(words)).slice(0, MAX_ITEMS);
  const action =
    found.length === 1
      ? actionFor(words, found[0], request.context.places)
      : NO_ACTION;
  let reply: string;
  if (!items.length) {
    reply = say(locale, "sample.chat.empty");
  } else if (action.kind !== NONE && found[0]) {
    reply = say(locale, "sample.chat.action", { name: found[0].name });
  } else if (found.length) {
    reply = say(locale, "sample.chat.found", {
      names: found.map((item) => item.name).join(", "),
    });
  } else if (words.length) {
    reply = say(locale, "sample.chat.none");
  } else {
    reply = say(locale, "sample.chat.summary", { count: items.length });
  }
  return { reply, itemIds: found.map((item) => item.id), action };
};

const advice = (request: ModelRequest) => {
  const { item } = request.context;
  let decision: DecisionChoice = "review_later";
  if (item?.condition === "damaged") {
    decision = "repair";
  } else if (item?.category === "papers" || item?.category === "sentimental") {
    decision = "keep";
  }
  return {
    decision,
    reasons: [say(request.locale, `sample.advice.${decision}`)],
    questions: [say(request.locale, "sample.advice.question")],
    reviewInDays: decision === "review_later" ? REVIEW_DAYS : 0,
  };
};

const SAMPLES: Record<
  ModelRequest["kind"],
  (request: ModelRequest) => unknown
> = { photo, category, search, chat, advice };

export const createSampleModel = (): AssistantModel => ({
  generate: (request) =>
    Promise.resolve({ ok: true, json: SAMPLES[request.kind](request) }),
});
