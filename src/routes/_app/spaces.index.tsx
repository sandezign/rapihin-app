import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import {
  Archive,
  ArrowUpDown,
  ChevronRight,
  Images,
  LayoutGrid,
  Plus,
} from "lucide-react";
import { useLayoutEffect, useMemo, useState } from "react";
import { z } from "zod";
import { AddPlaceDialog } from "@/components/spaces/add-place";
import { ArrangePlaces } from "@/components/spaces/arrange-places";
import { Cabinets } from "@/components/spaces/cabinets";
import { FindItem } from "@/components/spaces/find-item";
import { LooseTray } from "@/components/spaces/loose-tray";
import { PhotoTrays } from "@/components/spaces/photo-trays";
import { RoomChips } from "@/components/spaces/room-chips";
import { SpacesContext } from "@/components/spaces/spaces-context";
import { useItemDrag } from "@/components/spaces/use-item-drag";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary, Place } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { canArrange, childrenOf, roomOf } from "@/lib/spaces";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { relocateItem, takeBackMove } from "@/server/items/functions";
import { fetchSpaces, savePlace } from "@/server/spaces/functions";

/** ON-02: common rooms to start from, so nobody faces an empty page. */
const FirstRooms = () => {
  const { t } = useI18n();
  const { error, pending, save } = useSave();
  return (
    <div className="card empty enter">
      <span className="tile">
        <LayoutGrid aria-hidden size={28} />
      </span>
      <h2>{t("spaces.emptyTitle")}</h2>
      <p className="secondary">{t("spaces.emptyBody")}</p>
      <div className="chips">
        {t("spaces.suggestions")
          .split("|")
          .map((name) => (
            <button
              className="chip press"
              disabled={pending}
              key={name}
              onClick={() =>
                save(() =>
                  savePlace({
                    data: {
                      name,
                      parentId: null,
                      requestId: crypto.randomUUID(),
                    },
                  })
                )
              }
              type="button"
            >
              + {name}
            </button>
          ))}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
};

interface Flight {
  from: DOMRect;
  id: string;
}

/** The photo travels from where it was let go to its place. */
const useLanding = (flight?: Flight) => {
  useLayoutEffect(() => {
    if (!flight) {
      return;
    }
    const thumb = [
      ...document.querySelectorAll(`[data-item="${flight.id}"] .thumb`),
    ].find((element) => element.checkVisibility());
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!thumb || calm) {
      return;
    }
    const to = thumb.getBoundingClientRect();
    const { from } = flight;
    thumb.animate(
      [
        {
          transformOrigin: "0 0",
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`,
          zIndex: 5,
        },
        { transformOrigin: "0 0", transform: "none", zIndex: 5 },
      ],
      { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
    );
  }, [flight]);
};

interface Move {
  id: string;
  placeId: string | null;
}

/** Shows a move at once, and saves it. The items reload when it is done. */
const useMoves = (items: ItemSummary[], places: Place[]) => {
  const { t } = useI18n();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const [move, setMove] = useState<Move | null>(null);
  const shown = useMemo(
    () =>
      move
        ? items.map((item) =>
            item.id === move.id ? { ...item, placeId: move.placeId } : item
          )
        : items,
    [items, move]
  );
  const place = async (item: ItemSummary, placeId: string | null) => {
    setMove({ id: item.id, placeId });
    const target = { id: item.id, expectedVersion: item.version };
    const saved = await save(() =>
      relocateItem({ data: { ...target, placeId } })
    );
    setMove(null);
    if (!saved) {
      return;
    }
    const name = places.find((candidate) => candidate.id === placeId)?.name;
    showToast(
      name
        ? t("spaces.placed", { item: item.name, place: name })
        : t("spaces.unplaced", { item: item.name }),
      {
        label: t("common.undo"),
        onAction: async () => {
          const undone = await save(() =>
            takeBackMove({
              data: { ...target, expectedVersion: item.version + 1 },
            })
          );
          if (undone) {
            showToast(t("common.undone"));
          }
        },
      }
    );
  };
  /** Counts come from the server, so they include items too many to show. */
  const shift = (placeId: string | null) => {
    const from = items.find((item) => item.id === move?.id)?.placeId ?? null;
    return move
      ? Number(move.placeId === placeId) - Number(from === placeId)
      : 0;
  };
  return { error, items: shown, pending, place, shift };
};

const Stage = ({
  dragFrom,
  editable,
  onArrange,
  onRoom,
  places,
  room,
  rooms,
  trays,
}: {
  /** The room a drag started in. It stays in the page, hidden, until the drop. */
  dragFrom?: string;
  editable: boolean;
  onArrange: () => void;
  onRoom: (roomId: string) => void;
  places: Place[];
  room: Place;
  rooms: Place[];
  trays: boolean;
}) => {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  if (trays) {
    return <PhotoTrays onOpen={onRoom} places={places} rooms={rooms} />;
  }
  return (
    <>
      <RoomChips onChoose={onRoom} roomId={room.id} rooms={rooms} />
      {childrenOf(places, room.id).length ? null : (
        <p className="secondary small">{t("spaces.noStorage")}</p>
      )}
      {rooms
        .filter(({ id }) => id === room.id || id === dragFrom)
        .map((shown) => (
          <Cabinets
            hidden={shown.id !== room.id}
            key={shown.id}
            places={places}
            room={shown}
          />
        ))}
      <div className="room-actions">
        <Link
          className="text-link"
          params={{ placeId: room.id }}
          to="/spaces/$placeId"
        >
          {t("spaces.open", { name: room.name })}
        </Link>
        {editable ? (
          <button
            className="text-link"
            onClick={() => setAdding(true)}
            type="button"
          >
            <Plus aria-hidden size={16} />
            {t("spaces.addStorage")}
          </button>
        ) : null}
        {editable && canArrange(places, room.id) ? (
          <button className="text-link" onClick={onArrange} type="button">
            <ArrowUpDown aria-hidden size={16} />
            {t("spaces.arrange")}
          </button>
        ) : null}
      </div>
      {adding ? (
        <AddPlaceDialog onClose={() => setAdding(false)} parent={room} />
      ) : null}
    </>
  );
};

const stageClass = (holding: boolean, finding: boolean) =>
  `spaces ${holding ? "holding" : ""} ${finding && !holding ? "finding" : ""}`;

/** Rooms, with items that can be found, dragged or placed with a tap. */
const Rooms = ({
  editable,
  onArrange,
  room,
  rooms,
  setRoom,
}: {
  editable: boolean;
  onArrange: () => void;
  room: Place;
  rooms: Place[];
  setRoom: (roomId: string) => void;
}) => {
  const { t } = useI18n();
  const data = Route.useLoaderData();
  const { places, unplaced } = data;
  const trays = Route.useSearch().view === "trays";
  const { error, items, pending, place, shift } = useMoves(data.items, places);
  const [foundId, setFoundId] = useState<string | null>(null);
  const [heldId, setHeldId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; room: string } | null>(null);
  const [flight, setFlight] = useState<Flight>();
  useLanding(flight);

  const byId = (id: string | null) => items.find((item) => item.id === id);
  const found = byId(foundId);
  const held = byId(heldId);
  const loose = items.filter((item) => !item.placeId);
  const nameOf = (id: string) =>
    places.find((candidate) => candidate.id === id)?.name ?? "";

  useItemDrag({
    enabled: editable && !(pending || held),
    labelFor: (id, placeId) => {
      const current = byId(id)?.placeId ?? null;
      if (placeId === null) {
        return current ? t("spaces.dropOut") : undefined;
      }
      return t(current === placeId ? "spaces.dropSame" : "spaces.putIn", {
        place: nameOf(placeId),
      });
    },
    onLift: (id) => setDrag({ id, room: room.id }),
    onRoom: (roomId) =>
      setDrag((current) => current && { ...current, room: roomId }),
    onDrop: (id, drop, from) => {
      const item = byId(id);
      setDrag(null);
      setFlight({ from, id });
      if (!(item && drop) || drop.placeId === item.placeId) {
        return;
      }
      setFoundId(null);
      if (drag && drop.placeId && drag.room !== room.id) {
        setRoom(drag.room);
      }
      place(item, drop.placeId);
    },
  });

  const find = (item?: ItemSummary) => {
    setFoundId(item?.id ?? null);
    const foundRoom = roomOf(places, item?.placeId ?? null);
    if (foundRoom && foundRoom !== room.id) {
      setRoom(foundRoom);
    }
  };
  const looseTotal = unplaced.total + shift(null);
  const openRoom = rooms.find(({ id }) => id === drag?.room) ?? room;

  return (
    <SpacesContext
      value={{
        countAt: (id) =>
          (places.find((candidate) => candidate.id === id)?.itemCount ?? 0) +
          shift(id),
        draggingId: drag?.id,
        foundId,
        holding: Boolean(drag ?? held),
        // The item someone looked for is never hidden behind "more".
        itemsAt: (id) =>
          items
            .filter((item) => item.placeId === id)
            .sort(
              (a, b) => Number(b.id === foundId) - Number(a.id === foundId)
            ),
        put: held
          ? (placeId) => {
              setHeldId(null);
              place(held, placeId);
            }
          : undefined,
      }}
    >
      {error ? (
        <p className="note error offline-note" role="alert">
          {t(error)}
        </p>
      ) : null}
      <FindItem found={found} items={items} onFind={find} />
      <div className={stageClass(Boolean(drag ?? held), Boolean(found))}>
        <Stage
          dragFrom={drag ? room.id : undefined}
          editable={editable}
          onArrange={onArrange}
          onRoom={setRoom}
          places={places}
          room={openRoom}
          rooms={rooms}
          trays={trays}
        />
        {editable ? (
          <>
            <p className="secondary small">{t("spaces.dragHint")}</p>
            <LooseTray
              held={held}
              items={loose}
              onPick={(item) => {
                setFoundId(null);
                setHeldId(item?.id ?? null);
              }}
              total={looseTotal}
            />
          </>
        ) : null}
      </div>
    </SpacesContext>
  );
};

const Header = ({ editable, rooms }: { editable: boolean; rooms: number }) => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const search = Route.useSearch();
  const [adding, setAdding] = useState(false);
  const trays = search.view === "trays";
  const label = t(trays ? "spaces.viewCabinets" : "spaces.viewTrays");
  return (
    <header className="section-header">
      <div>
        <h1>{t("nav.spaces")}</h1>
        <p className="secondary small">
          {workspace.name} · {t("spaces.count", { count: rooms })}
        </p>
      </div>
      <div className="header-actions">
        {rooms ? (
          <Link
            aria-label={label}
            className="icon-button press"
            replace
            search={{ ...search, view: trays ? undefined : "trays" }}
            title={label}
            to="/spaces"
          >
            {trays ? (
              <Archive aria-hidden size={22} />
            ) : (
              <Images aria-hidden size={22} />
            )}
          </Link>
        ) : null}
        {editable ? (
          <Button
            aria-label={t("spaces.addRoom")}
            compact
            onClick={() => setAdding(true)}
            type="button"
            variant="quiet"
          >
            <Plus aria-hidden size={18} />
            {t("spaces.addRoomShort")}
          </Button>
        ) : null}
      </div>
      {adding ? (
        <AddPlaceDialog onClose={() => setAdding(false)} parent={null} />
      ) : null}
    </header>
  );
};

/** SP-01 Rooms overview */
const SpacesPage = () => {
  const { t } = useI18n();
  const router = useRouter();
  const navigate = Route.useNavigate();
  const { workspace } = Route.useRouteContext();
  const { places, unplaced } = Route.useLoaderData();
  const search = Route.useSearch();
  const [arranging, setArranging] = useState(false);
  const editable = can(workspace.role, "inventory.edit");
  const rooms = places.filter((place) => place.type === "room");
  const room = rooms.find(({ id }) => id === search.room) ?? rooms[0];
  const setRoom = (roomId: string) =>
    navigate({
      replace: true,
      resetScroll: false,
      search: (current) => ({
        view: arranging ? undefined : current.view,
        room: roomId,
      }),
    });

  if (arranging && room) {
    return (
      <ArrangePlaces
        onChooseRoom={setRoom}
        onDone={async () => {
          await router.invalidate();
          setArranging(false);
        }}
        places={places}
        roomId={room.id}
        rooms={rooms}
      />
    );
  }
  return (
    <>
      <Header editable={editable} rooms={rooms.length} />
      {room ? (
        <Rooms
          editable={editable}
          onArrange={() => setArranging(true)}
          room={room}
          rooms={rooms}
          setRoom={setRoom}
        />
      ) : null}
      {unplaced.total && !(editable && room) ? (
        <Link
          className="card row attention press"
          search={{ place: "none" }}
          to="/items"
        >
          <span className="tile">{unplaced.total}</span>
          <span className="row-text">
            <span className="row-title">{t("spaces.noPlace")}</span>
            <span className="secondary small">{t("spaces.noPlaceBody")}</span>
          </span>
          <ChevronRight aria-hidden size={20} />
        </Link>
      ) : null}
      {editable && !room ? <FirstRooms /> : null}
      {editable ? null : <p className="note">{t("readOnly.note")}</p>}
    </>
  );
};

export const Route = createFileRoute("/_app/spaces/")({
  validateSearch: z.object({
    room: z.uuid().optional().catch(undefined),
    view: z.literal("trays").optional().catch(undefined),
  }),
  loader: async () => {
    const { items, places, unplaced } = unwrap(await fetchSpaces());
    // A large home may list only its latest items, so add those without a place.
    const known = new Set(items.map((item) => item.id));
    return {
      items: [
        ...items,
        ...unplaced.items.filter((item) => !known.has(item.id)),
      ],
      places,
      unplaced,
    };
  },
  component: SpacesPage,
});
