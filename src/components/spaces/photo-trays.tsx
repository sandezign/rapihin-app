import { ChevronRight } from "lucide-react";
import { Drawing } from "@/components/drawing";
import { useI18n } from "@/i18n/provider";
import type { Place } from "@/lib/inventory";
import { insideRoom, roomDrawing } from "@/lib/spaces";
import { PlacedItems, PlaceSlot } from "./place-slot";
import { useSpaces } from "./spaces-context";

const ON_A_TRAY = 4;

const PhotoTray = ({
  hint,
  name,
  place,
}: {
  hint?: string;
  name: string;
  place: Place;
}) => {
  const { countAt } = useSpaces();
  const count = countAt(place.id);
  return (
    <PlaceSlot
      className={`photo-tray ${count ? "" : "vacant"}`}
      hint={hint}
      name={name}
      place={place}
    >
      {count ? (
        <div className={`photos ${count === 1 ? "one" : ""}`}>
          <PlacedItems drawingSize={64} max={ON_A_TRAY} place={place} />
        </div>
      ) : null}
    </PlaceSlot>
  );
};

/** Every room at once, each place as a tray of photos. */
export const PhotoTrays = ({
  onOpen,
  places,
  rooms,
}: {
  onOpen: (roomId: string) => void;
  places: Place[];
  rooms: Place[];
}) => {
  const { t } = useI18n();
  const { countAt } = useSpaces();
  return rooms.map((room) => {
    const inside = insideRoom(places, room.id);
    return (
      <section className="tray-group" key={room.id}>
        <h2>
          <button
            className="press"
            onClick={() => onOpen(room.id)}
            type="button"
          >
            <Drawing name={roomDrawing(room.name)} size={32} />
            {room.name}
            <span className="visually-hidden">
              {t("spaces.asCabinet", { name: room.name })}
            </span>
            <ChevronRight aria-hidden size={18} />
          </button>
        </h2>
        <div className="photo-trays">
          {inside.map((place) => (
            <PhotoTray
              hint={place.type === "section" ? place.path.at(-2) : undefined}
              key={place.id}
              name={place.name}
              place={place}
            />
          ))}
          {countAt(room.id) || !inside.length ? (
            <PhotoTray name={t("spaces.loose")} place={room} />
          ) : null}
        </div>
      </section>
    );
  });
};
