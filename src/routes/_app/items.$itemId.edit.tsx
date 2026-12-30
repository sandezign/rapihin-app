import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ItemForm } from "@/components/items/item-form";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { ItemFields } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { fetchItem, saveItem } from "@/server/items/functions";

/** IV-03 */
const EditItem = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const showToast = useToast();
  const item = Route.useLoaderData();
  const { assistant } = Route.useRouteContext();
  const { error, pending, save } = useSave();

  const submit = async (fields: ItemFields) => {
    const saved = await save(() =>
      saveItem({
        data: { ...fields, id: item.id, expectedVersion: item.version },
      })
    );
    if (saved) {
      showToast(t("item.updated"));
      await navigate({
        to: "/items/$itemId",
        params: { itemId: item.id },
        replace: true,
      });
    }
  };

  return (
    <>
      <PageHeader fallback="/items" title={t("item.edit")} />
      <ItemForm
        assistant={assistant}
        canMakePersonal={item.canMakePersonal}
        error={error}
        initial={item}
        // A newer version replaces the fields, so its changes are seen before saving again.
        key={item.version}
        onSubmit={submit}
        pending={pending}
        submitLabel={t("common.save")}
      />
    </>
  );
};

export const Route = createFileRoute("/_app/items/$itemId/edit")({
  beforeLoad: ({ context }) => {
    if (!can(context.workspace.role, "inventory.edit")) {
      throw redirect({ to: "/items" });
    }
  },
  loader: async ({ params }) => {
    const item = unwrap(await fetchItem({ data: { id: params.itemId } }));
    if (item.lifecycle !== "active") {
      throw redirect({ to: "/items/$itemId", params });
    }
    return item;
  },
  component: EditItem,
});
