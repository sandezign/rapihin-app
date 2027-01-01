import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronRight, Plus, Search } from "lucide-react";
import type { CSSProperties, FormEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Rapi } from "@/components/assistant/rapi";
import { formatPath } from "@/components/items/item-list";
import { Thumb } from "@/components/items/thumb";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { askLater } from "@/lib/pending-question";
import { fetchItems } from "@/server/items/functions";

const PAGES = new Set(["/home", "/items", "/all"]);
const HITS = 4;
const TYPING_PAUSE_MS = 250;
const QUERY_LENGTH = 200;
/** Scrolling this far down makes the pill small; this far up restores it. */
const TUCK_AFTER = 28;
const UNTUCK_AFTER = 14;
const KEYBOARD_MIN = 90;

/** True while the person is reading down the page. */
const useTucked = (path: string) => {
  const [tucked, setTucked] = useState(false);
  const [page, setPage] = useState(path);
  if (page !== path) {
    setPage(path);
    setTucked(false);
  }
  useEffect(() => {
    let last = window.scrollY;
    let travelled = 0;
    const onScroll = () => {
      const now = Math.max(0, window.scrollY);
      const step = now - last;
      last = now;
      travelled =
        Math.sign(travelled) === Math.sign(step) ? travelled + step : step;
      if (now < 24 || travelled < -UNTUCK_AFTER) {
        setTucked(false);
      } else if (travelled > TUCK_AFTER) {
        setTucked(true);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return tucked;
};

/** How far the on-screen keyboard covers the bottom of the page. */
const useKeyboard = (active: boolean) => {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!(active && viewport)) {
      setHeight(0);
      return;
    }
    const measure = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      setHeight(covered > KEYBOARD_MIN ? covered : 0);
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
    };
  }, [active]);
  return height;
};

const Results = ({
  canAdd,
  found,
  onAsk,
  query,
}: {
  canAdd: boolean;
  found: { items: ItemSummary[]; total: number };
  onAsk: () => void;
  query: string;
}) => {
  const { t } = useI18n();
  return (
    <ul className="card list pill-results">
      <li className="visually-hidden" role="status">
        {t("pill.results", { count: found.total })}
      </li>
      {found.items.map((item) => (
        <li key={item.id}>
          <Link
            className="row press"
            params={{ itemId: item.id }}
            to="/items/$itemId"
          >
            <Thumb drawingSize={24} item={item} />
            <span className="row-text">
              <span className="row-title">{item.name}</span>
              <span className="secondary small">
                {item.placePath
                  ? formatPath(item.placePath)
                  : t("location.none")}
              </span>
            </span>
            <ChevronRight aria-hidden size={16} />
          </Link>
        </li>
      ))}
      {found.total > found.items.length ? (
        <li>
          <Link className="row press" search={{ q: query }} to="/items">
            <span className="row-text row-title">
              {t("pill.seeAll", { count: found.total })}
            </span>
            <ChevronRight aria-hidden size={16} />
          </Link>
        </li>
      ) : null}
      {found.total ? null : (
        <li>
          <p className="secondary pill-none">{t("pill.none", { query })}</p>
          {canAdd ? (
            <Link className="row press" to="/items/new">
              <span className="pill-icon">
                <Plus aria-hidden size={20} />
              </span>
              <span className="row-text row-title">{t("pill.addNew")}</span>
            </Link>
          ) : null}
        </li>
      )}
      <li>
        <button className="row press" onClick={onAsk} type="button">
          <span className="pill-icon">
            <Rapi size={30} />
          </span>
          <span className="row-text row-title">
            {t("pill.askRapi", { query })}
          </span>
        </button>
      </li>
    </ul>
  );
};

/**
 * Phones: a small floating search above the menu on Home, Items and All
 * (ADR-001-42). On Items it filters the list; elsewhere it shows matches from
 * the same server function, so the same visibility rule applies.
 */
