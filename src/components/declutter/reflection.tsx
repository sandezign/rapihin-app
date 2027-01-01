import { useState } from "react";
import { useI18n } from "@/i18n/provider";

const USES = ["week", "month", "year"] as const;
const MEANINGS = ["joy", "useful", "none"] as const;

/**
 * DC-04. Prompts to think with, one at a time and always optional. The answers
 * never leave the device.
 */
export const Reflection = () => {
  const { t } = useI18n();
  const [use, setUse] = useState<(typeof USES)[number] | null>(null);
  const [meaning, setMeaning] = useState<(typeof MEANINGS)[number] | null>(
    null
  );

  if (use && meaning) {
    return (
      <section aria-label={t("reflect.title")} className="reflection enter">
        <div className="section-header">
          <p className="secondary small">
            {t(`reflect.use.${use}`)} · {t(`reflect.meaning.${meaning}`)}
          </p>
          <button
            className="text-link plain"
            onClick={() => {
              setUse(null);
              setMeaning(null);
            }}
            type="button"
          >
            {t("common.change")}
          </button>
        </div>
        <p className="small" role="status">
          {t(`reflect.hint.${meaning}`)}
        </p>
      </section>
    );
  }

  const question = use
    ? {
        label: t("reflect.meaning"),
        answers: MEANINGS.map((value) => ({
          label: t(`reflect.meaning.${value}`),
          onChoose: () => setMeaning(value),
        })),
      }
    : {
        label: t("reflect.use"),
        answers: USES.map((value) => ({
          label: t(`reflect.use.${value}`),
          onChoose: () => setUse(value),
        })),
      };
  return (
    <section aria-label={t("reflect.title")} className="reflection">
      <p aria-live="polite">
        <strong>{question.label}</strong>{" "}
        <span className="secondary small">{t("reflect.optional")}</span>
      </p>
      <div className="answers enter" key={question.label}>
        {question.answers.map(({ label, onChoose }) => (
          <button
            className="press"
            key={label}
            onClick={onChoose}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      <p className="secondary small">{t("reflect.private")}</p>
    </section>
  );
};
