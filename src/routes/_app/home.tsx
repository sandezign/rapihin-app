import { createFileRoute, Link } from "@tanstack/react-router";
import { MapPin, Plus, Search, Settings } from "lucide-react";
import { ItemList } from "@/components/items/item-list";
import { useI18n } from "@/i18n/provider";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { fetchHome } from "@/server/items/functions";

/** HM-01. Decluttering progress and pending actions join it in Phase 3. */
const Home = () => {
  const { t } = useI18n();
  const { user, workspace } = Route.useRouteContext();
  const { overview, recent } = Route.useLoaderData();
  const placedShare = overview.items
    ? `${Math.floor((overview.placed / overview.items) * 100)}%`
    : "–";
  const facts = [
    { label: t("home.items"), value: overview.items },
    { label: t("home.placed"), value: placedShare },
    { label: t("home.rooms"), value: overview.rooms },
  ];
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
      <Link className="search press" to="/items">
        <Search aria-hidden size={20} />
        <span className="secondary">{t("home.search")}</span>
      </Link>
      {overview.items ? null : (
        <section className="card padded enter">
          <h2>{t("home.firstTitle")}</h2>
          <p className="secondary">{t("home.firstBody")}</p>
        </section>
      )}
      {can(workspace.role, "inventory.edit") ? (
        <div className="columns">
          <Link className="card action press" to="/items/new">
            <span className="tile">
              <Plus aria-hidden size={20} />
            </span>
            {t("item.add")}
          </Link>
          <Link className="card action press" to="/spaces">
            <span className="tile">
              <MapPin aria-hidden size={20} />
            </span>
            {t("home.organize")}
          </Link>
        </div>
      ) : null}
      {overview.items ? (
        <>
          <section className="stack">
            <h2>{t("home.summary")}</h2>
            <dl className="card facts large">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="stack">
            <div className="section-header">
              <h2>{t("home.recent")}</h2>
              <Link className="text-link" to="/items">
                {t("home.seeAll")}
              </Link>
            </div>
            <ItemList items={recent} />
          </section>
        </>
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/home")({
  loader: async () => unwrap(await fetchHome()),
  component: Home,
});
