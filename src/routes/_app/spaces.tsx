import { createFileRoute } from "@tanstack/react-router";
import { LayoutGrid } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

/** SP-01, built in Phase 2 */
export const Route = createFileRoute("/_app/spaces")({
  component: () => (
    <ModulePlaceholder
      description="module.spaces"
      icon={LayoutGrid}
      title="nav.spaces"
    />
  ),
});
