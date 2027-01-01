import { Link } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand";
import { ConnectionNotice } from "@/components/connection";
import { DemoNotice } from "@/components/demo/demo-notice";
import { NavIcon } from "@/components/layout/nav-icon";
import { ToastProvider } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import { IS_DEMO } from "@/lib/build";

const DESTINATIONS = [
  { to: "/home", icon: "home", label: "nav.home" },
  { to: "/items", icon: "items", label: "nav.items" },
  { to: "/assistant", icon: "assistant", label: "nav.assistant" },
  { to: "/spaces", icon: "spaces", label: "nav.spaces" },
  { to: "/activity", icon: "activity", label: "nav.activity" },
] as const;

/** `waiting` is the number of approvals only this member can give. */
const Destinations = ({ waiting }: { waiting: number }) => {
  const { t } = useI18n();
  return DESTINATIONS.map(({ icon, label, to }) => (
    <Link className="press" key={to} to={to}>
      <span className="nav-icon">
        <NavIcon name={icon} />
        {to === "/activity" && waiting ? (
          <span aria-hidden className="count">
            {waiting}
          </span>
        ) : null}
      </span>
      {t(label)}
      {to === "/activity" && waiting ? (
        <span className="visually-hidden">
          {t("nav.waiting", { count: waiting })}
        </span>
      ) : null}
    </Link>
  ));
};

const TabBar = ({ waiting }: { waiting: number }) => {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.label")} className="tab-bar">
      <Destinations waiting={waiting} />
    </nav>
  );
};

const Sidebar = ({ waiting }: { waiting: number }) => {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.label")} className="sidebar">
      <Link className="brand" to="/home">
        <Logo />
        Rapihin
      </Link>
      <Destinations waiting={waiting} />
      <Link className="settings-link press" to="/settings">
        <Settings aria-hidden size={24} />
        {t("nav.settings")}
      </Link>
    </nav>
  );
};

export const AppShell = ({
  children,
  waiting,
}: {
  children: ReactNode;
  waiting: number;
}) => (
  <div className="app">
    <Sidebar waiting={waiting} />
    <main className="view">
      <ConnectionNotice />
      {IS_DEMO ? <DemoNotice /> : null}
      <ToastProvider>{children}</ToastProvider>
    </main>
    <TabBar waiting={waiting} />
  </div>
);
