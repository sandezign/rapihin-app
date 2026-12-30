import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PLACE_NAME_MAX } from "@/lib/inventory";
import { ok } from "@/lib/result";
import { getDb, withMember } from "@/server/context";
import { createPlace, deletePlace, listPlaces, renamePlace } from "./service";

const id = z.uuid();
const name = z.string().trim().min(1).max(PLACE_NAME_MAX);

export const fetchPlaces = createServerFn().handler(() =>
  withMember(async (member) => ok(await listPlaces(getDb(), member)))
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
