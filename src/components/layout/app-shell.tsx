import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  Bell,
  House,
  LayoutGrid,
  Package,
  Settings,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand";
import { ConnectionNotice } from "@/components/connection";
import { DemoNotice } from "@/components/demo/demo-notice";
import { ToastProvider } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { IS_DEMO } from "@/lib/build";

interface Destination {
  icon: LucideIcon;
  label: MessageKey;
  to: "/activity" | "/assistant" | "/home" | "/items" | "/spaces";
}

const DESTINATIONS: Destination[] = [
  { to: "/home", icon: House, label: "nav.home" },
  { to: "/items", icon: Package, label: "nav.items" },
  { to: "/assistant", icon: Sparkles, label: "nav.assistant" },
  { to: "/spaces", icon: LayoutGrid, label: "nav.spaces" },
  { to: "/activity", icon: Bell, label: "nav.activity" },
];

const TabBar = () => {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.label")} className="tab-bar">
      {DESTINATIONS.map(({ icon: Icon, label, to }) =>
        to === "/assistant" ? (
          <Link className="assistant press" key={to} to={to}>
            <span className="assistant-orb">
              <Icon aria-hidden size={24} />
            </span>
            {t(label)}
          </Link>
        ) : (
          <Link className="press" key={to} to={to}>
            <Icon aria-hidden size={22} />
            {t(label)}
          </Link>
        )
      )}
    </nav>
  );
};

const Sidebar = () => {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.label")} className="sidebar">
      <Link className="brand" to="/home">
        <Logo />
        Rapihin
      </Link>
      {DESTINATIONS.map(({ icon: Icon, label, to }) => (
        <Link
          className={to === "/assistant" ? "assistant press" : "press"}
          key={to}
          to={to}
        >
          <Icon aria-hidden size={20} />
          {t(label)}
        </Link>
      ))}
      <Link className="settings-link press" to="/settings">
        <Settings aria-hidden size={20} />
        {t("nav.settings")}
      </Link>
    </nav>
  );
};

export const AppShell = ({ children }: { children: ReactNode }) => (
  <div className="app">
    <Sidebar />
    <main className="view">
      <ConnectionNotice />
      {IS_DEMO ? <DemoNotice /> : null}
      <ToastProvider>{children}</ToastProvider>
    </main>
    <TabBar />
  </div>
);
