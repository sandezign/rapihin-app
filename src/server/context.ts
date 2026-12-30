import { env } from "cloudflare:workers";
import { getRequest } from "@tanstack/react-start/server";
import { createDb } from "@/db/client";
import type { Result } from "@/lib/result";
import { fail } from "@/lib/result";
import { createAuth } from "./auth";
import type { MemberContext } from "./households/service";
import { findWorkspace } from "./households/service";

export const getDb = () => createDb(env.DB);

export const getSessionUser = async () => {
  const request = getRequest();
  const session = await createAuth(request).api.getSession({
    headers: request.headers,
  });
  return session?.user ?? null;
};

/** Runs `work` only for a signed-in, active household member. */
export const withMember = async <T>(
  work: (member: MemberContext) => Promise<Result<T>>
): Promise<Result<T>> => {
  const user = await getSessionUser();
  const workspace = user ? await findWorkspace(getDb(), user.id) : null;
  if (!(user && workspace)) {
    return fail("forbidden");
  }
  return work({
    userId: user.id,
    memberId: workspace.memberId,
    householdId: workspace.id,
    role: workspace.role,
    timezone: workspace.timezone,
  });
};
