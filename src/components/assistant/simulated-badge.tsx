import { useI18n } from "@/i18n/provider";

/** Marks every result that comes from the simulated assistant. */
export const SimulatedBadge = () => {
  const { t } = useI18n();
  return <span className="simulated">{t("assistant.simulated")}</span>;
};
