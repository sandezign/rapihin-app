import { Link } from "@tanstack/react-router";
import { Thumb } from "@/components/items/thumb";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { useSpaces } from "./spaces-context";

/**
 * Fixed at the bottom: items without a place, or the one that was picked up.
 * Its empty slot value means "no place" when something is dropped on it.
 */
export const LooseTray = ({
  held,
  items,
  onPick,
  total,
}: {
  held?: ItemSummary;
  items: ItemSummary[];
  onPick: (item?: ItemSummary) => void;
  total: number;
}) => {
  const { t } = useI18n();
  const { draggingId } = useSpaces();
  if (held) {
    return (
      <div className="bottom-tray held" role="status">
        <Thumb item={held} />
        <span className="row-text">
          <span className="row-title">{held.name}</span>
          <span className="secondary small">{t("spaces.heldBody")}</span>
        </span>
        <button
          className="button quiet compact press"
          onClick={() => onPick()}
          type="button"
        >
          {t("common.cancel")}
        </button>
      </div>
    );
  }
  if (total) {
    return (
      <div className="bottom-tray paper" data-slot="">
        <Link className="row-text" search={{ place: "none" }} to="/items">
          <span className="row-title">
            {t("spaces.looseCount", { count: total })}
          </span>
          <span className="secondary small">{t("spaces.looseBody")}</span>
        </Link>
        <div className="loose-items">
          {items.map((item) => (
            <button
              aria-label={t("spaces.pick", { name: item.name })}
              className={`loose-item ${draggingId === item.id ? "away" : ""}`}
              data-item={item.id}
              data-loose
              key={item.id}
              onClick={() => onPick(item)}
              type="button"
            >
              <Thumb item={item} />
            </button>
          ))}
        </div>
      </div>
    );
  }
  return draggingId ? (
    <div className="bottom-tray zone" data-slot="">
      {t("spaces.dropLoose")}
    </div>
  ) : null;
};
