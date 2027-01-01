import {
  createFileRoute,
  Link,
  notFound,
  useNavigate,
} from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { formatPath, ItemList } from "@/components/items/item-list";
import { PageHeader } from "@/components/page-header";
import { AddPlaceDialog } from "@/components/spaces/add-place";
import { useToast } from "@/components/toast";
import { Button, buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/form-dialog";
import { NameDialog } from "@/components/ui/name-dialog";
import { useI18n } from "@/i18n/provider";
import type { Place } from "@/lib/inventory";
import { PLACE_NAME_MAX } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { fetchItems } from "@/server/items/functions";
import {
  fetchPlaces,
  removePlace,
  updatePlaceName,
} from "@/server/spaces/functions";

const ITEMS_SHOWN = 100;

const DeleteDialog = ({
  onClose,
  place,
}: {
  onClose: () => void;
  place: Place;
}) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const submit = async () => {
    // Leaves first: this page no longer exists once the place is gone.
    const deleted = await save(async () => {
      const result = await removePlace({ data: { id: place.id } });
      if (result.ok) {
        await navigate({ to: "/spaces", replace: true });
      }
      return result;
    });
    if (deleted) {
      showToast(t("spaces.deleted"));
    }
  };
  return (
    <FormDialog
      danger
      description={t("spaces.deleteBody")}
      error={error}
      onClose={onClose}
      onSubmit={submit}
      pending={pending}
      submitLabel={t("common.delete")}
      title={t("spaces.deleteTitle", { name: place.name })}
    />
  );
};

/** SP-02 to SP-04. One screen for a room, storage or section. */
const PlacePage = () => {
  const { t } = useI18n();
  const { workspace } = Route.useRouteContext();
  const { found, place, places } = Route.useLoaderData();
  const [open, setOpen] = useState<"add" | "delete" | "rename">();
  const close = () => setOpen(undefined);
  const editable = can(workspace.role, "inventory.edit");
  const children = places.filter((child) => child.parentId === place.id);
  return (
    <>
      <PageHeader fallback="/spaces" title={place.name} />
      {place.path.length > 1 ? (
        <p className="secondary small">{formatPath(place.path)}</p>
      ) : null}
      {place.type === "section" ? null : (
        <section className="stack">
          <h2>{t("spaces.inside")}</h2>
          {children.length ? (
            <ul className="card list">
              {children.map((child) => (
                <li key={child.id}>
                  <Link
                    className="row"
                    params={{ placeId: child.id }}
                    to="/spaces/$placeId"
                  >
                    <span className="row-text">
                      <span className="row-title">{child.name}</span>
                    </span>
                    <ChevronRight aria-hidden size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {editable ? (
            <Button
              onClick={() => setOpen("add")}
              type="button"
              variant="quiet"
            >
              <Plus aria-hidden size={18} />
              {t(
                place.type === "room"
                  ? "spaces.addStorage"
                  : "spaces.addSection"
              )}
            </Button>
          ) : null}
        </section>
      )}
      <section className="stack">
        <h2>{t("spaces.itemsHere")}</h2>
        {found.items.length ? (
          <ItemList items={found.items} />
        ) : (
          <p className="secondary">{t("spaces.noItems")}</p>
        )}
        {found.total > found.items.length ? (
          <Link
            className={buttonClass({ variant: "quiet" })}
            search={{ place: place.id }}
            to="/items"
          >
            {t("home.seeAll")}
          </Link>
        ) : null}
        {editable ? (
          <Link
            className={buttonClass()}
            search={{ place: place.id }}
            to="/items/new"
          >
            <Plus aria-hidden size={18} />
            {t("item.add")}
          </Link>
        ) : null}
        {editable && found.items.length ? (
          <Link
            className={buttonClass({ variant: "quiet" })}
            search={{ place: place.id }}
            to="/declutter/new"
          >
            {t("spaces.declutter")}
          </Link>
        ) : null}
      </section>
      {editable ? (
        <div className="columns">
          <Button
            onClick={() => setOpen("rename")}
            type="button"
            variant="quiet"
          >
            {t("spaces.rename")}
          </Button>
          <Button
            danger
            onClick={() => setOpen("delete")}
            type="button"
            variant="quiet"
          >
            {t("spaces.delete")}
          </Button>
        </div>
      ) : null}
      {open === "add" ? (
        <AddPlaceDialog onClose={close} parent={place} />
      ) : null}
      {open === "delete" ? (
        <DeleteDialog onClose={close} place={place} />
      ) : null}
      {open === "rename" ? (
        <NameDialog
          initialName={place.name}
          label={t("spaces.rename")}
          maxLength={PLACE_NAME_MAX}
          onClose={close}
          onSave={(name) =>
            updatePlaceName({
              data: { id: place.id, name, expectedVersion: place.version },
            })
          }
          requiredMessage="spaces.nameRequired"
          title={t("spaces.rename")}
        />
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/spaces/$placeId")({
  loader: async ({ params }) => {
    const places = unwrap(await fetchPlaces());
    const place = places.find((candidate) => candidate.id === params.placeId);
    if (!place) {
      throw notFound();
    }
    const found = await fetchItems({
      data: {
        query: "",
        owner: "all",
        placeId: place.id,
        limit: ITEMS_SHOWN,
      },
    });
    return { place, places, found: unwrap(found) };
  },
  component: PlacePage,
});
