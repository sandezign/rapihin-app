import { z } from "zod";
import type { Database } from "@/db/client";
import type { Locale } from "@/i18n/config";
import type {
  AssistantAction,
  AssistantKind,
  CategorySuggestion,
  ChatReply,
  ChatTurn,
  DecisionAdvice,
  PhotoDraft,
  SearchAnswer,
  SearchInterpretation,
} from "@/lib/assistant";
import type { DecisionChoice } from "@/lib/declutter";
import { addDays, DECISION_CHOICES, todayIn } from "@/lib/declutter";
import type { ItemSummary, Place } from "@/lib/inventory";
import {
  CATEGORIES,
  CONDITIONS,
  ITEM_NAME_MAX,
  NOTES_MAX,
  QUANTITY_MAX,
} from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import { cleanJpeg } from "@/server/items/jpeg";
import { getItem, listItems } from "@/server/items/service";
import { listPlaces } from "@/server/spaces/service";
import type { AssistantModel, ModelMessage, ModelRequest } from "./model";
import {
  ANY,
  advicePrompt,
  adviceSchema,
  categoryPrompt,
  categorySchema,
  chatPrompt,
  chatSchema,
  NONE,
  photoPrompt,
  photoSchema,
  searchPrompt,
  searchSchema,
} from "./prompts";
import { reserveRequest } from "./usage";

/** Items Claude sees in a chat. Larger households get the most recently changed. */
export const CHAT_CONTEXT_ITEMS = 300;
const SEARCH_TERMS_MAX = 3;
const SEARCH_TERM_MAX = 60;
const SEARCH_RESULTS_MAX = 50;
const REPLY_ITEMS_MAX = 8;
const OTHER_ITEMS_MAX = 5;
const REASON_MAX = 300;
const REPLY_MAX = 2000;
const REVIEW_DAYS = { min: 7, max: 365, fallback: 30 };
const REVIEW_DAYS_MAX = 730;
const ANGLE_BRACKETS = /[<>]/gu;

type Model = AssistantModel | null;

/** Text typed by people cannot close the tags that mark it as data. */
const quote = (text: string) => text.replace(ANGLE_BRACKETS, " ");
const clip = (text: string, max: number) => text.trim().slice(0, max);
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

const textMessage = (text: string): ModelMessage => ({
  role: "user",
  content: [{ type: "text", text }],
});

/**
 * Every feature goes through here: it checks the key, counts the request, calls
 * the model and validates the reply. A reply that fails validation is dropped.
 */
const ask = async <T>(
  db: Database,
  model: Model,
  member: MemberContext,
  kind: AssistantKind,
  request: Omit<ModelRequest, "kind">,
  read: (json: unknown) => T | null
): Promise<Result<T>> => {
  if (!model) {
    return fail("assistant_unavailable");
  }
  if (!(await reserveRequest(db, member, kind))) {
    return fail("assistant_limit");
  }
  const reply = await model.generate({ ...request, kind });
  if (!reply.ok) {
    return fail(
      reply.reason === "declined"
        ? "assistant_declined"
        : "assistant_unavailable"
    );
  }
  const value = read(reply.json);
  return value === null ? fail("assistant_unavailable") : ok(value);
};

const parsed =
  <S extends z.ZodType, T>(schema: S, convert: (data: z.infer<S>) => T) =>
  (json: unknown): T | null => {
    const result = schema.safeParse(json);
    return result.success ? convert(result.data) : null;
  };

const toBase64 = (bytes: Uint8Array) => {
  const CHUNK = 0x80_00;
  let binary = "";
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK));
  }
  return btoa(binary);
};

const describePlaces = (places: Place[]) =>
  places
    .map((place) => `${place.id} | ${quote(place.path.join(" > "))}`)
    .join("\n") || "(none recorded)";

/* AI-02 and IV-02 */

