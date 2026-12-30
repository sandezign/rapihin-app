import { createFileRoute, Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  CalendarClock,
  ChevronRight,
  Heart,
  MapPin,
  PackageOpen,
  Plus,
  Search,
  Settings,
  Users,
  Wrench,
} from "lucide-react";
import { Roadmap, stepsFrom } from "@/components/declutter/roadmap";
import { RemindersCard } from "@/components/family/reminders-card";
import { ItemList } from "@/components/items/item-list";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { ActionKind } from "@/lib/declutter";
import { actionOf, stateOf } from "@/lib/declutter";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useToday } from "@/lib/use-format-date";
import { fetchReminders } from "@/server/family/functions";
import { fetchHome } from "@/server/items/functions";

interface PendingRow {
  body: MessageKey;
  icon: LucideIcon;
  kind: ActionKind;
  title: MessageKey;
}

/** "Review later" items that are not due yet are not pending. */
const PENDING_ROWS: PendingRow[] = [
  {
    kind: "release",
    icon: PackageOpen,
    title: "home.pendingRelease",
    body: "home.pendingReleaseBody",
  },
  {
    kind: "approval",
    icon: Users,
    title: "home.pendingApproval",
    body: "home.pendingApprovalBody",
  },
  {
    kind: "due",
    icon: CalendarClock,
    title: "home.pendingDue",
    body: "home.pendingDueBody",
  },
  {
    kind: "followUp",
    icon: Wrench,
    title: "home.pendingFollowUp",
    body: "home.pendingFollowUpBody",
  },
];

/** HM-05 */
const PendingActions = () => {
  const { t } = useI18n();
  const today = useToday();
  const { actions, overview } = Route.useLoaderData();
  const unplaced = overview.items - overview.placed;
  const rows = PENDING_ROWS.map((row) => ({
    ...row,
    count: actions.filter((item) => actionOf(item, today) === row.kind).length,
  })).filter((row) => row.count);
  return (
    <section className="stack">
      <h2>{t("home.pending")}</h2>
      {rows.length || unplaced ? (
        <ul className="card list">
          {rows.map(({ body, count, icon: Icon, kind, title }) => (
            <li key={kind}>
              <Link className="row" to="/activity">
                <span className="tile">
                  <Icon aria-hidden size={20} />
                </span>
                <span className="row-text">
                  <span className="row-title">{t(title, { count })}</span>
                  <span className="secondary small">{t(body)}</span>
                </span>
                <ChevronRight aria-hidden size={20} />
              </Link>
            </li>
          ))}
          {unplaced ? (
            <li>
              <Link className="row" search={{ place: "none" }} to="/items">
                <span className="tile">
                  <MapPin aria-hidden size={20} />
                </span>
                <span className="row-text">
                  <span className="row-title">
                    {t("home.pendingPlace", { count: unplaced })}
                  </span>
                  <span className="secondary small">
                    {t("spaces.noPlaceBody")}
                  </span>
                </span>
                <ChevronRight aria-hidden size={20} />
              </Link>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="secondary">{t("home.pendingNone")}</p>
      )}
    </section>
  );
};

/** HM-01, HM-02, HM-03 and HM-05 */
const Home = () => {
  const { t } = useI18n();
  const { user, workspace } = Route.useRouteContext();
  const { overview, progress, recent, reminders } = Route.useLoaderData();
  const hasRecords = overview.items + overview.released > 0;
  const placedShare = overview.items
    ? `${Math.floor((overview.placed / overview.items) * 100)}%`
    : "–";
  const facts = [
    { label: t("home.items"), value: overview.items },
    { label: t("home.placed"), value: placedShare },
    { label: t("home.released"), value: overview.released },
  ];
  const done = stepsFrom(progress).filter(
    (entry) => stateOf(entry) === "done"
  ).length;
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
      {hasRecords ? null : (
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
          <Link className="card action press" to="/declutter">
            <span className="tile">
              <Heart aria-hidden size={20} />
            </span>
            {t("home.declutter")}
          </Link>
          <Link className="card action press" to="/spaces">
            <span className="tile">
              <MapPin aria-hidden size={20} />
            </span>
            {t("home.organize")}
          </Link>
        </div>
      ) : null}
      {hasRecords ? (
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
          <PendingActions />
          <RemindersCard reminders={reminders} />
          <section className="stack">
            <div className="section-header">
              <h2>
                <Link to="/declutter">{t("home.journey")}</Link>
              </h2>
              <span className="secondary small">
                {t("home.journeyDone", { done })}
              </span>
            </div>
            <Roadmap progress={progress} />
          </section>
        </>
      ) : null}
      {recent.length ? (
        <section className="stack">
          <div className="section-header">
            <h2>{t("home.recent")}</h2>
            <Link className="text-link" to="/items">
              {t("home.seeAll")}
            </Link>
          </div>
          <ItemList items={recent} />
        </section>
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/home")({
  loader: async () => {
    const [home, reminders] = await Promise.all([
      fetchHome(),
      fetchReminders(),
    ]);
    return { ...unwrap(home), reminders: unwrap(reminders) };
  },
  component: Home,
});