export const SearchPill = ({ canAdd }: { canAdd: boolean }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const path = useRouterState({ select: (state) => state.location.pathname });
  const searched = useRouterState({
    select: (state) => (state.location.search as { q?: string }).q ?? "",
  });
  // A new home shows its one next step, not a search over nothing.
  const newHome = useRouterState({
    select: (state) => {
      const home = state.matches.find((match) => match.pathname === "/home")
        ?.loaderData as
        | { overview: { items: number; released: number } }
        | undefined;
      return home ? home.overview.items + home.overview.released === 0 : false;
    },
  });
  const onItems = path === "/items";
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [found, setFound] = useState<{
    items: ItemSummary[];
    query: string;
    total: number;
  } | null>(null);
  const tucked = useTucked(path);
  const keyboard = useKeyboard(focused);
  const query = text.trim();
  const open = focused || query !== "";

  // Words stay while the list they filter is open, and leave with the page.
  const [page, setPage] = useState("");
  if (page !== path) {
    setPage(path);
    setText(onItems ? searched : "");
  }

  // A filter cleared or followed elsewhere on Items replaces the words here.
  const requested = useRef(searched);
  useEffect(() => {
    if (searched !== requested.current) {
      requested.current = searched;
      setText(searched);
    }
  }, [searched]);

  useEffect(() => {
    if (onItems) {
      if (query === requested.current) {
        return;
      }
      const timer = setTimeout(() => {
        requested.current = query;
        navigate({
          replace: true,
          search: (current) => ({
            ...current,
            limit: undefined,
            q: query || undefined,
            view: current.view === "list" ? "list" : undefined,
          }),
          to: "/items",
        });
      }, TYPING_PAUSE_MS);
      return () => clearTimeout(timer);
    }
    if (!query) {
      setFound(null);
      return;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await fetchItems({
        data: { limit: HITS, owner: "all", query },
      }).catch(() => null);
      if (!stale && result?.ok) {
        setFound({ ...result.data, query });
      }
    }, TYPING_PAUSE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, onItems, navigate]);

  if (!PAGES.has(path) || (path === "/home" && newHome)) {
    return null;
  }

  const label = t(onItems ? "items.searchLabel" : "pill.label");
  const placeholder = t(onItems ? "items.search" : "pill.search");
  const close = () => {
    setText("");
    input.current?.blur();
  };
  const ask = () => {
    askLater(query);
    navigate({ to: "/assistant" });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (query && !onItems) {
      navigate({ search: { q: query }, to: "/items" });
    }
    input.current?.blur();
  };

  return (
    <div
      className={`search-dock ${open ? "open" : ""} ${tucked && !open ? "tucked" : ""} ${keyboard ? "with-keyboard" : ""}`}
      style={{ "--keyboard": `${keyboard}px` } as CSSProperties}
    >
      {open && query && !onItems && found ? (
        <Results
          canAdd={canAdd}
          found={found}
          onAsk={ask}
          query={found.query}
        />
      ) : null}
      <search>
        <form className="search-pill" onSubmit={submit}>
          <label className="pill-lead" htmlFor={inputId}>
            <Search aria-hidden size={19} />
            <span className="visually-hidden">{label}</span>
          </label>
          <input
            autoComplete="off"
            enterKeyHint="search"
            id={inputId}
            maxLength={QUERY_LENGTH}
            onBlur={() => setFocused(false)}
            onChange={(event) => setText(event.target.value)}
            onFocus={() => setFocused(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                close();
              }
            }}
            placeholder={placeholder}
            ref={input}
            size={placeholder.length}
            type="text"
            value={text}
          />
          {open ? (
            <button
              aria-label={t("pill.close")}
              className="pill-button close press"
              onClick={close}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              <Plus aria-hidden size={19} />
            </button>
          ) : null}
          {!open && canAdd ? (
            <Link
              aria-label={t("item.add")}
              className="pill-button press"
              to="/items/new"
            >
              <Plus aria-hidden size={19} />
            </Link>
          ) : null}
        </form>
      </search>
    </div>
  );
};
