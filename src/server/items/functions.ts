import { env } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { IS_DEMO } from "@/lib/build";
import { nextCategory } from "@/lib/declutter";
import {
  CATEGORIES,
  CONDITIONS,
  ITEM_NAME_MAX,
  NOTES_MAX,
  OWNER_TYPES,
  QUANTITY_MAX,
} from "@/lib/inventory";
import { fail, ok } from "@/lib/result";
import { getDb, withMember } from "@/server/context";
import {
  getCategoryPhotos,
  getProgress,
  listActions,
} from "@/server/declutter/progress";
import { addPhoto, removePhoto } from "./photos";
import {
  addQuantity,
  confirmLocation,
  createItem,
  findDuplicates,
  getItem,
  getOverview,
  listItems,
  moveItem,
  undoMove,
  updateItem,
} from "./service";

const PREVIEW_ITEMS = 3;
const MAX_LISTED = 1000;
const QUERY_MAX = 200;
const PHOTO_BYTES_MAX = 4_000_000;

const id = z.uuid();
const target = z.object({ id, expectedVersion: z.int().positive() });
const itemName = z.string().trim().min(1).max(ITEM_NAME_MAX);
const fields = z.object({
  name: itemName,
  category: z.enum(CATEGORIES),
  condition: z.enum(CONDITIONS),
  ownerType: z.enum(OWNER_TYPES),
  quantity: z.int().positive().max(QUANTITY_MAX),
  notes: z.string().trim().max(NOTES_MAX),
});

export const fetchItems = createServerFn()
  .validator(
    z.object({
      query: z.string().max(QUERY_MAX),
      owner: z.enum(["all", "mine", "shared"]),
      category: z.enum(CATEGORIES).optional(),
      status: z.enum(["archived", "owned", "reviewable"]).optional(),
      placeId: z.union([id, z.literal("none")]).optional(),
      limit: z.int().positive().max(MAX_LISTED),
    })
  )
  .handler(({ data }) =>
    withMember(async (member) => ok(await listItems(getDb(), member, data)))
  );

export const fetchHome = createServerFn().handler(() =>
  withMember(async (member) => {
    const db = getDb();
    const [overview, progress, actions, photos, unplaced] = await Promise.all([
      getOverview(db, member),
      getProgress(db, member),
      listActions(db, member),
      getCategoryPhotos(db, member),
      listItems(db, member, {
        query: "",
        owner: "all",
        placeId: "none",
        limit: PREVIEW_ITEMS,
      }),
    ]);
    const next = nextCategory(progress);
    // Items that still need a review come first.
    const waiting = next
      ? await listItems(db, member, {
          query: "",
          owner: "all",
          category: next.category,
          status: "reviewable",
          limit: Math.min(PREVIEW_ITEMS, next.total - next.reviewed),
        })
      : null;
    return ok({
      actions,
      next: next ? { ...next, items: waiting?.items ?? [] } : null,
      overview,
      photos,
      progress,
      unplaced: unplaced.items,
    });
  })
);

export const fetchItem = createServerFn()
  .validator(z.object({ id: z.string() }))
  .handler(({ data }) =>
    withMember((member) => getItem(getDb(), member, data.id))
  );

export const checkDuplicates = createServerFn({ method: "POST" })
  .validator(z.object({ name: itemName }))
  .handler(({ data }) =>
    withMember(async (member) =>
      ok(await findDuplicates(getDb(), member, data.name))
    )
  );

export const saveNewItem = createServerFn({ method: "POST" })
  .validator(fields.extend({ placeId: id.nullable(), requestId: id }))
  .handler(({ data }) =>
    withMember((member) => createItem(getDb(), member, data))
  );

export const saveItem = createServerFn({ method: "POST" })
  .validator(fields.extend(target.shape))
  .handler(({ data }) =>
    withMember((member) => updateItem(getDb(), member, data))
  );

export const addToItem = createServerFn({ method: "POST" })
  .validator(target.extend({ quantity: fields.shape.quantity }))
  .handler(({ data }) =>
    withMember((member) => addQuantity(getDb(), member, data))
  );

export const relocateItem = createServerFn({ method: "POST" })
  .validator(target.extend({ placeId: id.nullable() }))
  .handler(({ data }) =>
    withMember((member) => moveItem(getDb(), member, data))
  );

export const takeBackMove = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => undoMove(getDb(), member, data))
  );

export const confirmFound = createServerFn({ method: "POST" })
  .validator(target)
  .handler(({ data }) =>
    withMember((member) => confirmLocation(getDb(), member, data))
  );

const photoFile = z
  .instanceof(File)
  .refine((file) => file.size <= PHOTO_BYTES_MAX);
const photoForm = z.object({ itemId: id, full: photoFile, thumb: photoFile });

export const uploadPhoto = createServerFn({ method: "POST" })
  .validator((form: FormData) => {
    if (!(form instanceof FormData)) {
      throw new TypeError("Expected form data");
    }
    return photoForm.parse(Object.fromEntries(form));
  })
  .handler(({ data }) =>
    withMember(async (member) => {
      // The demo has no photo storage (D-48).
      if (IS_DEMO) {
        return fail("forbidden");
      }
      const [full, thumb] = await Promise.all([
        data.full.arrayBuffer(),
        data.thumb.arrayBuffer(),
      ]);
      return addPhoto(getDb(), env.PHOTOS, member, {
        itemId: data.itemId,
        full: new Uint8Array(full),
        thumb: new Uint8Array(thumb),
      });
    })
  );

export const deletePhoto = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(({ data }) =>
    withMember((member) => removePhoto(getDb(), env.PHOTOS, member, data.id))
  );
