import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { CHAT_TURNS_MAX, QUESTION_MAX } from "@/lib/assistant";
import { ITEM_NAME_MAX, NOTES_MAX } from "@/lib/inventory";
import { getDb, withMember } from "@/server/context";
import { getModel } from "./config";
import {
  adviseDecision,
  chat,
  describePhoto,
  searchByQuestion,
  suggestCategory,
} from "./service";

const PHOTO_BYTES_MAX = 4_000_000;
const REPLY_TEXT_MAX = 4000;

const locale = z.enum(LOCALES);

export const askAboutPhoto = createServerFn({ method: "POST" })
  .validator((form: FormData) => {
    if (!(form instanceof FormData)) {
      throw new TypeError("Expected form data");
    }
    return z
      .object({
        locale,
        photo: z
          .instanceof(File)
          .refine((file) => file.size <= PHOTO_BYTES_MAX),
      })
      .parse(Object.fromEntries(form));
  })
  .handler(({ data }) =>
    withMember(async (member) =>
      describePhoto(getDb(), getModel(), member, {
        locale: data.locale,
        photo: new Uint8Array(await data.photo.arrayBuffer()),
      })
    )
  );

export const askForCategory = createServerFn({ method: "POST" })
  .validator(
    z.object({
      locale,
      name: z.string().trim().min(1).max(ITEM_NAME_MAX),
      notes: z.string().trim().max(NOTES_MAX),
    })
  )
  .handler(({ data }) =>
    withMember((member) => suggestCategory(getDb(), getModel(), member, data))
  );

export const askSearch = createServerFn({ method: "POST" })
  .validator(
    z.object({ locale, question: z.string().trim().min(1).max(QUESTION_MAX) })
  )
  .handler(({ data }) =>
    withMember((member) => searchByQuestion(getDb(), getModel(), member, data))
  );

export const askAssistant = createServerFn({ method: "POST" })
  .validator(
    z.object({
      locale,
      turns: z
        .array(
          z.object({
            role: z.enum(["assistant", "user"]),
            text: z.string().trim().min(1).max(REPLY_TEXT_MAX),
          })
        )
        .min(1)
        .max(CHAT_TURNS_MAX)
        .refine(
          (turns) => turns[0]?.role === "user" && turns.at(-1)?.role === "user"
        )
        .refine((turns) =>
          turns.every(
            (turn) =>
              turn.role === "assistant" || turn.text.length <= QUESTION_MAX
          )
        ),
    })
  )
  .handler(({ data }) =>
    withMember((member) => chat(getDb(), getModel(), member, data))
  );

export const askForAdvice = createServerFn({ method: "POST" })
  .validator(z.object({ locale, itemId: z.uuid() }))
  .handler(({ data }) =>
    withMember((member) => adviseDecision(getDb(), getModel(), member, data))
  );
