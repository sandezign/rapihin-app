import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { formatPath } from "./item-list";
import { Thumb } from "./thumb";

/** The photo view of IV-01. */
export const ItemTiles = ({ items }: { items: ItemSummary[] }) => {
  const { t } = useI18n();
  return (
    <ul className="item-tiles">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            className="item-tile press"
            params={{ itemId: item.id }}
            to="/items/$itemId"
          >
            <span className="sticker">
              <Thumb drawingSize={88} item={item} />
              {item.lifecycle === "active" ? null : (
                <span className="badge release">
                  {t(`release.${item.lifecycle}`)}
                </span>
              )}
            </span>
            <span className="row-title">
              {item.name} <span className="secondary">×{item.quantity}</span>
              {item.ownerType === "personal" ? (
                <>
                  {" "}
                  <Lock aria-hidden className="lock" size={14} />
                  <span className="visually-hidden">{t("owner.personal")}</span>
                </>
              ) : null}
            </span>
            <span className="secondary small">
              {item.placePath ? formatPath(item.placePath) : t("location.none")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
