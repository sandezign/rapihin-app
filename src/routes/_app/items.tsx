import { createFileRoute } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

/** IV-01, built in Phase 2 */
export const Route = createFileRoute("/_app/items")({
  component: () => (
    <ModulePlaceholder
      description="module.items"
      icon={Package}
      title="nav.items"
    />
  ),
});
