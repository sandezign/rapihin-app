import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, LayoutGrid, Plus } from "lucide-react";
import { useState } from "react";
import { AddPlaceDialog } from "@/components/spaces/add-place";
import { useI18n } from "@/i18n/provider";
import type { Place } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { fetchHome } from "@/server/items/functions";
import { fetchPlaces, savePlace } from "@/server/spaces/functions";

const RoomCard = ({
  editable,
  places,
  room,
}: {
  editable: boolean;
  places: Place[];
  room: Place;
}) => {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const storage = places.filter((place) => place.parentId === room.id);
  const nested = storage.flatMap((place) => [
    place,
    ...places.filter((child) => child.parentId === place.id),
  ]);
  const total = [room, ...nested].reduce(
    (sum, place) => sum + place.itemCount,
    0
  );
  return (
    <li>
      <details>
        <summary className="row">
          <span className="row-text">
            <span className="row-title">{room.name}</span>
            <span className="secondary small">
              {t("items.count", { count: total })}
            </span>
          </span>
          <ChevronDown aria-hidden className="chevron" size={20} />
        </summary>
        <div className="nested">
          {[room, ...nested].map((place) => (
            <Link
              className={`nested-row ${place.type}`}
              key={place.id}
              params={{ placeId: place.id }}
              to="/spaces/$placeId"
            >
              <span>
                {place.type === "room"
                  ? t("spaces.open", { name: place.name })
                  : place.name}
              </span>
              <span className="secondary">{place.itemCount}</span>
            </Link>
          ))}
          {editable ? (
            <button
              className="nested-row text-link"
              onClick={() => setAdding(true)}
              type="button"
            >
              + {t("spaces.addStorage")}
            </button>
          ) : null}
        </div>
      </details>
      {adding ? (
        <AddPlaceDialog onClose={() => setAdding(false)} parent={room} />
      ) : null}
    </li>
  );
};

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

/** SP-01 Rooms overview */
const SpacesPage = () => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const { places, unplaced } = Route.useLoaderData();
  const [adding, setAdding] = useState(false);
  const editable = can(workspace.role, "inventory.edit");
  const rooms = places.filter((place) => place.type === "room");
  return (
    <>
      <header className="section-header">
        <div>
          <h1>{t("nav.spaces")}</h1>
          <p className="secondary small">
            {workspace.name} · {t("spaces.count", { count: rooms.length })}
          </p>
        </div>
        {editable ? (
          <button
            aria-label={t("spaces.addRoom")}
            className="button quiet compact press"
            onClick={() => setAdding(true)}
            type="button"
          >
            <Plus aria-hidden size={18} />
            {t("spaces.addRoomShort")}
          </button>
        ) : null}
      </header>
      {unplaced ? (
        <Link
          className="card row attention press"
          search={{ place: "none" }}
          to="/items"
        >
          <span className="tile">{unplaced}</span>
          <span className="row-text">
            <span className="row-title">{t("spaces.noPlace")}</span>
            <span className="secondary small">{t("spaces.noPlaceBody")}</span>
          </span>
          <ChevronRight aria-hidden size={20} />
        </Link>
      ) : null}
      {rooms.length ? (
        <ul className="card list">
          {rooms.map((room) => (
            <RoomCard
              editable={editable}
              key={room.id}
              places={places}
              room={room}
            />
          ))}
        </ul>
      ) : null}
      {editable && !rooms.length ? <FirstRooms /> : null}
      {editable ? null : <p className="note">{t("readOnly.note")}</p>}
      {adding ? (
        <AddPlaceDialog onClose={() => setAdding(false)} parent={null} />
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/spaces/")({
  loader: async () => {
    const [places, home] = await Promise.all([fetchPlaces(), fetchHome()]);
    const { overview } = unwrap(home);
    return {
      places: unwrap(places),
      unplaced: overview.items - overview.placed,
    };
  },
  component: SpacesPage,
});
