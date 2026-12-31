import { createFileRoute, Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  Camera,
  ChevronRight,
  Heart,
  LayoutGrid,
  MapPin,
  Search,
} from "lucide-react";
import { SimulatedBadge } from "@/components/assistant/simulated-badge";
import { CategoryStrip } from "@/components/declutter/category-strip";
import { stepsFrom } from "@/components/declutter/roadmap";
import { Drawing } from "@/components/drawing";
import { RemindersCard } from "@/components/family/reminders-card";
import { Thumb, ThumbStack } from "@/components/items/thumb";
import { Circled, Highlighted } from "@/components/marks";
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
  kind: ActionKind;
  one: MessageKey;
  title: MessageKey;
}

/** "Review later" items that are not due yet are not pending. */
const PENDING_ROWS: PendingRow[] = [
  {
    kind: "approval",
    title: "home.pendingApproval",
    one: "home.pendingApprovalOne",
    body: "home.pendingApprovalBody",
  },
  {
    kind: "followUp",
    title: "home.pendingFollowUp",
    one: "home.pendingFollowUpOne",
    body: "home.pendingFollowUpBody",
  },
  {
    kind: "release",
    title: "home.pendingRelease",
    one: "home.pendingReleaseOne",
    body: "home.pendingReleaseBody",
  },
  {
    kind: "due",
    title: "home.pendingDue",
    one: "home.pendingDueOne",
    body: "home.pendingDueBody",
  },
];

