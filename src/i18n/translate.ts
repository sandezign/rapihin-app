import type { Locale } from "./config";
import { DEFAULT_LOCALE } from "./config";
import en from "./locales/en.json" with { type: "json" };
import id from "./locales/id.json" with { type: "json" };

export type MessageKey = keyof typeof id;
type Variables = Record<string, number | string>;

const MESSAGES: Record<Locale, Partial<Record<MessageKey, string>>> = {
  id,
  en,
};
const PLACEHOLDER = /\{(?<name>\w+)\}/gu;

export const translate = (
  locale: Locale,
  key: MessageKey,
  variables: Variables = {}
): string => {
  const message = MESSAGES[locale][key] ?? MESSAGES[DEFAULT_LOCALE][key] ?? key;
  return message.replace(PLACEHOLDER, (placeholder, name: string) =>
    String(variables[name] ?? placeholder)
  );
};
