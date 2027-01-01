import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/form-dialog";
import { useI18n } from "@/i18n/provider";
import type { ItemDetail, Place } from "@/lib/inventory";
import { useSave } from "@/lib/use-save";
import { relocateItem } from "@/server/items/functions";

/** True when the place is the room itself or sits anywhere inside it (D-18). */
const isWithin = (
  place: Place,
  room: Place,
  byId: Map<string, Place>
): boolean => {
  let current: Place | undefined = place;
  while (current) {
    if (current.id === room.id) {
      return true;
    }
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return false;
};

const Choice = ({
  current,
  disabled,
  label,
  onPick,
  selected,
}: {
  current: string;
  disabled: boolean;
  label: string;
  onPick: () => void;
  selected: boolean;
}) => (
  <Button
    aria-pressed={selected}
    compact
    disabled={disabled}
    onClick={onPick}
    type="button"
    variant="quiet"
  >
    {label}
    {disabled ? <span className="secondary small"> · {current}</span> : null}
  </Button>
);

/**
 * The move sheet (ADR-001-41): a room, then an optional spot inside it. The
 * current place is marked and cannot be chosen; nothing is saved until the
 * main button is pressed.
 */
export const MoveSheet = ({
  item,
  onClose,
  places,
}: {
  item: ItemDetail;
  onClose: () => void;
  places: Place[];
}) => {
  const { t } = useI18n();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const byId = new Map(places.map((place) => [place.id, place]));
  const rooms = places.filter((place) => place.type === "room");
  const currentPlace = item.placeId ? byId.get(item.placeId) : undefined;
  const startRoom = rooms.find(
    (candidate) => currentPlace && isWithin(currentPlace, candidate, byId)
  );
  const [roomId, setRoomId] = useState<string | undefined>(startRoom?.id);
  // undefined: nothing chosen yet. null: the place is removed.
  const [chosen, setChosen] = useState<string | null | undefined>();
  const room = rooms.find((candidate) => candidate.id === roomId);
  const spots = room
    ? places.filter(
        (place) => place.id !== room.id && isWithin(place, room, byId)
      )
    : [];
  const canSave = chosen !== undefined && chosen !== item.placeId;

  const pickRoom = (picked: Place) => {
    setRoomId(picked.id);
    setChosen(picked.id);
  };

  const submit = async () => {
    if (chosen === undefined) {
      return;
    }
    const moved = await save(() =>
      relocateItem({
        data: { id: item.id, expectedVersion: item.version, placeId: chosen },
      })
    );
    if (moved) {
      showToast(t("location.moved"));
      onClose();
    }
  };

  return (
    <FormDialog
      canSubmit={canSave}
      description={t("location.moveBody")}
      error={error}
      onClose={onClose}
      onSubmit={() => submit()}
      pending={pending}
      submitLabel={t("common.save")}
      title={t("location.moveTitle")}
    >
      {rooms.length === 0 ? (
        <p className="note">
          {t("location.noRooms")}{" "}
          <Link className="text-link" onClick={onClose} to="/spaces">
            {t("nav.spaces")}
          </Link>
        </p>
      ) : (
        <>
          <fieldset className="stack">
            <legend className="secondary small">
              {t("location.pickRoom")}
            </legend>
            <div className="columns">
              {rooms.map((candidate) => (
                <Choice
                  current={t("location.current")}
                  disabled={item.placeId === candidate.id}
                  key={candidate.id}
                  label={candidate.name}
                  onPick={() => pickRoom(candidate)}
                  selected={candidate.id === roomId}
                />
              ))}
            </div>
          </fieldset>
          {room && spots.length ? (
            <fieldset className="stack">
              <legend className="secondary small">
                {t("location.pickSpot")}
              </legend>
              <div className="columns">
                {spots.map((spot) => (
                  <Choice
                    current={t("location.current")}
                    disabled={item.placeId === spot.id}
                    key={spot.id}
                    label={spot.path.slice(room.path.length).join(" › ")}
                    onPick={() => setChosen(spot.id)}
                    selected={chosen === spot.id}
                  />
                ))}
              </div>
            </fieldset>
          ) : null}
          {item.placeId ? (
            <button
              className="text-link plain"
              onClick={() => setChosen(null)}
              type="button"
            >
              {t("location.removePlace")}
            </button>
          ) : null}
        </>
      )}
    </FormDialog>
  );
};
