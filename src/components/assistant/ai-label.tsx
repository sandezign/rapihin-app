import { useRouteContext } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/i18n/provider";

/**
 * Marks anything the assistant wrote (AGENTS.md, D-40): who it came from, and
 * that it is a suggestion to check. Without a Claude key the answers are
 * samples, and the label says so instead (D-46).
 */
export const AiLabel = ({ children }: { children?: ReactNode }) => {
  const { t } = useI18n();
  const { assistant } = useRouteContext({ from: "__root__" });
  const sample = assistant === "sample";
  return (
    <div className="ai-label">
      <span className={`badge ai ${sample ? "sample" : ""}`}>
        <Sparkles aria-hidden size={14} />
        {t(sample ? "assistant.simulated" : "assistant.badge")}
      </span>
      <span className="secondary small">
        {sample
          ? t("assistant.sampleCheck")
          : (children ?? t("assistant.check"))}
      </span>
    </div>
  );
};
