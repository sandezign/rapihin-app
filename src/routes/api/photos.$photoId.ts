import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { fail, ok } from "@/lib/result";
import { getDb, withMember } from "@/server/context";
import { readPhoto } from "@/server/items/photos";

/** Photos are only ever served here, after the same check as the item itself. */
export const Route = createFileRoute("/api/photos/$photoId")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const size =
          new URL(request.url).searchParams.get("size") === "thumb"
            ? "thumb"
            : "full";
        const photo = await withMember(async (member) => {
          const body = await readPhoto(getDb(), env.PHOTOS, member, {
            id: params.photoId,
            size,
          });
          return body ? ok(body) : fail("not_found");
        });
        return photo.ok
          ? new Response(photo.data, {
              headers: { "Content-Type": "image/jpeg" },
            })
          : new Response(null, { status: 404 });
      },
    },
  },
});
