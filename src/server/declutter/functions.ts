import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DECISION_CHOICES, SESSION_ITEMS_MAX } from "@/lib/declutter";
import { CATEGORIES, QUANTITY_MAX } from "@/lib/inventory";
import { ok } from "@/lib/result";
import { getDb, withMember } from "@/server/context";
import {
  cancelRelease,
  confirmRelease,
  decideItem,
  finishFollowUp,
  restoreItem,
  splitItem,
  undoDecision,
} from "./decisions";
import { getCategoryPhotos, getProgress, listActions } from "./progress";
import {
  addToSession,
  findOpenSession,
  getSession,
  startSession,
  updateSession,
} from "./sessions";

const id = z.uuid();
const target = z.object({ id, expectedVersion: z.int().positive() });

export const fetchRoadmap = createServerFn().handler(() =>
  withMember(async (member) => {
    const [progress, session, photos] = await Promise.all([
      getProgress(getDb(), member),
      findOpenSession(getDb(), member),
      getCategoryPhotos(getDb(), member),
    ]);
    return ok({ photos, progress, session });
  })
);

export const fetchActions = createServerFn().handler(() =>
  withMember(async (member) => ok(await listActions(getDb(), member)))
);

export const fetchSession = createServerFn()
  .validator(z.object({ id: z.string() }))
  .handler(({ data }) =>
    withMember((member) => getSession(getDb(), member, data.id))
  );

export const beginSession = createServerFn({ method: "POST" })
  .validator(
    z.object({
      category: z.enum(CATEGORIES).nullable(),
      itemIds: z.array(id).min(1).max(SESSION_ITEMS_MAX),
      requestId: id,
    })
  )
  .handler(({ data }) =>
    withMember((member) => startSession(getDb(), member, data))
  );

export const saveSessionStatus = createServerFn({ method: "POST" })
  .validator(
    z.object({ id, status: z.enum(["completed", "in_progress", "paused"]) })
  )
  .handler(({ data }) =>
    withMember((member) => updateSession(getDb(), member, data))
  );

export const includeInSession = createServerFn({ method: "POST" })
  .validator(z.object({ itemId: id, sessionId: id }))
  .handler(({ data }) =>
    withMember((member) => addToSession(getDb(), member, data))
  );

export const saveDecision = createServerFn({ method: "POST" })
  .validator(
    target.extend({
      decision: z.enum(DECISION_CHOICES),
      reviewOn: z.iso.date().nullable(),
    })
  )
  .handler(({ data }) =>
    withMember((member) => decideItem(getDb(), member, data))
  );

export const takeBackDecision = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => undoDecision(getDb(), member, data))
  );

export const separateItem = createServerFn({ method: "POST" })
  .validator(
    target.extend({
      quantity: z.int().positive().max(QUANTITY_MAX),
      requestId: id,
    })
  )
  .handler(({ data }) =>
    withMember((member) => splitItem(getDb(), member, data))
  );

export const undoRelease = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => cancelRelease(getDb(), member, data))
  );

export const saveRelease = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => confirmRelease(getDb(), member, data))
  );

export const bringBack = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => restoreItem(getDb(), member, data))
  );

export const completeFollowUp = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => finishFollowUp(getDb(), member, data))
  );
