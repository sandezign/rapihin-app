import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Archive, Package, Plus, Search, SearchX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { formatPath, ItemList } from "@/components/items/item-list";
import { useI18n } from "@/i18n/provider";
import { CATEGORIES } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { planItemSearch } from "@/server/assistant/functions";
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
  category: z.enum(CATEGORIES).optional().catch(undefined),
  place: z
    .union([z.uuid(), z.literal("none")])
    .optional()
    .catch(undefined),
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

  /** FD-02: Enter reads the sentence and turns it into the filters below. */
  const interpret = async () => {
    const sentence = text.trim();
    if (!sentence) {
      return;
    }
    clearTimeout(timer.current);
    const plan = await planItemSearch({ data: { text: sentence } }).catch(
      () => null
    );
    if (!plan?.ok) {
      return;
    }
    const { category, owner, placeId, query } = plan.data;
    requested.current = query;
    setText(query);
    navigate({
      replace: true,
      search: (current) => ({
        ...current,
        q: query || undefined,
        owner: owner === "all" ? current.owner : owner,
        place: placeId ?? current.place,
        category: category ?? current.category,
        limit: undefined,
      }),
    });
  };

  return (
    <div className="search">
      <Search aria-hidden size={20} />
      <input
        aria-label={t("items.searchLabel")}
        enterKeyHint="search"
        maxLength={200}
        onChange={(event) => change(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            interpret();
          }
        }}
        placeholder={t("items.search")}
        type="search"
        value={text}
      />
    </div>
  );
};

const NoItems = ({ filtered }: { filtered: boolean }) => {
  const { t } = useI18n();
  const Icon = filtered ? SearchX : Package;
  return (
    <div className="card empty enter">
      <span className="tile">
        <Icon aria-hidden size={28} />
      </span>
      <h2>{t(filtered ? "items.noMatchTitle" : "items.emptyTitle")}</h2>
      <p className="secondary">
        {t(filtered ? "items.noMatchBody" : "items.emptyBody")}
      </p>
      {filtered ? (
        <Link className="button quiet press" search={{}} to="/items">
          {t("items.clear")}
        </Link>
      ) : null}
    </div>
  );
};

/** IV-01 with FD-01 and FD-03 */
const ItemsPage = () => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const { found, places } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const owner = search.owner ?? "all";
  const filtered = Boolean(
    search.q || search.owner || search.place || search.category
  );

  return (
    <>
      <header className="section-header">
        <h1>{t("nav.items")}</h1>
        <Link className="text-link press" to="/items/archive">
          <Archive aria-hidden size={18} />
          {t("archive.title")}
        </Link>
      </header>
      <SearchBox value={search.q ?? ""} />
      <p className="secondary small">{t("items.plainHint")}</p>
      {search.category ? (
        <div className="chips">
          <button
            aria-label={t("items.clearCategory", {
              category: t(`category.${search.category}`),
            })}
            aria-pressed
            className="chip press"
            onClick={() =>
              navigate({
                replace: true,
                search: (current) => ({ ...current, category: undefined }),
              })
            }
            type="button"
          >
            {t(`category.${search.category}`)} ×
          </button>
        </div>
      ) : null}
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
      {can(workspace.role, "inventory.edit") ? (
        <Link
          className="button floating press"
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
      {found.items.length ? (
        <section className="stack">
          <p className="secondary small" role="status">
            {t("items.count", { count: found.total })}
          </p>
          <ItemList items={found.items} />
          {found.total > found.items.length ? (
            <button
              className="button quiet press"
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
            >
              {t("items.more")}
            </button>
          ) : null}
        </section>
      ) : (
        <NoItems filtered={filtered} />
      )}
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
          category: deps.category,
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
