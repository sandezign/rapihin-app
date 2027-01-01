import {
  createFileRoute,
  Link,
  redirect,
  useHydrated,
  useNavigate,
} from "@tanstack/react-router";
import { Package } from "lucide-react";
import { useRef, useState } from "react";
import { z } from "zod";
import { formatPath } from "@/components/items/item-list";
import { PlaceSelect } from "@/components/items/place-select";
import { Thumb } from "@/components/items/thumb";
import { PageHeader } from "@/components/page-header";
import { Button, buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import { needsReview, SESSION_ITEMS_MAX } from "@/lib/declutter";
import { CATEGORIES } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useToday } from "@/lib/use-format-date";
import { useSave } from "@/lib/use-save";
import { beginSession, fetchRoadmap } from "@/server/declutter/functions";
import { fetchItems } from "@/server/items/functions";
import { fetchPlaces } from "@/server/spaces/functions";

/** The items to review, with those still waiting for a review already ticked. */
const Selection = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const today = useToday();
  const { found } = Route.useLoaderData();
  const { category } = Route.useSearch();
  const { error, pending, save } = useSave();
  const requestId = useRef<string>(undefined);
  const all = found.items.map((item) => item.id);
  const [selected, setSelected] = useState(() => {
    const waiting = found.items.filter((item) => needsReview(item, today));
    return waiting.length ? waiting.map((item) => item.id) : all;
  });

  const start = async () => {
    requestId.current ??= crypto.randomUUID();
    const data = {
      category: category ?? null,
      itemIds: all.filter((id) => selected.includes(id)),
      requestId: requestId.current,
    };
    const started = await save(() => beginSession({ data }));
    if (started) {
      await navigate({
        to: "/declutter/$sessionId",
        params: { sessionId: started.data.id },
        replace: true,
      });
    }
  };

  return (
    <>
      <section className="stack">
        <div className="section-header">
          <p className="secondary small" role="status">
            {t("setup.selected", { count: selected.length })}
          </p>
          <button
            className="text-link plain"
            onClick={() => setSelected(selected.length ? [] : all)}
            type="button"
          >
            {t(selected.length ? "setup.none" : "setup.all")}
          </button>
        </div>
        <ul className="card list">
          {found.items.map((item) => (
            <li key={item.id}>
              <label className="row">
                <input
                  checked={selected.includes(item.id)}
                  className="checkbox"
                  onChange={(event) =>
                    setSelected((current) =>
                      event.target.checked
                        ? [...current, item.id]
                        : current.filter((id) => id !== item.id)
                    )
                  }
                  type="checkbox"
                />
                <Thumb item={item} />
                <span className="row-text">
                  <span className="row-title">
                    {item.name}{" "}
                    <span className="secondary">×{item.quantity}</span>
                  </span>
                  <span className="secondary small one-line">
                    {item.placePath
                      ? formatPath(item.placePath)
                      : t("location.none")}
                  </span>
                </span>
                {item.decision === "unevaluated" ? null : (
                  <span className="badge">
                    {t(`decision.${item.decision}`)}
                  </span>
                )}
              </label>
            </li>
          ))}
        </ul>
        {found.total > found.items.length ? (
          <p className="secondary small">
            {t("setup.limited", { max: SESSION_ITEMS_MAX })}
          </p>
        ) : null}
      </section>
      {error ? (
        <p className="note error" role="alert">
          {t(error)}
        </p>
      ) : null}
      <Button
        disabled={!(hydrated && selected.length) || pending}
        onClick={start}
        type="button"
      >
        {t("setup.start")}
      </Button>
    </>
  );
};

/** DC-02 session setup */
const SetupPage = () => {
  const { t } = useI18n();
  const navigate = useNavigate({ from: Route.fullPath });
  const { found, places } = Route.useLoaderData();
  const { category, place } = Route.useSearch();
  return (
    <>
      <PageHeader
        fallback="/declutter"
        title={
          category
            ? t("session.title", { category: t(`category.${category}`) })
            : t("setup.title")
        }
      />
      <p className="secondary">{t("setup.body")}</p>
      {places.length ? (
        <PlaceSelect
          emptyLabel={t("items.anyPlace")}
          label={t("setup.place")}
          onChange={(event) => {
            const next = event.target.value || undefined;
            navigate({
              replace: true,
              search: (current) => ({ ...current, place: next }),
            });
          }}
          places={places}
          value={place ?? ""}
        />
      ) : null}
      {found.items.length ? (
        <Selection key={`${category}-${place}`} />
      ) : (
        <div className="card empty">
          <span className="tile">
            <Package aria-hidden size={28} />
          </span>
          <h2>{t("setup.emptyTitle")}</h2>
          <p className="secondary">{t("setup.emptyBody")}</p>
          <Link
            className={buttonClass()}
            search={{ category, place }}
            to="/items/new"
          >
            {t("item.add")}
          </Link>
        </div>
      )}
    </>
  );
};

export const Route = createFileRoute("/_app/declutter/new")({
  validateSearch: z.object({
    category: z.enum(CATEGORIES).optional().catch(undefined),
    place: z.uuid().optional().catch(undefined),
  }),
  beforeLoad: ({ context }) => {
    if (!can(context.workspace.role, "inventory.edit")) {
      throw redirect({ to: "/declutter" });
    }
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [roadmap, found, places] = await Promise.all([
      fetchRoadmap(),
      fetchItems({
        data: {
          query: "",
          owner: "all",
          category: deps.category,
          placeId: deps.place,
          status: "reviewable",
          limit: SESSION_ITEMS_MAX,
        },
      }),
      fetchPlaces(),
    ]);
    // One session at a time. The roadmap offers to resume it.
    if (unwrap(roadmap).session) {
      throw redirect({ to: "/declutter" });
    }
    return { found: unwrap(found), places: unwrap(places) };
  },
  component: SetupPage,
});
