import type { MessageKey } from "@/i18n/translate";
import type { Place } from "@/lib/phone-menu";

/** Where each menu place leads. `short` is the name under a phone tab. */
export const PLACE_LINKS = {
  home: { icon: "home", label: "nav.home", short: "nav.home", to: "/home" },
  assistant: {
    icon: "assistant",
    label: "nav.assistant",
    short: "nav.assistant",
    to: "/assistant",
  },
  all: { icon: "spaces", label: "nav.all", short: "nav.all", to: "/all" },
  items: {
    icon: "items",
    label: "nav.items",
    short: "nav.items",
    to: "/items",
  },
  spaces: {
    icon: "cabinet",
    label: "nav.spaces",
    short: "nav.spaces",
    to: "/spaces",
  },
  declutter: {
    icon: "heart",
    label: "declutter.title",
    short: "declutter.title",
    to: "/declutter",
  },
  activity: {
    icon: "activity",
    label: "nav.activity",
    short: "nav.activity",
    to: "/activity",
  },
  settings: {
    icon: "family",
    label: "nav.settings",
    short: "nav.family",
    to: "/settings",
  },
  archive: {
    icon: "archive",
    label: "archive.title",
    short: "archive.title",
    to: "/items/archive",
  },
} as const satisfies Record<
  Place | "all" | "assistant" | "home",
  { icon: string; label: MessageKey; short: MessageKey; to: string }
>;
