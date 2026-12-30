import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { user as userTable } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { DEFAULT_LOCALE, isLocale, LOCALES } from "@/i18n/config";
import type { AssistantMode } from "@/lib/assistant";
import { fail, ok } from "@/lib/result";
import { assistantMode } from "./assistant/config";
import { isGoogleConfigured } from "./auth";
import { getDb, getSessionUser, withMember } from "./context";
import type { Workspace } from "./households/service";
import {
  createHousehold,
  findWorkspace,
  listMembers,
  renameHousehold,
} from "./households/service";

const LOCALE_COOKIE = "rapihin_locale";
const ONE_YEAR_SECONDS = 31_536_000;
const HOUSEHOLD_NAME_MAX = 60;

const householdName = z.string().trim().min(1).max(HOUSEHOLD_NAME_MAX);

export interface AppContext {
  /** Whether the assistant calls Claude or gives sample answers (D-46). */
  assistant: AssistantMode;
  googleSignIn: boolean;
  locale: Locale;
  user: { email: string; name: string } | null;
  workspace: Workspace | null;
}

/** Everything the shell needs: who is signed in, their household and language. */
export const getAppContext = createServerFn().handler(
  async (): Promise<AppContext> => {
    const user = await getSessionUser();
    const saved = user?.preferredLocale ?? getCookie(LOCALE_COOKIE);
    return {
      locale: isLocale(saved) ? saved : DEFAULT_LOCALE,
      user: user && { name: user.name, email: user.email },
      workspace: user ? await findWorkspace(getDb(), user.id) : null,
      googleSignIn: isGoogleConfigured,
      assistant: assistantMode,
    };
  }
);

export const saveLocale = createServerFn({ method: "POST" })
  .validator(z.object({ locale: z.enum(LOCALES) }))
  .handler(async ({ data }) => {
    setCookie(LOCALE_COOKIE, data.locale, {
      path: "/",
      maxAge: ONE_YEAR_SECONDS,
      sameSite: "lax",
      secure: !import.meta.env.DEV,
    });
    const user = await getSessionUser();
    if (user) {
      await getDb()
        .update(userTable)
        .set({ preferredLocale: data.locale, updatedAt: new Date() })
        .where(eq(userTable.id, user.id));
    }
  });

export const createFamilySpace = createServerFn({ method: "POST" })
  .validator(z.object({ name: householdName, requestId: z.uuid() }))
  .handler(async ({ data }) => {
    const user = await getSessionUser();
    return user ? createHousehold(getDb(), user.id, data) : fail("forbidden");
  });

export const renameFamilySpace = createServerFn({ method: "POST" })
  .validator(
    z.object({ name: householdName, expectedVersion: z.int().positive() })
  )
  .handler(({ data }) =>
    withMember((member) => renameHousehold(getDb(), member, data))
  );

export const getMembers = createServerFn().handler(() =>
  withMember(async (member) => ok(await listMembers(getDb(), member)))
);
