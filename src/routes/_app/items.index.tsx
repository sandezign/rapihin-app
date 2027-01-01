import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Archive, LayoutGrid, Plus, Rows3, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  AskButton,
  QuestionAnswer,
} from "@/components/assistant/question-search";
import { Drawing } from "@/components/drawing";
import { formatPath, ItemList } from "@/components/items/item-list";
import { ItemTiles } from "@/components/items/item-tiles";
import { Button, buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { SearchAnswer } from "@/lib/assistant";
import type { ItemSummary, Place } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useAsk } from "@/lib/use-ask";
import { askSearch } from "@/server/assistant/functions";
import { fetchItems } from "@/server/items/functions";
import { fetchPlaces } from "@/server/spaces/functions";

const PAGE_SIZE = 30;
const MAX_LISTED = 1000;
const TYPING_PAUSE_MS = 250;
const OWNERS = ["all", "shared", "mine"] as const;
const OWNER_LABELS = {
  all: "items.all",
  shared: "owner.shared",
  mine: "owner.personal",
} as const;

const searchSchema = z.object({
  q: z.string().max(200).optional().catch(undefined),
  owner: z.enum(OWNERS).optional().catch(undefined),
  place: z
    .union([z.uuid(), z.literal("none")])
    .optional()
    .catch(undefined),
  view: z.literal("list").optional().catch(undefined),
  limit: z.int().positive().max(MAX_LISTED).optional().catch(undefined),
});

const SearchBox = ({ value }: { value: string }) => {
  const { t } = useI18n();
  const navigate = useNavigate({ from: Route.fullPath });
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The last search this box asked for. Anything else came from a link or Back. */
  const requested = useRef(value);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (value !== requested.current) {
      requested.current = value;
      setText(value);
    }
  }, [value]);

  const change = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      requested.current = next.trim();
      navigate({
        replace: true,
        search: (current) => ({
          ...current,
          q: next.trim() || undefined,
          limit: undefined,
        }),
      });
    }, TYPING_PAUSE_MS);
  };

  return (
    <div className="search">
      <Search aria-hidden size={20} />
      <input
        aria-label={t("items.searchLabel")}
        maxLength={200}
        onChange={(event) => change(event.target.value)}
        placeholder={t("items.search")}
        type="search"
        value={text}
      />
    </div>
  );
};

const NoItems = ({ filtered }: { filtered: boolean }) => {
  const { t } = useI18n();
  return (
    <div className="card empty enter">
      <span className="tile drawn">
        <Drawing name={filtered ? "lens" : "komono"} size={54} />
      </span>
      <h2>{t(filtered ? "items.noMatchTitle" : "items.emptyTitle")}</h2>
      <p className="secondary">
        {t(filtered ? "items.noMatchBody" : "items.emptyBody")}
      </p>
      {filtered ? (
        <Link
          className={buttonClass({ variant: "quiet" })}
          search={{}}
          to="/items"
        >
          {t("items.clear")}
        </Link>
      ) : null}
    </div>
  );
};

const HeaderActions = () => {
  const { t } = useI18n();
  const asList = Route.useSearch().view === "list";
  return (
    <div className="header-actions">
      <Link
        aria-label={t(asList ? "items.viewPhotos" : "items.viewList")}
        className="icon-button press"
        replace
        resetScroll={false}
        search={(current) => ({
          ...current,
          view: asList ? undefined : ("list" as const),
        })}
        to="/items"
      >
        {asList ? <LayoutGrid aria-hidden /> : <Rows3 aria-hidden />}
      </Link>
      <Link
        aria-label={t("archive.title")}
        className="icon-button press"
        to="/items/archive"
      >
        <Archive aria-hidden />
      </Link>
    </div>
  );
};

const Results = ({ items }: { items: ItemSummary[] }) =>
  Route.useSearch().view === "list" ? (
    <ItemList items={items} />
  ) : (
    <ItemTiles items={items} />
  );

