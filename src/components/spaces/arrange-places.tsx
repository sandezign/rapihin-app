import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { PointerEvent, ReactNode } from "react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { Place } from "@/lib/inventory";
import { canArrange, childrenOf, reorder } from "@/lib/spaces";
import { saveOrder } from "@/server/spaces/functions";
import { RoomChips } from "./room-chips";

const GLIDE: KeyframeAnimationOptions = {
  duration: 200,
  easing: "cubic-bezier(0.23, 1, 0.32, 1)",
};

const isCalm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The others make room: each slides from where it was to where it is now. */
const glide = (tiles: HTMLElement[], change: () => void) => {
  const before = tiles.map((tile) => tile.getBoundingClientRect());
  change();
  if (isCalm()) {
    return;
  }
  for (const [index, tile] of tiles.entries()) {
    const now = tile.getBoundingClientRect();
    const old = before[index] ?? now;
    if (old.left !== now.left || old.top !== now.top) {
      tile.animate(
        [
          {
            translate: `${old.left - now.left}px ${old.top - now.top}px`,
          },
          { translate: "0 0" },
        ],
        GLIDE
      );
    }
  }
};

const tilesBeside = (tile: HTMLElement) =>
  [...(tile.parentElement?.children ?? [])].filter(
    (peer): peer is HTMLElement => peer instanceof HTMLElement
  );

/** Layout boxes, not what is on screen, so a sliding tile never counts as hit. */
const tileAt = (tiles: HTMLElement[], x: number, y: number) =>
  tiles.find((tile) => {
    const parent = tile.offsetParent?.getBoundingClientRect();
    const left = (parent?.left ?? 0) + tile.offsetLeft;
    const top = (parent?.top ?? 0) + tile.offsetTop;
    return (
      x >= left &&
      x <= left + tile.offsetWidth &&
      y >= top &&
      y <= top + tile.offsetHeight
    );
  });

const EDGE = 90;
const SCROLL_STEP = 12;

interface Lifted {
  grabX: number;
  grabY: number;
  ids: string[];
  over?: HTMLElement;
  tile: HTMLElement;
}

/** The handle follows the finger; the new order is saved when it lets go. */
const Handle = ({
  id,
  ids,
  onDrop,
  onOrder,
}: {
  id: string;
  ids: string[];
  onDrop: (ids: string[] | null) => void;
  onOrder: (ids: string[]) => void;
}) => {
  const lifted = useRef<Lifted>(undefined);
  const follow = (event: PointerEvent, { grabX, grabY, tile }: Lifted) => {
    const parent = tile.offsetParent?.getBoundingClientRect();
    const left = (parent?.left ?? 0) + tile.offsetLeft;
    const top = (parent?.top ?? 0) + tile.offsetTop;
    tile.style.translate = `${event.clientX - grabX - left}px ${event.clientY - grabY - top}px`;
  };
  const start = (event: PointerEvent<HTMLSpanElement>) => {
    const tile = event.currentTarget.closest<HTMLElement>(".arrange-tile");
    if (!tile || event.button) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = tile.getBoundingClientRect();
    lifted.current = {
      grabX: event.clientX - box.left,
      grabY: event.clientY - box.top,
      ids,
      tile,
    };
    tile.classList.add("lifted");
  };
  const move = (event: PointerEvent) => {
    const active = lifted.current;
    if (!active) {
      return;
    }
    if (event.clientY < EDGE) {
      window.scrollBy(0, -SCROLL_STEP);
    } else if (event.clientY > window.innerHeight - EDGE * 2) {
      window.scrollBy(0, SCROLL_STEP);
    }
    const tiles = tilesBeside(active.tile);
    const over = tileAt(tiles, event.clientX, event.clientY);
    const target = over?.dataset.place;
    if (over && over !== active.over && target && target !== id) {
      active.ids = reorder(active.ids, id, active.ids.indexOf(target));
      const { ids: next } = active;
      glide(
        tiles.filter((tile) => tile !== active.tile),
        () => flushSync(() => onOrder(next))
      );
    }
    active.over = over;
    follow(event, active);
  };
  const end = (event: PointerEvent) => {
    const active = lifted.current;
    lifted.current = undefined;
    if (!active) {
      return;
    }
    active.tile.classList.remove("lifted");
    glide([active.tile], () => {
      active.tile.style.translate = "";
    });
    const moved = event.type === "pointerup" && active.ids !== ids;
    onDrop(moved ? active.ids : null);
  };
  return (
    <span
      aria-hidden
      className="arrange-handle"
      onPointerCancel={end}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
    >
      <GripVertical size={20} />
    </span>
  );
};

