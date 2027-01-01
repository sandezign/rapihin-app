import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Clock } from "lucide-react";
import { Roadmap } from "@/components/declutter/roadmap";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { CategoryProgress, OpenSession } from "@/lib/declutter";
import { stateOf } from "@/lib/declutter";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { fetchRoadmap, saveSessionStatus } from "@/server/declutter/functions";

const ResumeCard = ({ session }: { session: OpenSession }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { error, pending, save } = useSave();
  const resume = async () => {
    const data = { id: session.id, status: "in_progress" } as const;
    if (await save(() => saveSessionStatus({ data }))) {
      await navigate({
        to: "/declutter/$sessionId",
        params: { sessionId: session.id },
      });
    }
  };
  return (
    <>
      <button
        className="card row resume press"
        disabled={pending}
        onClick={resume}
        type="button"
      >
        <span className="tile">
          <Clock aria-hidden size={22} />
        </span>
        <span className="row-text">
          <span className="row-title">{t("declutter.resume")}</span>
          <span className="secondary small">
            {session.category
              ? t("session.title", {
                  category: t(`category.${session.category}`),
                })
              : t("session.mixed")}
            {" · "}
            {t("session.progress", {
              decided: session.decided,
              total: session.total,
            })}
          </span>
        </span>
        <ChevronRight aria-hidden size={20} />
      </button>
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </>
  );
};

/** DC-01 */
const DeclutterPage = () => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const { photos, progress, session } = Route.useLoaderData();
  const editable = can(workspace.role, "inventory.edit");
  const uncategorized =
    progress.find((entry) => entry.category === "uncategorized")?.total ?? 0;

  const startLink = (entry: CategoryProgress, isNext: boolean) => {
    const done = stateOf(entry) === "done";
    const category = t(`category.${entry.category}`);
    if (!entry.total) {
      return (
        <Link
          aria-label={t("declutter.addFor", { category })}
          className={buttonClass({ compact: true, variant: "quiet" })}
          search={{ category: entry.category }}
          to="/items/new"
        >
          {t("declutter.add")}
        </Link>
      );
    }
    return (
      <Link
        aria-label={t(done ? "declutter.revisitFor" : "declutter.startFor", {
          category,
        })}
        className={`button compact press ${isNext ? "" : "quiet"}`}
        search={{ category: entry.category }}
        to="/declutter/new"
      >
        {t(done ? "declutter.revisit" : "declutter.start")}
      </Link>
    );
  };

  return (
    <>
      <PageHeader fallback="/home" title={t("declutter.title")} />
      <p className="secondary">{t("declutter.body")}</p>
      {session ? <ResumeCard session={session} /> : null}
      <Roadmap
        action={editable && !session ? startLink : undefined}
        photos={photos}
        progress={progress}
      />
      {uncategorized ? (
        <Link
          className="note press"
          search={{ q: t("category.uncategorized") }}
          to="/items"
        >
          {t("declutter.uncategorizedNote", { count: uncategorized })}
        </Link>
      ) : null}
      {editable ? null : <p className="note">{t("readOnly.note")}</p>}
    </>
  );
};

export const Route = createFileRoute("/_app/declutter/")({
  loader: async () => unwrap(await fetchRoadmap()),
  component: DeclutterPage,
});
