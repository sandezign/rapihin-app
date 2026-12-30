import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getDb, withMember } from "@/server/context";
import { adviseOn, interpretSearch, respond } from "./service";

const MESSAGE_MAX = 300;
const message = z.string().trim().min(1).max(MESSAGE_MAX);

export const askAssistant = createServerFn({ method: "POST" })
  .validator(z.object({ message }))
  .handler(({ data }) =>
    withMember((member) => respond(getDb(), member, data.message))
  );

export const planItemSearch = createServerFn()
  .validator(z.object({ text: message }))
  .handler(({ data }) =>
    withMember((member) => interpretSearch(getDb(), member, data.text))
  );

export const adviseOnItem = createServerFn({ method: "POST" })
  .validator(z.object({ itemId: z.uuid() }))
  .handler(({ data }) =>
    withMember((member) => adviseOn(getDb(), member, data.itemId))
  );
