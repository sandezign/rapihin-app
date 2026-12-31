import { Drawing } from "@/components/drawing";
import { useI18n } from "@/i18n/provider";
import type { Place } from "@/lib/inventory";
import { roomDrawing } from "@/lib/spaces";

/** Resting a dragged item on a chip opens that room. */
export const RoomChips = ({
  onChoose,
  roomId,
  rooms,
}: {
  onChoose: (roomId: string) => void;
  roomId: string;
  rooms: Place[];
}) => {
  const { t } = useI18n();
  return (
    <fieldset className="chips room-chips" data-rooms>
      <legend className="visually-hidden">{t("spaces.chooseRoom")}</legend>
      {rooms.map((room) => (
        <button
          aria-pressed={room.id === roomId}
          className="chip press"
          data-room={room.id}
          key={room.id}
          onClick={() => onChoose(room.id)}
          type="button"
        >
          <Drawing name={roomDrawing(room.name)} size={28} />
          {room.name}
        </button>
      ))}
    </fieldset>
  );
};
