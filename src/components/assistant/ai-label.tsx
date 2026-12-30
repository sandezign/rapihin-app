import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/i18n/provider";

/**
 * Marks anything the assistant wrote (AGENTS.md, D-29): who it came from, and
 * that it is a suggestion to check. Every assistant result shows it.
 */
export const AiLabel = ({ children }: { children?: ReactNode }) => {
  const { t } = useI18n();
  return (
    <div className="ai-label">
      <span className="badge ai">
        <Sparkles aria-hidden size={14} />
        {t("assistant.badge")}
      </span>
      <span className="secondary small">
        {children ?? t("assistant.check")}
      </span>
    </div>
  );
};