type Orders = Record<string, string[]>;

const ordersOf = (places: Place[]): Orders => {
  const orders: Orders = {};
  for (const { id, parentId } of places) {
    if (parentId) {
      orders[parentId] = [...(orders[parentId] ?? []), id];
    }
  }
  return orders;
};

/**
 * Each change is saved as it is made, one after another. Versions are counted
 * here because the page does not reload between two quick changes.
 */
const useOrders = (places: Place[]) => {
  const [first] = useState(() => ordersOf(places));
  const [orders, setOrders] = useState(first);
  const [error, setError] = useState<MessageKey>();
  const latest = useRef(first);
  const versions = useRef(
    new Map(places.map((place) => [place.id, place.version]))
  );
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));

  const send = async (parentId: string, ids: string[]) => {
    const known = versions.current;
    try {
      const result = await saveOrder({
        data: {
          parentId,
          places: ids.map((id) => ({
            id,
            expectedVersion: known.get(id) ?? 1,
          })),
        },
      });
      if (!result.ok) {
        setError(`error.${result.code}`);
        return false;
      }
      for (const id of ids) {
        known.set(id, (known.get(id) ?? 1) + 1);
      }
      return true;
    } catch {
      setError("error.unexpected");
      return false;
    }
  };
  const commit = (parentId: string, ids: string[]) => {
    latest.current = { ...latest.current, [parentId]: ids };
    setOrders(latest.current);
    // After one failure the rest would build on an order nobody saved.
    queue.current = queue.current.then((ok) => ok && send(parentId, ids));
    return queue.current;
  };
  const changed = () =>
    Object.entries(first).filter(
      ([parentId, ids]) => ids.join() !== latest.current[parentId]?.join()
    );
  return {
    changed,
    commit,
    error,
    orders,
    settled: () => queue.current,
  };
};

const Tile = ({
  children,
  ids,
  onCommit,
  onSelect,
  place,
  selected,
  wide,
  onOrder,
  position,
}: {
  children?: ReactNode;
  ids: string[];
  onCommit: (ids: string[]) => void;
  onOrder: (ids: string[] | null) => void;
  onSelect: (place: Place) => void;
  place: Place;
  position: number;
  selected: boolean;
  wide: boolean;
}) => (
  <li
    className={`arrange-tile ${wide ? "wide" : ""} ${selected ? "selected" : ""}`}
    data-place={place.id}
    style={{ order: position }}
  >
    <div className="arrange-header">
      {ids.length > 1 ? (
        <>
          <button
            aria-pressed={selected}
            className="arrange-name"
            onClick={() => onSelect(place)}
            type="button"
          >
            {place.name}
          </button>
          <Handle
            id={place.id}
            ids={ids}
            onDrop={(next) => {
              onOrder(null);
              if (next) {
                onCommit(next);
              }
            }}
            onOrder={onOrder}
          />
        </>
      ) : (
        <span className="arrange-name">{place.name}</span>
      )}
    </div>
    {children}
  </li>
);

