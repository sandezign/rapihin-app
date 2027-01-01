import {
  createFileRoute,
  Link,
  useHydrated,
  useNavigate,
} from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Archive, Clock, Heart, Plus, SkipForward, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { DecisionAdvice } from "@/components/assistant/decision-advice";
import { DecisionFields } from "@/components/declutter/decision-fields";
import { SplitDialog } from "@/components/declutter/item-dialogs";
import { Reflection } from "@/components/declutter/reflection";
import { useDecision } from "@/components/declutter/use-decision";
import { Drawing } from "@/components/drawing";
import { formatPath } from "@/components/items/item-list";
import { PhotoGallery } from "@/components/items/photo-gallery";
import { Thumb } from "@/components/items/thumb";
import { Circled } from "@/components/marks";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { DeclutterSession } from "@/lib/declutter";
import { isRelease } from "@/lib/declutter";
import type { Decision, ItemDetail } from "@/lib/inventory";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { fetchSession, saveSessionStatus } from "@/server/declutter/functions";
import { fetchItem } from "@/server/items/functions";

/** More steps than this would be too thin to see, so a plain bar takes over. */
const STEPS_MAX = 12;

const useSessionTitle = (session: DeclutterSession) => {
  const { t } = useI18n();
  return session.category
    ? t("session.title", { category: t(`category.${session.category}`) })
    : t("session.mixed");
};

