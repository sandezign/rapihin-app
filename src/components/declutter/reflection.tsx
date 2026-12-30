import { useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { useI18n } from "@/i18n/provider";

const USES = ["week", "month", "year"] as const;
const MEANINGS = ["joy", "useful", "none"] as const;

/** DC-04. Prompts to think with. The answers never leave the device. */
export const Reflection = () => {
  const { t } = useI18n();
  const [use, setUse] = useState<(typeof USES)[number] | null>(null);
  const [meaning, setMeaning] = useState<(typeof MEANINGS)[number] | null>(
    null
  );
  return (
    <section className="card padded reflection">
      <h2 className="secondary small">{t("reflect.title")}</h2>
      <ChoiceChips
        label={t("reflect.use")}
        onChange={setUse}
        options={USES.map((value) => ({
          value,
          label: t(`reflect.use.${value}`),
        }))}
        value={use}
      />
      <ChoiceChips
        label={t("reflect.meaning")}
        onChange={setMeaning}
        options={MEANINGS.map((value) => ({
          value,
          label: t(`reflect.meaning.${value}`),
        }))}
        value={meaning}
      />
      <p aria-live="polite" className="small">
        {t(meaning ? `reflect.hint.${meaning}` : "reflect.hint")}
      </p>
      <p className="secondary small">{t("reflect.private")}</p>
    </section>
  );
};
