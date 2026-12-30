import { createFileRoute } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { ModulePlaceholder } from "@/components/module-placeholder";

/** AI-01, built in Phase 4 */
export const Route = createFileRoute("/_app/assistant")({
  component: () => (
    <ModulePlaceholder
      description="module.assistant"
      icon={Sparkles}
      title="nav.assistant"
    />
  ),
});
