import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

/** HM-02, built in Phases 3 and 5 */
export const Route = createFileRoute("/_app/activity")({
  component: () => (
    <ModulePlaceholder
      description="module.activity"
      icon={Bell}
      title="nav.activity"
    />
  ),
});