/** D-50: storage in a room, and sections in storage, in the order they stand at home. */
export const ArrangePlaces = ({
  onChooseRoom,
  onDone,
  places,
  roomId,
  rooms,
}: {
  onChooseRoom: (roomId: string) => void;
  onDone: () => Promise<void>;
  places: Place[];
  roomId: string;
  rooms: Place[];
}) => {
  const { t } = useI18n();
  const showToast = useToast();
  const { changed, commit, error, orders, settled } = useOrders(places);
  const [selected, setSelected] = useState<Place | null>(null);
  /** The order shown while a tile is dragged, before it is let go. */
  const [preview, setPreview] = useState<Orders>({});
  const [leaving, setLeaving] = useState(false);

  const siblings = selected?.parentId ? (orders[selected.parentId] ?? []) : [];
  const at = selected ? siblings.indexOf(selected.id) : -1;
  const step = (by: number) => {
    const tile = document.querySelector<HTMLElement>(
      `[data-place="${selected?.id}"]`
    );
    if (selected?.parentId && tile) {
      const { id, parentId } = selected;
      glide(tilesBeside(tile), () =>
        flushSync(() => {
          commit(parentId, reorder(siblings, id, at + by));
        })
      );
    }
  };
  const finish = async () => {
    setLeaving(true);
    const saved = await settled();
    const groups = changed();
    await onDone();
    if (saved && groups.length) {
      showToast(t("spaces.arranged"), {
        label: t("common.undo"),
        onAction: async () => {
          const results = await Promise.all(
            groups.map(([parentId, ids]) => commit(parentId, ids))
          );
          await onDone();
          showToast(
            t(results.every(Boolean) ? "common.undone" : "error.unexpected")
          );
        },
      });
    }
  };

  const tilesIn = (parentId: string): ReactNode => {
    const ids = orders[parentId] ?? [];
    const shown = preview[parentId] ?? ids;
    // The page keeps its own order while a tile moves, because a touch ends if
    // the element it started on is taken out of the page.
    return ids.map((id) => {
      const place = places.find((candidate) => candidate.id === id);
      if (!place) {
        return null;
      }
      const inside = childrenOf(places, id).length;
      return (
        <Tile
          ids={ids}
          key={id}
          onCommit={(next) => {
            setSelected(place);
            commit(parentId, next);
          }}
          onOrder={(next) => setPreview(next ? { [parentId]: next } : {})}
          onSelect={setSelected}
          place={place}
          position={shown.indexOf(id)}
          selected={selected?.id === id}
          wide={inside > 0 || ids.length === 1}
        >
          {inside ? <ul className="arrange-inside">{tilesIn(id)}</ul> : null}
        </Tile>
      );
    });
  };

  return (
    <>
      <header className="section-header">
        <div>
          <h1>{t("spaces.arrange")}</h1>
          <p className="secondary small">{t("spaces.arrangeBody")}</p>
        </div>
        <button
          className="button compact press"
          disabled={leaving}
          onClick={finish}
          type="button"
        >
          {t("common.done")}
        </button>
      </header>
      {error ? (
        <p className="note error" role="alert">
          {t(error)}
        </p>
      ) : null}
      <RoomChips
        onChoose={(id) => {
          setSelected(null);
          onChooseRoom(id);
        }}
        roomId={roomId}
        rooms={rooms}
      />
      {canArrange(places, roomId) ? (
        <ul className="arrange-wall">{tilesIn(roomId)}</ul>
      ) : (
        <p className="secondary">{t("spaces.arrangeNone")}</p>
      )}
      <div className="bottom-tray held">
        {selected ? (
          <>
            <span className="row-text" role="status">
              <span className="row-title">{selected.name}</span>
              <span className="secondary small">
                {t("spaces.position", {
                  position: at + 1,
                  total: siblings.length,
                })}
              </span>
            </span>
            <button
              aria-label={t("spaces.earlier", { name: selected.name })}
              className="icon-button raised press"
              disabled={at <= 0}
              onClick={() => step(-1)}
              type="button"
            >
              <ArrowUp aria-hidden size={20} />
            </button>
            <button
              aria-label={t("spaces.later", { name: selected.name })}
              className="icon-button raised press"
              disabled={at >= siblings.length - 1}
              onClick={() => step(1)}
              type="button"
            >
              <ArrowDown aria-hidden size={20} />
            </button>
          </>
        ) : (
          <span className="arrange-tip">{t("spaces.arrangeTip")}</span>
        )}
      </div>
    </>
  );
};
