import { Link } from "@tanstack/react-router";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { photoUrl } from "@/lib/photo";

const WORDS = /\s+/u;

export const initials = (name: string) =>
  name
    .split(WORDS)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

export const formatPath = (path: string[]) => path.join(" › ");

/** What matters most about the item: waiting to leave, or else who owns it. */
const ItemBadge = ({ item }: { item: ItemSummary }) => {
  const { t } = useI18n();
  return item.lifecycle === "active" ? (
    <span className={`badge ${item.ownerType}`}>
      {t(`owner.${item.ownerType}`)}
    </span>
  ) : (
    <span className="badge release">{t(`release.${item.lifecycle}`)}</span>
  );
};

export const ItemList = ({ items }: { items: ItemSummary[] }) => {
  const { t } = useI18n();
  return (
    <ul className="card list">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            className="row"
            params={{ itemId: item.id }}
            to="/items/$itemId"
          >
            {item.photoId ? (
              <img
                alt=""
                className="tile"
                height={48}
                loading="lazy"
                src={photoUrl(item.photoId, "thumb")}
                width={48}
              />
            ) : (
              <span aria-hidden className="tile">
                {initials(item.name)}
              </span>
            )}
            <span className="row-text">
              <span className="row-title">
                {item.name} <span className="secondary">×{item.quantity}</span>
              </span>
              <span className="secondary small one-line">
                {item.placePath
                  ? formatPath(item.placePath)
                  : t("location.none")}
              </span>
            </span>
            <ItemBadge item={item} />
          </Link>
        </li>
      ))}
    </ul>
  );
};
