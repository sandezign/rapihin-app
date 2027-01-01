import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PLACE_NAME_MAX } from "@/lib/inventory";
import { ok } from "@/lib/result";
import { getDb, withMember } from "@/server/context";
import { listItems } from "@/server/items/service";
import {
  arrangePlaces,
  createPlace,
  deletePlace,
  listPlaces,
  renamePlace,
} from "./service";

const id = z.uuid();
/** Enough for a large home. Counts on each place stay exact beyond it. */
const ITEMS_SHOWN = 1000;
const PLACES_MAX = 500;

const name = z.string().trim().min(1).max(PLACE_NAME_MAX);

export const fetchPlaces = createServerFn().handler(() =>
  withMember(async (member) => ok(await listPlaces(getDb(), member)))
);

/** SP-01. Every place with the items in it that the member can see. */
export const fetchSpaces = createServerFn().handler(() =>
  withMember(async (member) => {
    const db = getDb();
    const everything = { query: "", owner: "all", limit: ITEMS_SHOWN } as const;
    const [places, found, unplaced] = await Promise.all([
      listPlaces(db, member),
      listItems(db, member, everything),
      listItems(db, member, { ...everything, placeId: "none" }),
    ]);
    return ok({ items: found.items, places, unplaced });
  })
);

export const saveOrder = createServerFn({ method: "POST" })
  .validator(
    z.object({
      parentId: id,
      places: z
        .array(z.object({ id, expectedVersion: z.int().positive() }))
        .min(2)
        .max(PLACES_MAX),
    })
  )
  .handler(({ data }) =>
    withMember((member) => arrangePlaces(getDb(), member, data))
  );

export const savePlace = createServerFn({ method: "POST" })
  .validator(z.object({ name, parentId: id.nullable(), requestId: id }))
  .handler(({ data }) =>
    withMember((member) => createPlace(getDb(), member, data))
  );

export const updatePlaceName = createServerFn({ method: "POST" })
  .validator(z.object({ id, name, expectedVersion: z.int().positive() }))
  .handler(({ data }) =>
    withMember((member) => renamePlace(getDb(), member, data))
  );

export const removePlace = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(({ data }) =>
    withMember((member) => deletePlace(getDb(), member, data.id))
  );
