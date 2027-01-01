import { Link } from "@tanstack/react-router";
import { ChevronRight, Search, X } from "lucide-react";
import { useId, useState } from "react";
import { formatPath } from "@/components/items/item-list";
import { Thumb } from "@/components/items/thumb";
import { IconButton } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { matchItems, searchWords } from "@/lib/spaces";

const SUGGESTIONS = 4;

const Suggestions = ({
  items,
  onFind,
  query,
}: {
  items: ItemSummary[];
  onFind: (item: ItemSummary) => void;
  query: string;
}) => {
  const { t } = useI18n();
  const matches = matchItems(items, query).slice(0, SUGGESTIONS);
  return (
    <div className="suggestions">
      {matches.map((item) => (
        <button key={item.id} onClick={() => onFind(item)} type="button">
          <Thumb item={item} />
          <span className="row-text">
            <span className="row-title">{item.name}</span>
            <span className="secondary small">
              {item.placePath ? formatPath(item.placePath) : t("location.none")}
            </span>
          </span>
        </button>
      ))}
      {matches.length ? null : (
        <p className="secondary small">{t("spaces.notFound")}</p>
      )}
    </div>
  );
};

/** Finds an item and lights up the place it is in. */
export const FindItem = ({
  found,
  items,
  onFind,
}: {
  found?: ItemSummary;
  items: ItemSummary[];
  onFind: (item?: ItemSummary) => void;
}) => {
  const { t } = useI18n();
  const id = useId();
  const [query, setQuery] = useState("");
  const clear = () => {
    setQuery("");
    onFind();
  };
  const find = (item?: ItemSummary) => {
    if (item) {
      setQuery(item.name);
      onFind(item);
    }
  };
  return (
    <form
      className="find-item"
      onSubmit={(event) => {
        event.preventDefault();
        find(matchItems(items, query)[0]);
      }}
    >
      <div className="search">
        <Search aria-hidden size={20} />
        <label className="visually-hidden" htmlFor={id}>
          {t("spaces.findLabel")}
        </label>
        <input
          autoComplete="off"
          enterKeyHint="search"
          id={id}
          onChange={(event) => {
            setQuery(event.target.value);
            onFind();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              clear();
            }
          }}
          placeholder={t("spaces.findPlaceholder")}
          value={query}
        />
        {query ? (
          <IconButton
            aria-label={t("spaces.findClear")}
            onClick={clear}
            type="button"
          >
            <X aria-hidden size={20} />
          </IconButton>
        ) : null}
      </div>
      {found || !searchWords(query).length ? null : (
        <Suggestions items={items} onFind={find} query={query} />
      )}
      {found ? (
        <Link
          className="found-item press"
          params={{ itemId: found.id }}
          to="/items/$itemId"
        >
          <span className="row-text">
            <span className="row-title">{found.name}</span>
            <span className="secondary small">
              {found.placePath
                ? formatPath(found.placePath)
                : t("location.none")}
            </span>
          </span>
          <ChevronRight aria-hidden size={20} />
        </Link>
      ) : null}
    </form>
  );
};