const photoReply = z.object({
  name: z.string(),
  category: z.enum(CATEGORIES),
  condition: z.enum(CONDITIONS),
  quantity: z.number(),
  notes: z.string(),
  confidence: z.enum(["high", "medium", "low"]),
  otherItems: z.array(z.string()),
});

/**
 * Reads one photo and drafts the Add item form. The photo's metadata (place and
 * time it was taken) is removed before it leaves the server.
 */
export const describePhoto = (
  db: Database,
  model: Model,
  member: MemberContext,
  input: { locale: Locale; photo: Uint8Array }
): Promise<Result<PhotoDraft>> => {
  if (!can(member.role, "inventory.edit")) {
    return Promise.resolve(fail("forbidden"));
  }
  const photo = cleanJpeg(input.photo);
  if (!photo) {
    return Promise.resolve(fail("photo_invalid"));
  }
  return ask(
    db,
    model,
    member,
    "photo",
    {
      context: {},
      effort: "medium",
      locale: input.locale,
      schema: photoSchema,
      system: photoPrompt(input.locale),
      messages: [
        {
          role: "user",
          content: [
            { type: "image", mediaType: "image/jpeg", data: toBase64(photo) },
            { type: "text", text: "Fill in the form for the main item." },
          ],
        },
      ],
    },
    parsed(photoReply, (reply) => {
      const name = clip(reply.name, ITEM_NAME_MAX);
      return name
        ? {
            name,
            category: reply.category,
            condition: reply.condition,
            quantity: clamp(reply.quantity, 1, QUANTITY_MAX),
            notes: clip(reply.notes, NOTES_MAX),
            confidence: reply.confidence,
            otherItems: reply.otherItems
              .map((other) => clip(other, ITEM_NAME_MAX))
              .filter(Boolean)
              .slice(0, OTHER_ITEMS_MAX),
          }
        : null;
    })
  );
};

/* IV-04 */

const categoryReply = z.object({
  category: z.enum(CATEGORIES),
  reason: z.string(),
});

export const suggestCategory = (
  db: Database,
  model: Model,
  member: MemberContext,
  input: { locale: Locale; name: string; notes: string }
): Promise<Result<CategorySuggestion>> => {
  if (!can(member.role, "inventory.edit")) {
    return Promise.resolve(fail("forbidden"));
  }
  const notes = input.notes ? `\nNotes: ${quote(input.notes)}` : "";
  return ask(
    db,
    model,
    member,
    "category",
    {
      context: { text: `${input.name} ${input.notes}` },
      effort: "low",
      locale: input.locale,
      schema: categorySchema,
      system: categoryPrompt(input.locale),
      messages: [
        textMessage(`<item>\nName: ${quote(input.name)}${notes}\n</item>`),
      ],
    },
    parsed(categoryReply, (reply) => ({
      category: reply.category,
      reason: clip(reply.reason, REASON_MAX),
    }))
  );
};

/* FD-02 */

const searchReply = z.object({
  terms: z.array(z.string()),
  category: z.union([z.enum(CATEGORIES), z.literal(ANY)]),
  owner: z.enum(["all", "mine", "shared"]),
  place: z.string(),
});

const interpret = (
  reply: z.infer<typeof searchReply>,
  places: Place[]
): SearchInterpretation => {
  const knownPlace = places.some((place) => place.id === reply.place);
  return {
    terms: [
      ...new Set(
        reply.terms.map((term) => clip(term, SEARCH_TERM_MAX)).filter(Boolean)
      ),
    ].slice(0, SEARCH_TERMS_MAX),
    category: reply.category === ANY ? null : reply.category,
    owner: reply.owner,
    // An id Claude made up is ignored rather than trusted.
    placeId: knownPlace || reply.place === NONE ? reply.place : null,
  };
};

/**
 * Claude turns the question into FD-01 and FD-03 filters without seeing any
 * item. The search itself is the ordinary one, so it follows `visibleTo`.
 */
