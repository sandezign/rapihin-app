import { Info } from "lucide-react";
import { useI18n } from "@/i18n/provider";

/** D-48: reminds demo visitors on every screen that nothing here is kept. */
export const DemoNotice = () => {
  const { t } = useI18n();
  return (
    <p className="note demo-note">
      <Info aria-hidden size={18} />
      {t("demo.banner")}
    </p>
  );
};
