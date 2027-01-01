import { Link, useRouterState } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { NavIcon } from "@/components/layout/nav-icon";
import { useI18n } from "@/i18n/provider";
import { sectionOf, usePins } from "@/lib/phone-menu";
import { PLACE_LINKS } from "@/lib/places";

/** Phones: Home, Assistant, the person's chosen places, and All. */
export const TabBar = ({ waiting }: { waiting: number }) => {
  const { t } = useI18n();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const { pins } = usePins();
  const tabs = [
    { key: "home", ...PLACE_LINKS.home },
    { key: "assistant", ...PLACE_LINKS.assistant },
    ...pins.map((key) => ({ key, ...PLACE_LINKS[key] })),
    { key: "all", ...PLACE_LINKS.all },
  ];
  const section = sectionOf(path);
  const shown = tabs.some((tab) => tab.key === section) ? section : "all";
  const badged = pins.includes("activity") ? "activity" : "all";
  const style = {
    "--tabs": tabs.length,
    "--at": tabs.findIndex((tab) => tab.key === shown),
  } as CSSProperties;

  return (
    <nav aria-label={t("nav.label")} className="tab-bar" style={style}>
      <span aria-hidden className="tab-highlight">
        <i />
      </span>
      {tabs.map(({ icon, key, short, to }) => (
        <Link
          activeOptions={{ exact: true, includeSearch: false }}
          aria-current={key === shown ? "page" : undefined}
          className="press"
          key={key}
          to={to}
        >
          <span className="nav-icon">
            <NavIcon name={icon} />
            {key === badged && waiting ? (
              <span aria-hidden className="count">
                {waiting}
              </span>
            ) : null}
          </span>
          {t(short)}
          {key === badged && waiting ? (
            <span className="visually-hidden">
              {t("nav.waiting", { count: waiting })}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
};