/** HM-05 */
const PendingActions = () => {
  const { t } = useI18n();
  const today = useToday();
  const { actions } = Route.useLoaderData();
  const rows = PENDING_ROWS.map((row) => ({
    ...row,
    items: actions.filter((item) => actionOf(item, today) === row.kind),
  })).filter((row) => row.items.length);
  return (
    <section className="stack">
      <div className="section-header">
        <h2>{t("home.pending")}</h2>
        <Link className="text-link" to="/activity">
          {t("nav.activity")}
        </Link>
      </div>
      {rows.length ? (
        <ul className="card list">
          {rows.map(({ body, items, kind, one, title }) => (
            <li key={kind}>
              <Link className="row" to="/activity">
                <span className="row-text">
                  <span className="row-title">
                    {items.length === 1
                      ? t(one, { name: items[0]?.name ?? "" })
                      : t(title, { count: items.length })}
                  </span>
                  <span className="secondary small">{t(body)}</span>
                </span>
                <ThumbStack items={items} />
                <ChevronRight aria-hidden size={16} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">{t("home.pendingNone")}</p>
      )}
    </section>
  );
};

/** HM-03: the category to tidy next, led by its items. */
const NextCategory = ({ editable }: { editable: boolean }) => {
  const { t } = useI18n();
  const { next } = Route.useLoaderData();
  if (!next) {
    return null;
  }
  const running = stateOf(next) === "started";
  const category = t(`category.${next.category}`);
  const hasPhotos = next.items.some((item) => item.photoId);
  return (
    <section className="stack enter">
      <div className={hasPhotos ? "next-photos" : "next-names"}>
        {next.items.map((item) => (
          <Link
            className="press"
            key={item.id}
            params={{ itemId: item.id }}
            to="/items/$itemId"
          >
            {hasPhotos ? (
              <>
                <Thumb drawingSize={64} item={item} />
                <span className="one-line">{item.name}</span>
              </>
            ) : (
              <>
                <Drawing name={item.category} size={34} />
                <span>{item.name}</span>
              </>
            )}
          </Link>
        ))}
      </div>
      <div className="next-category">
        <div>
          <h2>
            <Highlighted
              sentence={(word) =>
                t(running ? "home.current" : "home.next", { category: word })
              }
              word={category}
            />
          </h2>
          <p className="secondary">
            {running
              ? t("declutter.reviewed", {
                  reviewed: next.reviewed,
                  total: next.total,
                })
              : t("items.count", { count: next.total })}
          </p>
        </div>
        {editable ? (
          <Link
            aria-label={t(running ? "home.continueFor" : "declutter.startFor", {
              category,
            })}
            className="button press"
            search={{ category: next.category }}
            to="/declutter/new"
          >
            {t(running ? "home.continue" : "declutter.start")}
          </Link>
        ) : null}
      </div>
    </section>
  );
};

/** Nothing left to review: say so, then offer one calm next step. */
const Finished = () => {
  const { t } = useI18n();
  const { overview, progress } = Route.useLoaderData();
  const unplaced = overview.items - overview.placed;
  const all = stepsFrom(progress).every((entry) => stateOf(entry) === "done");
  return (
    <section className="stack enter">
      <div className="finished">
        <span className="tile drawn">
          <Drawing name="done" size={48} />
        </span>
        <div>
          <h2>
            <Circled
              sentence={(word) =>
                t(all ? "home.allDone" : "home.allReviewed", { word })
              }
              word={t(all ? "home.allDoneWord" : "home.allReviewedWord")}
            />
          </h2>
          <p className="secondary">
            {unplaced
              ? t("home.finishedUnplaced", { count: unplaced })
              : t("home.finishedPlaced")}
          </p>
        </div>
      </div>
      {unplaced ? (
        <Link
          className="button quiet press"
          search={{ place: "none" }}
          to="/items"
        >
          {t("home.givePlace")}
        </Link>
      ) : (
        <Link className="button quiet press" to="/spaces">
          {t("home.viewSpaces")}
        </Link>
      )}
    </section>
  );
};

interface FirstStep {
  body: MessageKey;
  icon: LucideIcon;
  title: MessageKey;
  to: "/assistant" | "/declutter" | "/items/new" | "/spaces";
}

const FIRST_STEPS: FirstStep[] = [
  {
    icon: Camera,
    title: "home.first.capture",
    body: "home.first.captureBody",
    to: "/items/new",
  },
  {
    icon: Heart,
    title: "home.first.declutter",
    body: "home.first.declutterBody",
    to: "/declutter",
  },
  {
    icon: Search,
    title: "home.first.find",
    body: "home.first.findBody",
    to: "/assistant",
  },
  {
    icon: LayoutGrid,
    title: "home.first.organize",
    body: "home.first.organizeBody",
    to: "/spaces",
  },
];

/** ON-03. Limited members cannot add items, so they see no step for it. */
const FirstSteps = ({ editable }: { editable: boolean }) => {
  const { t } = useI18n();
  return (
    <section className="stack enter">
      <h2>{t("home.firstTitle")}</h2>
      <p className="secondary">{t("home.firstBody")}</p>
      <ul className="card list">
        {FIRST_STEPS.filter((step) => editable || step.to === "/assistant").map(
          ({ body, icon: Icon, title, to }) => (
            <li key={to}>
              <Link className="row" to={to}>
                <span className="tile">
                  <Icon aria-hidden size={22} />
                </span>
                <span className="row-text">
                  <span className="row-title">{t(title)}</span>
                  <span className="secondary small">{t(body)}</span>
                </span>
                <ChevronRight aria-hidden size={18} />
              </Link>
            </li>
          )
        )}
      </ul>
    </section>
  );
};

const Summary = () => {
  const { t } = useI18n();
  const { overview } = Route.useLoaderData();
  const placedShare = overview.items
    ? `${Math.floor((overview.placed / overview.items) * 100)}%`
    : "–";
  const facts = [
    { label: t("home.items"), value: overview.items, to: "/items" },
    { label: t("home.placed"), value: placedShare, to: "/spaces" },
    {
      label: t("home.released"),
      value: overview.released,
      to: "/items/archive",
    },
  ] as const;
  return (
    <section className="stack">
      <h2>{t("home.summary")}</h2>
      <ul className="card list">
        {facts.map((fact) => (
          <li key={fact.to}>
            <Link className="row" to={fact.to}>
              <span className="row-text">{fact.label}</span>
              <span className="summary-value">{fact.value}</span>
              <ChevronRight aria-hidden size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const Dashboard = ({ editable }: { editable: boolean }) => {
  const { t } = useI18n();
  const { next, overview, photos, progress, reminders, unplaced } =
    Route.useLoaderData();
  const done = stepsFrom(progress).filter(
    (entry) => stateOf(entry) === "done"
  ).length;
  // The other suggestions already have their own place on this screen.
  const suggestPlace = reminders.suggestions.some(
    (suggestion) => suggestion.kind === "no_location"
  );
  const otherReminders = {
    ...reminders,
    suggestions: reminders.suggestions.filter(
      (suggestion) => suggestion.kind === "stale_location"
    ),
  };
  return (
    <div className="home">
      <div className="home-column">
        {next ? <NextCategory editable={editable} /> : <Finished />}
        <PendingActions />
      </div>
      <div className="home-column">
        {editable ? (
          <div className="columns">
            <Link className="button quiet press" to="/items/new">
              <Camera aria-hidden size={19} />
              {t("item.add")}
            </Link>
            <Link className="button quiet press" to="/spaces">
              <MapPin aria-hidden size={19} />
              {t("home.organize")}
            </Link>
          </div>
        ) : null}
        <section className="stack">
          <div className="section-header">
            <h2>{t("home.journey")}</h2>
            <span className="secondary small">
              {t("home.journeyDone", { done })}
            </span>
          </div>
          <CategoryStrip
            next={next?.category}
            photos={photos}
            progress={progress}
          />
        </section>
        {next && suggestPlace ? (
          <Link className="taped-note" search={{ place: "none" }} to="/items">
            <span className="row-text">
              <SimulatedBadge />
              <span>
                {t("home.suggestPlace", {
                  count: overview.items - overview.placed,
                })}
              </span>
            </span>
            <ThumbStack items={unplaced} />
          </Link>
        ) : null}
        {otherReminders.review?.due || otherReminders.suggestions.length ? (
          <RemindersCard reminders={otherReminders} />
        ) : null}
        <Summary />
      </div>
    </div>
  );
};

/** HM-01, HM-02, HM-03 and HM-05 */
const Home = () => {
  const { t } = useI18n();
  const { user, workspace } = Route.useRouteContext();
  const { overview } = Route.useLoaderData();
  const editable = can(workspace.role, "inventory.edit");
  const name = user.name.split(" ")[0] ?? "";
  return (
    <>
      <header className="section-header">
        <div>
          <p className="secondary small">
            {workspace.name} · {t("home.members", { count: overview.members })}
          </p>
          <h1>{t("home.hello", { name })}</h1>
        </div>
        <Link
          aria-label={t("nav.settings")}
          className="avatar press"
          to="/settings"
        >
          {name.charAt(0).toUpperCase()}
        </Link>
      </header>
      {overview.items + overview.released ? (
        <>
          <Link className="search press" to="/items">
            <Search aria-hidden size={20} />
            <span className="secondary one-line">{t("home.search")}</span>
          </Link>
          <Dashboard editable={editable} />
        </>
      ) : (
        <FirstSteps editable={editable} />
      )}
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
