import { createFileRoute, Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Bell, LayoutGrid, Package, Settings, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";

const MODULES: { body: MessageKey; icon: LucideIcon; title: MessageKey }[] = [
  { icon: Package, title: "nav.items", body: "module.items" },
  { icon: LayoutGrid, title: "nav.spaces", body: "module.spaces" },
  { icon: Sparkles, title: "nav.assistant", body: "module.assistant" },
  { icon: Bell, title: "nav.activity", body: "module.activity" },
];

/** HM-01 Home. Totals and progress arrive with the inventory in Phase 2. */
const Home = () => {
  const { t } = useI18n();
  const { user, workspace } = Route.useRouteContext();
  return (
    <>
      <header className="section-header">
        <div>
          <p className="secondary small">{workspace.name}</p>
          <h1>{t("home.hello", { name: user.name.split(" ")[0] ?? "" })}</h1>
        </div>
        <Link
          aria-label={t("nav.settings")}
          className="icon-button press"
          to="/settings"
        >
          <Settings aria-hidden />
        </Link>
      </header>
      <section className="card padded enter">
        <h2>{t("home.firstTitle")}</h2>
        <p className="secondary">{t("home.firstBody")}</p>
      </section>
      <ul className="card list">
        {MODULES.map(({ body, icon: Icon, title }) => (
          <li className="row" key={title}>
            <span className="tile">
              <Icon aria-hidden size={20} />
            </span>
            <span className="row-text">
              <span className="row-title">{t(title)}</span>
              <span className="secondary small">{t(body)}</span>
            </span>
            <span className="badge">{t("module.soon")}</span>
          </li>
        ))}
      </ul>
    </>
  );
};

export const Route = createFileRoute("/_app/home")({ component: Home });