export const searchByQuestion = async (
  db: Database,
  model: Model,
  member: MemberContext,
  input: { locale: Locale; question: string }
): Promise<Result<SearchAnswer>> => {
  const places = await listPlaces(db, member);
  const interpretation = await ask(
    db,
    model,
    member,
    "search",
    {
      context: { places, text: input.question },
      effort: "low",
      locale: input.locale,
      schema: searchSchema,
      system: searchPrompt(input.locale, describePlaces(places)),
      messages: [
        textMessage(`<question>\n${quote(input.question)}\n</question>`),
      ],
    },
    parsed(searchReply, (reply) => interpret(reply, places))
  );
  if (!interpretation.ok) {
    return interpretation;
  }
  const filters = interpretation.data;
  const queries = filters.terms.length ? filters.terms : [""];
  const found = await Promise.all(
    queries.map((query) =>
      listItems(db, member, {
        query,
        owner: filters.owner,
        category: filters.category ?? undefined,
        placeId: filters.placeId ?? undefined,
        limit: SEARCH_RESULTS_MAX,
      })
    )
  );
  const items = new Map<string, ItemSummary>();
  for (const item of found.flatMap((result) => result.items)) {
    items.set(item.id, item);
  }
  return ok({
    interpretation: filters,
    items: [...items.values()].slice(0, SEARCH_RESULTS_MAX),
  });
};

/* AI-01, AI-03 and AI-05 */

const chatReply = z.object({
  reply: z.string(),
  itemIds: z.array(z.string()),
  action: z.object({
    kind: z.enum([NONE, "decide", "move"]),
    itemId: z.string(),
    decision: z.union([z.enum(DECISION_CHOICES), z.literal(NONE)]),
    reviewOn: z.string(),
    placeId: z.string(),
  }),
});

const describeItem = (item: ItemSummary) =>
  [
    item.id,
    quote(item.name),
    item.quantity,
    item.category,
    item.placePath ? quote(item.placePath.join(" > ")) : "no place",
    item.ownerType,
    item.decision === "review_later" && item.reviewOn
      ? `review_later on ${item.reviewOn}`
      : item.decision,
  ].join(" | ");

const reviewDateOr = (date: string, today: string) =>
  date > today && date <= addDays(today, REVIEW_DAYS_MAX)
    ? date
    : addDays(today, REVIEW_DAYS.fallback);

/**
 * Turns Claude's proposal into a step the person can confirm, or nothing. The
 * item must be one this member was shown, and the step one they may take.
 */
const prepareAction = (
  proposal: z.infer<typeof chatReply>["action"],
  context: {
    canEdit: boolean;
    items: Map<string, ItemSummary>;
    places: Place[];
    today: string;
  }
): AssistantAction | null => {
  const item = context.items.get(proposal.itemId);
  if (!(context.canEdit && item) || proposal.kind === NONE) {
    return null;
  }
  if (proposal.kind === "decide") {
    if (proposal.decision === NONE || item.lifecycle !== "active") {
      return null;
    }
    const decision: DecisionChoice = proposal.decision;
    return {
      kind: "decide",
      item,
      decision,
      reviewOn:
        decision === "review_later"
          ? reviewDateOr(proposal.reviewOn, context.today)
          : null,
    };
  }
  const place = context.places.find((entry) => entry.id === proposal.placeId);
  const placeId = place?.id ?? null;
  const placePath = place?.path ?? null;
  const samePlace =
    (item.placePath?.join("\n") ?? null) === (placePath?.join("\n") ?? null);
  if ((proposal.placeId !== NONE && !place) || samePlace) {
    return null;
  }
  return { kind: "move", item, placeId, placePath };
};

