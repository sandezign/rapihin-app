import type { ReactNode } from "react";
import { createContext, useContext, useMemo } from "react";
import type { Locale } from "./config";
import { DEFAULT_LOCALE } from "./config";
import type { MessageKey } from "./translate";
import { translate } from "./translate";

/** The default covers error pages shown before the language is known. */
const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export const I18nProvider = ({
  children,
  locale,
}: {
  children: ReactNode;
  locale: Locale;
}) => <LocaleContext value={locale}>{children}</LocaleContext>;

export const useI18n = () => {
  const locale = useContext(LocaleContext);
  return useMemo(
    () => ({
      locale,
      t: (key: MessageKey, variables?: Record<string, number | string>) =>
        translate(locale, key, variables),
    }),
    [locale]
  );
};
