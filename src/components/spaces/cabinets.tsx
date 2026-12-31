import { useI18n } from "@/i18n/provider";
import type { Place } from "@/lib/inventory";
import { childrenOf, placeKind } from "@/lib/spaces";
import { PlacedItems, PlaceSlot } from "./place-slot";
import { useSpaces } from "./spaces-context";

const ON_A_SHELF = 8;

const Compartment = ({ name, place }: { name: string; place: Place }) => {
  const { t } = useI18n();
  const { countAt } = useSpaces();
  const kind = placeKind(name);
  return (
    <PlaceSlot className="compartment" name={name} place={place}>
      {kind === "drawer" ? <span className="handle" /> : null}
      <div className={`shelf ${kind === "rail" ? "rail" : ""}`}>
        {countAt(place.id) ? (
          <PlacedItems drawingSize={34} max={ON_A_SHELF} place={place} />
        ) : (
          <span className="secondary small vacant">{t("spaces.vacant")}</span>
        )}
      </div>
    </PlaceSlot>
  );
};

/** One room, drawn as the furniture the family described. */
export const Cabinets = ({
  hidden,
  places,
  room,
}: {
  hidden?: boolean;
  places: Place[];
  room: Place;
}) => {
  const { t } = useI18n();
  const { countAt } = useSpaces();
  const storage = childrenOf(places, room.id);
  return (
    <div className="wall" hidden={hidden}>
      {storage.map((place) => {
        const sections = childrenOf(places, place.id);
        const wide = sections.length > 0 || storage.length === 1;
        return (
          <div
            className={`cabinet ${placeKind(place.name)} ${wide ? "wide" : ""}`}
            key={place.id}
          >
            <Compartment name={place.name} place={place} />
            {sections.length ? (
              <div className="sections">
                {sections.map((section) => (
                  <Compartment
                    key={section.id}
                    name={section.name}
                    place={section}
                  />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      {countAt(room.id) || !storage.length ? (
        <div className="cabinet low wide">
          <Compartment name={t("spaces.loose")} place={room} />
        </div>
      ) : null}
    </div>
  );
};