/** DC-04 Session summary */
const Summary = ({ session }: { session: DeclutterSession }) => {
  const { t } = useI18n();
  const decisions = session.items.flatMap((item) => item.sessionDecision ?? []);
  const count = (matches: (decision: Decision) => boolean) =>
    decisions.filter(matches).length;
  const skipped = session.items.length - decisions.length;
  const facts: { Icon: LucideIcon; label: string; value: number }[] = [
    {
      Icon: Heart,
      label: t("session.kept"),
      value: count((decision) => decision === "keep"),
    },
    {
      Icon: Wrench,
      label: t("session.followUps"),
      value: count(
        (decision) => decision === "relocate" || decision === "repair"
      ),
    },
    {
      Icon: Clock,
      label: t("session.later"),
      value: count((decision) => decision === "review_later"),
    },
    { Icon: Archive, label: t("session.releasing"), value: count(isRelease) },
    { Icon: SkipForward, label: t("session.skipped"), value: skipped },
  ].filter((fact) => fact.value);
  return (
    <>
      <PageHeader fallback="/declutter" title={useSessionTitle(session)} />
      <div className="empty enter">
        <span className="tile drawn">
          <Drawing name="done" size={58} />
        </span>
        <h2>
          {skipped ? (
            t("session.summaryTitle")
          ) : (
            <Circled
              sentence={(word) => t("session.summarySentence", { word })}
              word={t("session.summaryWord")}
            />
          )}
        </h2>
        <p className="secondary">
          {skipped
            ? t("session.summarySkipped", { count: skipped })
            : t("session.summaryBody")}
        </p>
      </div>
      <dl className="card list totals">
        {facts.map(({ Icon, label, value }) => (
          <div className="row" key={label}>
            <dt className="row-text">
              <span className="suggestion">
                <Icon aria-hidden size={20} />
                {label}
              </span>
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <section className="stack">
        <h2>{t("session.decisions")}</h2>
        <ul className="card list">
          {session.items.map((item) => (
            <li key={item.id}>
              <Link
                className="row"
                params={{ itemId: item.id }}
                to="/items/$itemId"
              >
                <Thumb item={item} />
                <span className="row-text">
                  <span className="row-title">
                    {item.name}{" "}
                    <span className="secondary">×{item.quantity}</span>
                  </span>
                </span>
                <span className="secondary small">
                  {item.sessionDecision
                    ? t(`decision.${item.sessionDecision}`)
                    : t("session.undecided")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <Link className="button press" to="/activity">
        {t("session.openActivity")}
      </Link>
      <Link className="button quiet press" to="/declutter">
        {t("session.backToRoadmap")}
      </Link>
    </>
  );
};

/** DC-03 Item review */
const Review = ({ item, onSkip }: { item: ItemDetail; onSkip: () => void }) => {
  const { t } = useI18n();
  const hydrated = useHydrated();
  const { error, fields, pending, submit } = useDecision(item);
  const [splitting, setSplitting] = useState(false);
  // The next item starts at its photo, not where the last one was decided.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  let saveLabel: MessageKey = fields.decision
    ? "session.next"
    : "session.pickFirst";
  if (pending) {
    saveLabel = "common.saving";
  }
  return (
    <>
      <section className="session-item enter">
        <PhotoGallery editable item={item} />
        <div className="stack tight">
          <div className="review-name">
            <Drawing name={item.category} size={38} />
            <h2>{item.name}</h2>
          </div>
          <p className="secondary small">
            ×{item.quantity} · {t(`condition.${item.condition}`)} ·{" "}
            {t(`owner.${item.ownerType}`)}
            <br />
            {item.placePath ? formatPath(item.placePath) : t("location.none")}
          </p>
        </div>
      </section>
      <Reflection />
      <section className="stack">
        <div className="decide-header">
          <h2>{t("decision.question")}</h2>
          <DecisionAdvice
            itemId={item.id}
            onUse={(decision, reviewOn) => {
              fields.onDecision(decision);
              if (reviewOn) {
                fields.onReviewOn(reviewOn);
              }
            }}
          />
        </div>
        <DecisionFields {...fields} />
        {item.quantity > 1 ? (
          <button
            className="text-link plain"
            onClick={() => setSplitting(true)}
            type="button"
          >
            {t("split.action")}
          </button>
        ) : null}
        {error ? (
          <p className="field-error" role="alert">
            {t(error)}
          </p>
        ) : null}
      </section>
      <div className="session-actions">
        <button
          className="button plain press"
          disabled={pending || !hydrated}
          onClick={onSkip}
          type="button"
        >
          {t("session.skip")}
        </button>
        <button
          className="button press"
          disabled={pending || !(hydrated && fields.decision)}
          onClick={submit}
          type="button"
        >
          {t(saveLabel)}
        </button>
      </div>
      {splitting ? (
        <SplitDialog item={item} onClose={() => setSplitting(false)} />
      ) : null}
    </>
  );
};

/** Shown when nothing is left except items the person skipped. */
const Finish = ({
  onReviewSkipped,
  session,
  skipped,
}: {
  onReviewSkipped: () => void;
  session: DeclutterSession;
  skipped: number;
}) => {
  const { t } = useI18n();
  const { error, pending, save } = useSave();
  const finish = () =>
    save(() =>
      saveSessionStatus({ data: { id: session.id, status: "completed" } })
    );
  return (
    <div className="card empty enter">
      <span className="tile drawn">
        <Drawing name="done" size={58} />
      </span>
      {skipped ? (
        <>
          <h2>{t("session.skippedTitle", { count: skipped })}</h2>
          <p className="secondary">{t("session.skippedBody")}</p>
          <button
            className="button quiet press"
            onClick={onReviewSkipped}
            type="button"
          >
            {t("session.reviewSkipped")}
          </button>
        </>
      ) : (
        <h2>{t("activity.emptyTitle")}</h2>
      )}
      <button
        className="button press"
        disabled={pending}
        onClick={finish}
        type="button"
      >
        {t("session.finish")}
      </button>
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
};

/** DC-02. Every decision is saved at once, so leaving never loses work. */
const SessionPage = () => {
  const { t } = useI18n();
  const navigate = useNavigate({ from: Route.fullPath });
  const showToast = useToast();
  const { current, session } = Route.useLoaderData();
  const { skip = [] } = Route.useSearch();
  const { error, pending, save } = useSave();
  const title = useSessionTitle(session);
  const total = session.items.length;
  const open = session.items.filter((item) => !item.sessionDecision).length;
  const decided = total - open;

  if (session.completed) {
    return <Summary session={session} />;
  }

  const pause = async () => {
    const data = { id: session.id, status: "paused" } as const;
    if (await save(() => saveSessionStatus({ data }))) {
      showToast(t("session.paused"));
      await navigate({ to: "/declutter" });
    }
  };

  return (
    <>
      <PageHeader
        action={
          <button
            className="text-link plain press"
            disabled={pending}
            onClick={pause}
            type="button"
          >
            {t("session.pause")}
          </button>
        }
        fallback="/declutter"
        title={title}
      />
      {error ? (
        <p className="note error" role="alert">
          {t(error)}
        </p>
      ) : null}
      <div className="stack tight">
        <p className="secondary small">
          {t("session.progress", { decided, total })}
        </p>
        {total > STEPS_MAX ? (
          <progress
            aria-label={title}
            className="progress"
            max={total}
            value={decided}
          />
        ) : (
          <div aria-hidden className="steps">
            {session.items.map((item, index) => (
              <span
                className={index < decided ? "done" : undefined}
                key={item.id}
              />
            ))}
          </div>
        )}
      </div>
      {current ? (
        <Review
          item={current}
          key={`${current.id}-${current.version}`}
          onSkip={() =>
            navigate({
              replace: true,
              search: { skip: [...skip, current.id] },
            })
          }
        />
      ) : (
        <Finish
          onReviewSkipped={() => navigate({ replace: true, search: {} })}
          session={session}
          skipped={open}
        />
      )}
      <Link
        className="text-link press"
        search={{
          category: session.category ?? undefined,
          session: session.id,
        }}
        to="/items/new"
      >
        <Plus aria-hidden size={18} />
        {t("session.add")}
      </Link>
    </>
  );
};

export const Route = createFileRoute("/_app/declutter/$sessionId")({
  validateSearch: z.object({
    skip: z.array(z.uuid()).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps, params }) => {
    const session = unwrap(
      await fetchSession({ data: { id: params.sessionId } })
    );
    const next = session.completed
      ? undefined
      : session.items.find(
          (item) => !(item.sessionDecision || deps.skip?.includes(item.id))
        );
    const current = next
      ? unwrap(await fetchItem({ data: { id: next.id } }))
      : null;
    return { current, session };
  },
  component: SessionPage,
});