/** FD-03 */
const Filters = ({ places }: { places: Place[] }) => {
  const { t } = useI18n();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const owner = search.owner ?? "all";
  return (
    <div className="filters">
      <fieldset aria-label={t("items.filterOwner")} className="chips">
        {OWNERS.map((option) => (
          <button
            aria-pressed={option === owner}
            className="chip press"
            key={option}
            onClick={() =>
              navigate({
                replace: true,
                search: (current) => ({
                  ...current,
                  owner: option === "all" ? undefined : option,
                  limit: undefined,
                }),
              })
            }
            type="button"
          >
            {t(OWNER_LABELS[option])}
          </button>
        ))}
        <button
          aria-pressed={search.place === "none"}
          className="chip press"
          onClick={() =>
            navigate({
              replace: true,
              search: (current) => ({
                ...current,
                place: current.place === "none" ? undefined : "none",
                limit: undefined,
              }),
            })
          }
          type="button"
        >
          {t("items.noPlace")}
        </button>
      </fieldset>
      <select
        aria-label={t("items.filterPlace")}
        className="chip"
        onChange={(event) => {
          const place = event.target.value || undefined;
          navigate({
            replace: true,
            search: (current) => ({ ...current, place, limit: undefined }),
          });
        }}
        value={search.place ?? ""}
      >
        <option value="">{t("items.anyPlace")}</option>
        <option value="none">{t("spaces.noPlace")}</option>
        {places.map((place) => (
          <option key={place.id} value={place.id}>
            {formatPath(place.path)}
          </option>
        ))}
      </select>
    </div>
  );
};

/** IV-01 with FD-01 to FD-04 */
const ItemsPage = () => {
  const { locale, t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const asking = useAsk();
  const [answer, setAnswer] = useState<{
    question: string;
    result: SearchAnswer;
  } | null>(null);
  const { found, places } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const filtered = Boolean(search.q || search.owner || search.place);
  const question = search.q ?? "";
  // An answer belongs to the question it was asked for.
  const shown = answer?.question === question ? answer.result : null;
  const askClaude = async () => {
    const result = await asking.ask(() =>
      askSearch({ data: { locale, question } })
    );
    if (result) {
      setAnswer({ question, result });
    }
  };

  return (
    <>
      <header className="section-header">
        <h1>{t("nav.items")}</h1>
        <HeaderActions />
      </header>
      <div className="desk-only">
        <SearchBox value={question} />
      </div>
      {question && !shown ? (
        <AskButton onAsk={askClaude} pending={asking.pending} />
      ) : null}
      {asking.error ? (
        <p className="field-error" role="alert">
          {t(asking.error)}
        </p>
      ) : null}
      {shown ? (
        <QuestionAnswer
          answer={shown}
          onClose={() => setAnswer(null)}
          places={places}
        />
      ) : null}
      <Filters places={places} />
      {can(workspace.role, "inventory.edit") ? (
        <Link
          className={`${buttonClass({ variant: "floating" })} desk-only`}
          search={
            search.place && search.place !== "none"
              ? { place: search.place }
              : {}
          }
          to="/items/new"
        >
          <Plus aria-hidden size={20} />
          {t("item.addShort")}
        </Link>
      ) : (
        <p className="note">{t("readOnly.note")}</p>
      )}
      {!shown && found.items.length ? (
        <section className="stack">
          <p className="secondary small" role="status">
            {t("items.count", { count: found.total })}
          </p>
          <Results items={found.items} />
          {found.total > found.items.length ? (
            <Button
              onClick={() =>
                navigate({
                  replace: true,
                  resetScroll: false,
                  search: (current) => ({
                    ...current,
                    limit: Math.min(
                      MAX_LISTED,
                      (current.limit ?? PAGE_SIZE) + PAGE_SIZE
                    ),
                  }),
                })
              }
              type="button"
              variant="quiet"
            >
              {t("items.more")}
            </Button>
          ) : null}
        </section>
      ) : null}
      {shown || found.items.length ? null : <NoItems filtered={filtered} />}
    </>
  );
};

export const Route = createFileRoute("/_app/items/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [found, places] = await Promise.all([
      fetchItems({
        data: {
          query: deps.q ?? "",
          owner: deps.owner ?? "all",
          placeId: deps.place,
          limit: deps.limit ?? PAGE_SIZE,
        },
      }),
      fetchPlaces(),
    ]);
    return { found: unwrap(found), places: unwrap(places) };
  },
  component: ItemsPage,
});
