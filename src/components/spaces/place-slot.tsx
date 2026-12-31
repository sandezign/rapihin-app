import { Link } from "@tanstack/react-router";
import { Lock, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Thumb } from "@/components/items/thumb";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary, Place } from "@/lib/inventory";
import { useSpaces } from "./spaces-context";

const PlacedItem = ({ item, size }: { item: ItemSummary; size: number }) => {
  const { t } = useI18n();
  const { draggingId, foundId } = useSpaces();
  const found = foundId === item.id;
  return (
    <Link
      className={`placed press ${found ? "found" : ""} ${draggingId === item.id ? "away" : ""}`}
      data-item={item.id}
      draggable={false}
      params={{ itemId: item.id }}
      to="/items/$itemId"
    >
      <Thumb drawingSize={size} item={item} />
      <span className="caption">
        {found ? <span className="highlighted">{item.name}</span> : item.name}
        {item.quantity > 1 ? (
          <span className="secondary"> ×{item.quantity}</span>
        ) : null}
        {item.ownerType === "personal" ? (
          <>
            {" "}
            <Lock aria-hidden size={12} />
            <span className="visually-hidden">{t("owner.personal")}</span>
          </>
        ) : null}
      </span>
    </Link>
  );
};

export const PlacedItems = ({
  drawingSize,
  max,
  place,
}: {
  drawingSize: number;
  max: number;
  place: Place;
}) => {
  const { t } = useI18n();
  const { countAt, itemsAt } = useSpaces();
  const shown = itemsAt(place.id).slice(0, max);
  const more = countAt(place.id) - shown.length;
  return (
    <>
      {shown.map((item) => (
        <PlacedItem item={item} key={item.id} size={drawingSize} />
      ))}
      {more > 0 ? (
        <Link
          className="placed more press"
          params={{ placeId: place.id }}
          to="/spaces/$placeId"
        >
          {t("spaces.more", { count: more })}
        </Link>
      ) : null}
    </>
  );
};

/** One place that shows what is in it and takes what is dropped on it. */
export const PlaceSlot = ({
  children,
  className,
  hint,
  name,
  place,
}: {
  children: ReactNode;
  className: string;
  hint?: string;
  name: string;
  place: Place;
}) => {
  const { t } = useI18n();
  const { countAt, foundId, itemsAt, put } = useSpaces();
  const count = countAt(place.id);
  const lit = itemsAt(place.id).some((item) => item.id === foundId);
  return (
    <div
      className={`slot ${className} ${lit ? "lit" : ""}`}
      data-slot={place.id}
    >
      <div className="slot-header">
        <Link
          className="slot-name"
          draggable={false}
          params={{ placeId: place.id }}
          to="/spaces/$placeId"
        >
          {name}
          {hint ? <span className="secondary small">{hint}</span> : null}
        </Link>
        {put ? (
          <button
            aria-label={t("spaces.putIn", { place: place.path.join(", ") })}
            className="put"
            onClick={() => put(place.id)}
            type="button"
          >
            <Plus aria-hidden size={16} />
          </button>
        ) : (
          <span className="slot-count">{count || null}</span>
        )}
      </div>
      {children}
    </div>
  );
};
