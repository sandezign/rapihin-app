import { createFileRoute } from "@tanstack/react-router";
import { ok } from "@/lib/result";
import { exportHousehold } from "@/server/backup/service";
import { getDb, withMember } from "@/server/context";

/** D-11. Downloads the signed-in member's own view of the household as JSON. */
export const Route = createFileRoute("/api/export")({
  server: {
    handlers: {
      GET: async () => {
        const result = await withMember(async (member) =>
          ok(await exportHousehold(getDb(), member))
        );
        if (!result.ok) {
          return new Response(null, { status: 404 });
        }
        const day = result.data.exportedAt.slice(0, 10);
        return new Response(JSON.stringify(result.data, null, 2), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="rapihin-${day}.json"`,
          },
        });
      },
    },
  },
});