export const chat = async (
  db: Database,
  model: Model,
  member: MemberContext,
  input: { locale: Locale; turns: ChatTurn[] }
): Promise<Result<ChatReply>> => {
  const [inventory, places] = await Promise.all([
    listItems(db, member, {
      query: "",
      owner: "all",
      limit: CHAT_CONTEXT_ITEMS,
    }),
    listPlaces(db, member),
  ]);
  const visible = new Map(inventory.items.map((item) => [item.id, item]));
  const partial = inventory.total > inventory.items.length;
  const canEdit = can(member.role, "inventory.edit");
  const today = todayIn(member.timezone);
  return ask(
    db,
    model,
    member,
    "chat",
    {
      context: {
        items: inventory.items,
        places,
        text: input.turns.at(-1)?.text ?? "",
      },
      effort: "medium",
      locale: input.locale,
      schema: chatSchema,
      system: chatPrompt({
        canEdit,
        inventory:
          inventory.items.map(describeItem).join("\n") || "(nothing recorded)",
        locale: input.locale,
        partial,
        places: describePlaces(places),
        today,
      }),
      messages: input.turns.map((turn) =>
        turn.role === "user"
          ? textMessage(`<question>\n${quote(turn.text)}\n</question>`)
          : { role: "assistant", content: [{ type: "text", text: turn.text }] }
      ),
    },
    parsed(chatReply, (reply) => {
      const text = clip(reply.reply, REPLY_MAX);
      if (!text) {
        return null;
      }
      const action = prepareAction(reply.action, {
        canEdit,
        items: visible,
        places,
        today,
      });
      const ids = new Set(
        reply.itemIds.filter((id) => visible.has(id)).slice(0, REPLY_ITEMS_MAX)
      );
      if (action) {
        ids.add(action.item.id);
      }
      return {
        text,
        action,
        partial,
        items: [...ids].flatMap((id) => visible.get(id) ?? []),
      };
    })
  );
};

/* AI-04 */

const adviceReply = z.object({
  decision: z.enum(DECISION_CHOICES),
  reasons: z.array(z.string()),
  questions: z.array(z.string()),
  reviewInDays: z.number(),
});

const shortList = (lines: string[], max: number) =>
  lines
    .map((line) => clip(line, REASON_MAX))
    .filter(Boolean)
    .slice(0, max);

export const adviseDecision = async (
  db: Database,
  model: Model,
  member: MemberContext,
  input: { itemId: string; locale: Locale }
): Promise<Result<DecisionAdvice>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const item = await getItem(db, member, input.itemId);
  if (!item.ok) {
    return item;
  }
  const facts = item.data;
  const decided = facts.events.flatMap((event) =>
    event.type === "decided" && event.decision ? [event.decision] : []
  );
  const description = [
    `Name: ${quote(facts.name)}`,
    `Category: ${facts.category}`,
    `Quantity: ${facts.quantity}`,
    `Condition: ${facts.condition}`,
    `Owner: ${facts.ownerType === "shared" ? "shared by the family" : "personal to this person"}`,
    `Place: ${facts.placePath ? quote(facts.placePath.join(" > ")) : "not recorded"}`,
    `Recorded on: ${new Date(facts.createdAt).toISOString().slice(0, 10)}`,
    `Earlier decisions, newest first: ${decided.join(", ") || "none"}`,
    facts.notes ? `Notes: ${quote(facts.notes)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return ask(
    db,
    model,
    member,
    "advice",
    {
      context: { item: facts },
      effort: "medium",
      locale: input.locale,
      schema: adviceSchema,
      system: advicePrompt(input.locale),
      messages: [textMessage(`<item>\n${description}\n</item>`)],
    },
    parsed(adviceReply, (reply) => {
      const reasons = shortList(reply.reasons, 3);
      return reasons.length
        ? {
            decision: reply.decision,
            reasons,
            questions: shortList(reply.questions, 2),
            reviewInDays:
              reply.decision === "review_later"
                ? clamp(
                    reply.reviewInDays || REVIEW_DAYS.fallback,
                    REVIEW_DAYS.min,
                    REVIEW_DAYS.max
                  )
                : null,
          }
        : null;
    })
  );
};
