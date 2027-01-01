import { createFileRoute, Link } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { useState } from "react";
import { StatusCard } from "@/components/declutter/status-card";
import { formatPath } from "@/components/items/item-list";
import { MoveSheet } from "@/components/items/move-sheet";
import { PhotoGallery } from "@/components/items/photo-gallery";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import { todayIn } from "@/lib/declutter";
import type { ItemDetail, ItemEvent, Place } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useFormatDate, useToday } from "@/lib/use-format-date";
import { useSave } from "@/lib/use-save";
import { confirmFound, fetchItem } from "@/server/items/functions";
import { fetchPlaces } from "@/server/spaces/functions";

/**
 * FD-04. States what was recorded, never that the item is certainly there.
 * One main button fits the state (ADR-001-41); "Move" stays a quiet link
 * until the item has been checked today.
 */
const LocationCard = ({
  editable,
  item,
  places,
}: {
  editable: boolean;
  item: ItemDetail;
  places: Place[];
}) => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const formatDate = useFormatDate();
  const today = useToday();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const [moving, setMoving] = useState(false);

  const checkedToday =
    item.locationConfirmedAt !== null &&
    todayIn(workspace.timezone, item.locationConfirmedAt) === today;

  const confirm = async () => {
    const target = { id: item.id, expectedVersion: item.version };
    if (await save(() => confirmFound({ data: target }))) {
      showToast(t("location.confirmedToast"));
    }
  };

  const status = () => {
    if (checkedToday) {
      return t("location.checkedToday");
    }
    if (item.locationConfirmedAt) {
      return t("location.confirmed", {
        date: formatDate(item.locationConfirmedAt),
      });
    }
    return t("location.recorded", {
      date: formatDate(item.locationUpdatedAt ?? item.createdAt),
    });
  };

  const main = (() => {
    if (!item.placePath) {
      return { label: "location.choose", run: () => setMoving(true) } as const;
    }
    if (!checkedToday) {
      return { label: "location.foundHere", run: confirm } as const;
    }
    return { label: "location.move", run: () => setMoving(true) } as const;
  })();

  return (
    <section className="card padded">
      <h2 className="secondary small">{t("location.last")}</h2>
      <p className="location">
        <MapPin aria-hidden size={20} />
        <span className="row-text">
          <span className="row-title">
            {item.placePath ? formatPath(item.placePath) : t("location.none")}
          </span>
          {item.placePath ? (
            <span className="secondary small">{status()}</span>
          ) : null}
        </span>
      </p>
      {editable ? (
        <div className="stack">
          <Button
            disabled={pending}
            onClick={main.run}
            type="button"
            variant="dark"
          >
            {t(main.label)}
          </Button>
          {item.placePath && !checkedToday ? (
            <button
              className="text-link plain"
              onClick={() => setMoving(true)}
              type="button"
            >
              {t("location.move")}
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
      {moving ? (
        <MoveSheet
          item={item}
          onClose={() => setMoving(false)}
          places={places}
        />
      ) : null}
    </section>
  );
};

const HistoryRow = ({ event }: { event: ItemEvent }) => {
  const { t } = useI18n();
  const formatDate = useFormatDate();
  const describe = (path: string[] | null) =>
    path ? formatPath(path) : t("location.none");
  return (
    <li className="row">
      <span className="row-text">
        <span className="row-title">{t(`history.${event.type}`)}</span>
        {event.decision ? (
          <span className="small">{t(`decision.${event.decision}`)}</span>
        ) : null}
        {event.type === "moved" ? (
          <span className="small">
            {describe(event.from)} → {describe(event.to)}
          </span>
        ) : null}
        {event.quantity ? (
          <span className="small">{t("history.quantity", event.quantity)}</span>
        ) : null}
        <span className="secondary small">
          {event.actorName} · {formatDate(event.occurredAt)}
        </span>
      </span>
    </li>
  );
};

/** IV-02 and IV-04. The place leads the page (ADR-001-41). */
const ItemPage = () => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const { item, places } = Route.useLoaderData();
  const mayEdit = can(workspace.role, "inventory.edit");
  const inHome = item.lifecycle !== "archived";
  const editable = mayEdit && inHome;
  const facts = [
    { label: t("item.quantity"), value: item.quantity },
    { label: t("item.condition"), value: t(`condition.${item.condition}`) },
    {
      label: t("item.owner"),
      value: t(item.ownerType === "personal" ? "common.you" : "owner.shared"),
    },
  ];
  return (
    <>
      <PageHeader
        action={
          mayEdit && item.lifecycle === "active" ? (
            <Link
              className="text-link press"
              params={{ itemId: item.id }}
              to="/items/$itemId/edit"
            >
              {t("item.editShort")}
            </Link>
          ) : null
        }
        fallback="/items"
        title={item.name}
      />
      {inHome ? (
        <LocationCard editable={editable} item={item} places={places} />
      ) : null}
      <PhotoGallery editable={editable} item={item} />
      <p className="secondary">{t(`category.${item.category}`)}</p>
      <dl className="card facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      <StatusCard editable={mayEdit} item={item} />
      {item.notes ? (
        <section className="stack">
          <h2>{t("item.notesTitle")}</h2>
          <p className="card padded notes">{item.notes}</p>
        </section>
      ) : null}
      <section className="stack">
        <h2>{t("history.title")}</h2>
        <ol className="card list">
          {item.events.map((event) => (
            <HistoryRow event={event} key={event.id} />
          ))}
        </ol>
      </section>
    </>
  );
};

export const Route = createFileRoute("/_app/items/$itemId/")({
  loader: async ({ params }) => {
    const [item, places] = await Promise.all([
      fetchItem({ data: { id: params.itemId } }),
      fetchPlaces(),
    ]);
    return { item: unwrap(item), places: unwrap(places) };
  },
  component: ItemPage,
});
