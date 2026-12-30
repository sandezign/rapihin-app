import { and, eq, sql } from "drizzle-orm";
import { runAtomically } from "@/db/batch";
import type { Database } from "@/db/client";
import { itemPhotos, items } from "@/db/schema";
import { PHOTOS_MAX } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { fail, ok } from "@/lib/result";
import { can } from "@/lib/roles";
import type { MemberContext } from "@/server/households/service";
import { cleanJpeg } from "./jpeg";
import { recordEvent } from "./service";
import { NOT_ARCHIVED, visibleTo } from "./visibility";

export type PhotoSize = "full" | "thumb";

const objectKey = (
  photo: { householdId: string; id: string; itemId: string },
  size: PhotoSize
) => `${photo.householdId}/${photo.itemId}/${photo.id}-${size}.jpg`;

const JPEG = { httpMetadata: { contentType: "image/jpeg" } };

/** IV-06. The files are stored first and removed again if the record is refused. */
export const addPhoto = async (
  db: Database,
  bucket: R2Bucket,
  member: MemberContext,
  input: { full: Uint8Array; itemId: string; thumb: Uint8Array }
): Promise<Result<{ id: string }>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const [item] = await db
    .select({
      photos: sql<number>`(select count(*) from item_photos where item_id = items.id)`,
    })
    .from(items)
    .where(and(eq(items.id, input.itemId), visibleTo(member), NOT_ARCHIVED));
  if (!item) {
    return fail("not_found");
  }
  if (item.photos >= PHOTOS_MAX) {
    return fail("photo_limit");
  }
  const full = cleanJpeg(input.full);
  const thumb = cleanJpeg(input.thumb);
  if (!(full && thumb)) {
    return fail("photo_invalid");
  }

  const photo = {
    id: crypto.randomUUID(),
    householdId: member.householdId,
    itemId: input.itemId,
  };
  const keys = [objectKey(photo, "full"), objectKey(photo, "thumb")];
  const now = Date.now();
  let saved = false;
  try {
    await Promise.all([
      bucket.put(objectKey(photo, "full"), full, JPEG),
      bucket.put(objectKey(photo, "thumb"), thumb, JPEG),
    ]);
    const [inserted] = await runAtomically(db, [
      sql`
        insert into ${itemPhotos} (id, household_id, item_id, uploaded_by_member_id, created_at)
        select ${photo.id}, items.household_id, items.id, ${member.memberId}, ${now}
        from ${items}
        where items.id = ${input.itemId} and ${visibleTo(member)} and ${NOT_ARCHIVED}
          and (select count(*) from item_photos where item_id = items.id) < ${PHOTOS_MAX}`,
      recordEvent(member, input.itemId, "photo_added", now),
    ]);
    saved = inserted === 1;
  } finally {
    if (!saved) {
      await bucket.delete(keys);
    }
  }
  return saved ? ok({ id: photo.id }) : fail("photo_limit");
};

const findPhoto = async (db: Database, member: MemberContext, id: string) => {
  const [photo] = await db
    .select({
      id: itemPhotos.id,
      householdId: itemPhotos.householdId,
      itemId: itemPhotos.itemId,
    })
    .from(itemPhotos)
    .innerJoin(items, eq(items.id, itemPhotos.itemId))
    .where(and(eq(itemPhotos.id, id), visibleTo(member)));
  return photo;
};

export const readPhoto = async (
  db: Database,
  bucket: R2Bucket,
  member: MemberContext,
  input: { id: string; size: PhotoSize }
): Promise<ReadableStream | null> => {
  const photo = await findPhoto(db, member, input.id);
  const object = photo && (await bucket.get(objectKey(photo, input.size)));
  return object?.body ?? null;
};

export const removePhoto = async (
  db: Database,
  bucket: R2Bucket,
  member: MemberContext,
  id: string
): Promise<Result<null>> => {
  if (!can(member.role, "inventory.edit")) {
    return fail("forbidden");
  }
  const photo = await findPhoto(db, member, id);
  if (!photo) {
    return fail("not_found");
  }
  await runAtomically(db, [
    sql`delete from ${itemPhotos} where id = ${photo.id}`,
    recordEvent(member, photo.itemId, "photo_removed", Date.now()),
  ]);
  await bucket.delete([objectKey(photo, "full"), objectKey(photo, "thumb")]);
  return ok(null);
};
