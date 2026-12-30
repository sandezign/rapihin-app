import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import { LOCALE_NAMES, LOCALES } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import { saveLocale } from "@/server/functions";

export const LanguageSwitch = () => {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  const change = async (next: Locale) => {
    setFailed(false);
    try {
      await saveLocale({ data: { locale: next } });
      await router.invalidate();
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="stack">
      <fieldset aria-label={t("language.label")} className="segmented">
        {LOCALES.map((option) => (
          <button
            aria-pressed={option === locale}
            className="press"
            key={option}
            lang={option}
            onClick={() => change(option)}
            type="button"
          >
            {LOCALE_NAMES[option]}
          </button>
        ))}
      </fieldset>
      {failed ? (
        <p className="field-error" role="alert">
          {t("error.unexpected")}
        </p>
      ) : null}
    </div>
  );
};
