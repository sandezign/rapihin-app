import type { LucideIcon } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";

/** Honest stand-in for a module whose phase has not been built yet. */
export const ModulePlaceholder = ({
  description,
  icon: Icon,
  title,
}: {
  description: MessageKey;
  icon: LucideIcon;
  title: MessageKey;
}) => {
  const { t } = useI18n();
  return (
    <>
      <h1>{t(title)}</h1>
      <div className="card empty enter">
        <span className="tile">
          <Icon aria-hidden size={28} />
        </span>
        <h2>{t("module.soonTitle")}</h2>
        <p className="secondary">{t(description)}</p>
      </div>
    </>
  );
};
