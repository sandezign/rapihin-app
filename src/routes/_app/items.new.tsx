import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { z } from "zod";
import { EMPTY_ITEM, ItemForm } from "@/components/items/item-form";
import { ItemList } from "@/components/items/item-list";
import { PlaceSelect } from "@/components/items/place-select";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { ItemFields, ItemSummary } from "@/lib/inventory";
import { CATEGORIES } from "@/lib/inventory";
import { sendPhoto } from "@/lib/photo";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { includeInSession } from "@/server/declutter/functions";
import { checkDuplicates, saveNewItem } from "@/server/items/functions";
import { fetchPlaces } from "@/server/spaces/functions";

const PhotoField = () => {
  const { t } = useI18n();
  const [fileName, setFileName] = useState("");
  return (
    <div className="stack">
      <label className="add-photo wide">
        <ImagePlus aria-hidden size={24} />
        <span className="one-line">{fileName || t("photo.add")}</span>
        <input
          accept="image/*"
          name="photo"
          onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")}
          type="file"
        />
      </label>
      <p className="secondary small">{t("photo.note")}</p>
    </div>
  );
};

/** CP-01 to CP-03 for manual entry (IV-01, IV-05, DC-03) */
const NewItem = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const showToast = useToast();
  const places = Route.useLoaderData();
  const { category, place, session } = Route.useSearch();
  const { error, pending, save } = useSave();
  const [duplicates, setDuplicates] = useState<ItemSummary[]>([]);
  /** The name the person already confirmed is a different item. */
  const reviewedName = useRef<string>(undefined);
  // Stays the same across retries, so one form can only create one item.
  const requestId = useRef<string>(undefined);

  const submit = async (fields: ItemFields, form: FormData) => {
    if (reviewedName.current !== fields.name) {
      const check = await save(() =>
        checkDuplicates({ data: { name: fields.name } })
      );
      if (!check) {
        return;
      }
      setDuplicates(check.data);
      reviewedName.current = fields.name;
      if (check.data.length) {
        return;
      }
    }
    requestId.current ??= crypto.randomUUID();
    const attempt = requestId.current;
    const created = await save(() =>
      saveNewItem({
        data: {
          ...fields,
          placeId: String(form.get("place")) || null,
          requestId: attempt,
        },
      })
    );
    if (!created) {
      return;
    }
    const itemId = created.data.id;
    const photo = form.get("photo");
    const uploaded =
      photo instanceof File && photo.size > 0
        ? await sendPhoto(itemId, photo).catch(() => ({ ok: false }))
        : { ok: true };
    if (session) {
      const included = await includeInSession({
        data: { itemId, sessionId: session },
      }).catch(() => ({ ok: false }));
      showToast(t(included.ok ? "session.added" : "session.addFailed"));
      await navigate({
        to: "/declutter/$sessionId",
        params: { sessionId: session },
        replace: true,
      });
      return;
    }
    showToast(t(uploaded.ok ? "item.saved" : "item.savedNoPhoto"));
    await navigate({
      to: "/items/$itemId",
      params: { itemId },
      replace: true,
    });
  };

  return (
    <>
      <PageHeader fallback="/items" title={t("item.add")} />
      <ItemForm
        error={error}
        footer={
          duplicates.length ? (
            <section className="stack" role="alert">
              <div className="note warning">
                <span>
                  <strong>{t("duplicate.title")}</strong>
                  <br />
                  {t("duplicate.body")}
                </span>
              </div>
              <ItemList items={duplicates} />
            </section>
          ) : null
        }
        initial={{ ...EMPTY_ITEM, category: category ?? EMPTY_ITEM.category }}
        onSubmit={submit}
        pending={pending}
        submitLabel={t(duplicates.length ? "duplicate.save" : "item.save")}
      >
        <PlaceSelect
          defaultValue={place ?? ""}
          emptyLabel={t("location.none")}
          label={t("item.location")}
          name="place"
          places={places}
        />
        <PhotoField />
      </ItemForm>
    </>
  );
};

export const Route = createFileRoute("/_app/items/new")({
  validateSearch: z.object({
    category: z.enum(CATEGORIES).optional().catch(undefined),
    place: z.uuid().optional().catch(undefined),
    session: z.uuid().optional().catch(undefined),
  }),
  beforeLoad: ({ context }) => {
    if (!can(context.workspace.role, "inventory.edit")) {
      throw redirect({ to: "/items" });
    }
  },
  loader: async () => unwrap(await fetchPlaces()),
  component: NewItem,
});
