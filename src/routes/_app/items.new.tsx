import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { z } from "zod";
import { SimulatedBadge } from "@/components/assistant/simulated-badge";
import type { Prefill } from "@/components/items/item-form";
import { EMPTY_ITEM, ItemForm } from "@/components/items/item-form";
import { ItemList } from "@/components/items/item-list";
import { PlaceSelect } from "@/components/items/place-select";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { PhotoSuggestion } from "@/lib/assistant/photo";
import { describePhoto } from "@/lib/assistant/photo";
import type { ItemFields, ItemSummary } from "@/lib/inventory";
import { CATEGORIES, ITEM_NAME_MAX, QUANTITY_MAX } from "@/lib/inventory";
import { sendPhoto } from "@/lib/photo";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useSave } from "@/lib/use-save";
import { includeInSession } from "@/server/declutter/functions";
import { checkDuplicates, saveNewItem } from "@/server/items/functions";
import { fetchPlaces } from "@/server/spaces/functions";

/** IV-02 and AI-02, simulated: what the photo suggests, for the person to accept. */
const PhotoHint = ({
  onUse,
  suggestion,
}: {
  onUse: (prefill: Omit<Prefill, "stamp">) => void;
  suggestion: PhotoSuggestion;
}) => {
  const { t } = useI18n();
  const { category, color, name } = suggestion;
  return (
    <section className="note stack" role="status">
      <header className="suggestion">
        <strong>{t("photo.suggestTitle")}</strong>
        <SimulatedBadge />
      </header>
      {name ? <span>{t("photo.suggestName", { name })}</span> : null}
      {category ? (
        <span>
          {t("item.categorySuggested", { category: t(`category.${category}`) })}
        </span>
      ) : null}
      {color ? (
        <span>{t("photo.suggestColor", { color: t(`color.${color}`) })}</span>
      ) : null}
      {name || category ? (
        <button
          className="chip press"
          onClick={() =>
            onUse({ name: name ?? undefined, category: category ?? undefined })
          }
          type="button"
        >
          {t("photo.useSuggestion")}
        </button>
      ) : (
        <span className="secondary">{t("photo.suggestNone")}</span>
      )}
    </section>
  );
};

const PhotoField = ({
  onSuggest,
}: {
  onSuggest: (suggestion: PhotoSuggestion | null) => void;
}) => {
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
          onChange={(event) => {
            const file = event.target.files?.[0];
            setFileName(file?.name ?? "");
            onSuggest(null);
            if (file) {
              describePhoto(file)
                .then(onSuggest)
                .catch(() => onSuggest(null));
            }
          }}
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
  const { category, name, place, quantity, session } = Route.useSearch();
  const [photoHint, setPhotoHint] = useState<PhotoSuggestion | null>(null);
  const [prefill, setPrefill] = useState<Prefill>();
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
        initial={{
          ...EMPTY_ITEM,
          name: name ?? EMPTY_ITEM.name,
          quantity: quantity ?? EMPTY_ITEM.quantity,
          category: category ?? EMPTY_ITEM.category,
        }}
        onSubmit={submit}
        pending={pending}
        prefill={prefill}
        submitLabel={t(duplicates.length ? "duplicate.save" : "item.save")}
      >
        <PlaceSelect
          defaultValue={place ?? ""}
          emptyLabel={t("location.none")}
          label={t("item.location")}
          name="place"
          places={places}
        />
        <PhotoField onSuggest={setPhotoHint} />
        {photoHint ? (
          <PhotoHint
            onUse={(fields) => setPrefill({ ...fields, stamp: Date.now() })}
            suggestion={photoHint}
          />
        ) : null}
      </ItemForm>
    </>
  );
};

export const Route = createFileRoute("/_app/items/new")({
  validateSearch: z.object({
    category: z.enum(CATEGORIES).optional().catch(undefined),
    // Filled in by the assistant's draft (AI-05). The person still checks and saves.
    name: z.string().max(ITEM_NAME_MAX).optional().catch(undefined),
    quantity: z.int().positive().max(QUANTITY_MAX).optional().catch(undefined),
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
