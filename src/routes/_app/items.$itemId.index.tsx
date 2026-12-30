import { createFileRoute, Link } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { useState } from "react";
import { StatusCard } from "@/components/declutter/status-card";
import { formatPath } from "@/components/items/item-list";
import { PhotoGallery } from "@/components/items/photo-gallery";
import { PlaceSelect } from "@/components/items/place-select";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/toast";
import { FormDialog } from "@/components/ui/form-dialog";
import { useI18n } from "@/i18n/provider";
import type { ItemDetail, ItemEvent, Place } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useFormatDate } from "@/lib/use-format-date";
import { useSave } from "@/lib/use-save";
import {
  confirmFound,
  fetchItem,
  relocateItem,
} from "@/server/items/functions";
import { fetchPlaces } from "@/server/spaces/functions";

const MoveDialog = ({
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
  const submit = async (form: FormData) => {
    const placeId = String(form.get("place")) || null;
    const moved = await save(() =>
      relocateItem({
        data: { id: item.id, expectedVersion: item.version, placeId },
      })
    );
    if (moved) {
      showToast(t("location.moved"));
      onClose();
    }
  };
  return (
    <FormDialog
      description={t("location.moveBody")}
      error={error}
      onClose={onClose}
      onSubmit={submit}
      pending={pending}
      submitLabel={t("common.save")}
      title={t("location.moveTitle")}
    >
      <PlaceSelect
        defaultValue={item.placeId ?? ""}
        emptyLabel={t("location.none")}
        label={t("item.location")}
        name="place"
        places={places}
      />
    </FormDialog>
  );
};

/** FD-04. States what was recorded, never that the item is certainly there. */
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
  const formatDate = useFormatDate();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const [moving, setMoving] = useState(false);

  const confirm = async () => {
    const target = { id: item.id, expectedVersion: item.version };
    if (await save(() => confirmFound({ data: target }))) {
      showToast(t("location.confirmedToast"));
    }
  };

  const status = () => {
    if (item.locationConfirmedAt) {
      return t("location.confirmed", {
        date: formatDate(item.locationConfirmedAt),
      });
    }
    return t("location.recorded", {
      date: formatDate(item.locationUpdatedAt ?? item.createdAt),
    });
  };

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
        <div className="columns">
          {item.placePath ? (
            <button
              className="button quiet press"
              disabled={pending}
              onClick={confirm}
              type="button"
            >
              {t("location.foundHere")}
            </button>
          ) : null}
          <button
            className="button dark press"
            onClick={() => setMoving(true)}
            type="button"
          >
            {t(item.placePath ? "location.move" : "location.set")}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
      {moving ? (
        <MoveDialog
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

/** IV-02 and IV-04 */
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
      {inHome ? (
        <LocationCard editable={editable} item={item} places={places} />
      ) : null}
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
