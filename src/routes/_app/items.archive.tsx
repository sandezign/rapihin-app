import { createFileRoute, Link } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { useItemAction } from "@/components/declutter/use-item-action";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { fetchItems } from "@/server/items/functions";

const MAX_LISTED = 1000;

const ArchivedItem = ({
  editable,
  item,
}: {
  editable: boolean;
  item: ItemSummary;
}) => {
  const { t } = useI18n();
  const { error, pending, restore } = useItemAction(item);
  return (
    <li className="row">
      <Link
        className="row-text"
        params={{ itemId: item.id }}
        to="/items/$itemId"
      >
        <span className="row-title">
          {item.name} <span className="secondary">×{item.quantity}</span>
        </span>
        <span className="secondary small">
          {t(`decision.${item.decision}`)} · {t(`owner.${item.ownerType}`)}
        </span>
        {error ? (
          <span className="field-error" role="alert">
            {t(error)}
          </span>
        ) : null}
      </Link>
      {editable ? (
        <Button
          compact
          disabled={pending}
          onClick={restore}
          type="button"
          variant="quiet"
        >
          {t("archive.restore")}
        </Button>
      ) : null}
    </li>
  );
};

/** IV-05 Archive (IV-10) */
const ArchivePage = () => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const items = Route.useLoaderData();
  const editable = can(workspace.role, "inventory.edit");
  return (
    <>
      <PageHeader fallback="/items" title={t("archive.title")} />
      <p className="secondary">{t("archive.body")}</p>
      {items.length ? (
        <ul className="card list">
          {items.map((item) => (
            <ArchivedItem editable={editable} item={item} key={item.id} />
          ))}
        </ul>
      ) : (
        <div className="card empty">
          <span className="tile">
            <Archive aria-hidden size={28} />
          </span>
          <h2>{t("archive.empty")}</h2>
        </div>
      )}
    </>
  );
};

export const Route = createFileRoute("/_app/items/archive")({
  loader: async () =>
    unwrap(
      await fetchItems({
        data: {
          query: "",
          owner: "all",
          status: "archived",
          limit: MAX_LISTED,
        },
      })
    ).items,
  component: ArchivePage,
});
