import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { PhotoDraftNote } from "@/components/assistant/photo-draft-note";
import { Drawing } from "@/components/drawing";
import { EMPTY_ITEM, ItemForm } from "@/components/items/item-form";
import { ItemList } from "@/components/items/item-list";
import { PlaceSelect } from "@/components/items/place-select";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { PhotoDraft } from "@/lib/assistant";
import { IS_DEMO } from "@/lib/build";
import type { ItemFields, ItemSummary } from "@/lib/inventory";
import { CATEGORIES } from "@/lib/inventory";
import { sendPhoto, shrinkForAssistant } from "@/lib/photo";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useAsk } from "@/lib/use-ask";
import { useSave } from "@/lib/use-save";
import { askAboutPhoto } from "@/server/assistant/functions";
import { includeInSession } from "@/server/declutter/functions";
import {
  addToItem,
  checkDuplicates,
  saveNewItem,
} from "@/server/items/functions";
import { fetchPlaces } from "@/server/spaces/functions";

/** The photo is kept here, so filling the form in from it never loses it. */
const PhotoField = ({
  error,
  file,
  filling,
  onFile,
  onFill,
}: {
  error?: MessageKey;
  file: File | null;
  filling: boolean;
  onFile: (file: File | null) => void;
  onFill: () => void;
}) => {
  const { t } = useI18n();
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="stack">
      <label className="photo-picker press">
        {preview ? (
          <>
            <img
              alt=""
              className="preview"
              height={200}
              src={preview}
              width={400}
            />
            <span className="button quiet compact change">
              {t("photo.change")}
            </span>
          </>
        ) : (
          <>
            <Drawing name="camera" size={54} />
            <strong>{t("photo.attach")}</strong>
            <span className="secondary small">{t("photo.attachBody")}</span>
          </>
        )}
        <input
          accept="image/*"
          onChange={(event) => onFile(event.target.files?.[0] ?? null)}
          type="file"
        />
      </label>
      {file ? (
        <Button
          disabled={filling}
          onClick={onFill}
          type="button"
          variant="quiet"
        >
          <Sparkles aria-hidden size={18} />
          {filling ? t("capture.filling") : t("capture.fill")}
        </Button>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
      <p className="secondary small">{t("photo.note")}</p>
    </div>
  );
};

/** IV-05: the same item again, or a different one with a similar name. */
const Duplicates = ({
  items,
  onMerge,
  pending,
  quantity,
}: {
  items: ItemSummary[];
  onMerge: (item: ItemSummary) => void;
  pending: boolean;
  quantity: number;
}) => {
  const { t } = useI18n();
  // An item waiting to leave cannot change (D-24).
  const mergeable = items.filter((item) => item.lifecycle === "active");
  return (
    <section className="stack" role="alert">
      <div className="note warning">
        <span>
          <strong>{t("duplicate.title")}</strong>
          <br />
          {t("duplicate.body")}
        </span>
      </div>
      <ItemList items={items} />
      {mergeable.map((item) => (
        <Button
          disabled={pending}
          key={item.id}
          onClick={() => onMerge(item)}
          type="button"
          variant="quiet"
        >
          {t("duplicate.merge", {
            name: item.name,
            total: item.quantity + quantity,
          })}
        </Button>
      ))}
    </section>
  );
};

/** CP-01 to CP-03 for manual entry (IV-01, IV-05, DC-03) */
const NewItem = () => {
  const { locale, t } = useI18n();
  const navigate = useNavigate();
  const showToast = useToast();
  const places = Route.useLoaderData();
  const { category, place, session } = Route.useSearch();
  const { error, pending, save } = useSave();
  const reading = useAsk();
  const [photo, setPhoto] = useState<File | null>(null);
  const [placeId, setPlaceId] = useState(place ?? "");
  const [draft, setDraft] = useState<PhotoDraft | null>(null);
  const [duplicates, setDuplicates] = useState<ItemSummary[]>([]);
  const [checkedQuantity, setCheckedQuantity] = useState(1);
  /** The name the person already confirmed is a different item. */
  const reviewedName = useRef<string>(undefined);
  // Stays the same across retries, so one form can only create one item.
  const requestId = useRef<string>(undefined);

  /** AI-02 and IV-02: the form is filled in, never saved, from the photo. */
  const fill = async () => {
    if (!photo) {
      return;
    }
    const small = await shrinkForAssistant(photo);
    if (!small) {
      reading.setError("error.photo_invalid");
      return;
    }
    const data = new FormData();
    data.set("locale", locale);
    data.set("photo", small);
    const filled = await reading.ask(() => askAboutPhoto({ data }));
    if (filled) {
      setDraft(filled);
      setDuplicates([]);
      reviewedName.current = undefined;
    }
  };

  /** Adds the photo, then goes back to the session or on to the item. */
  const finish = async (
    itemId: string,
    done: MessageKey,
    withoutPhoto: MessageKey,
    name = ""
  ) => {
    const uploaded =
      photo && photo.size > 0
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
    showToast(t(uploaded.ok ? done : withoutPhoto, { name }));
    await navigate({
      to: "/items/$itemId",
      params: { itemId },
      replace: true,
    });
  };

  const submit = async (fields: ItemFields) => {
    if (reviewedName.current !== fields.name) {
      const check = await save(() =>
        checkDuplicates({ data: { name: fields.name } })
      );
      if (!check) {
        return;
      }
      setDuplicates(check.data);
      setCheckedQuantity(fields.quantity);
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
          placeId: placeId || null,
          requestId: attempt,
        },
      })
    );
    if (!created) {
      return;
    }
    await finish(created.data.id, "item.saved", "item.savedNoPhoto");
  };

  const merge = async (item: ItemSummary) => {
    const merged = await save(() =>
      addToItem({
        data: {
          id: item.id,
          expectedVersion: item.version,
          quantity: checkedQuantity,
        },
      })
    );
    if (merged) {
      await finish(
        item.id,
        "duplicate.merged",
        "duplicate.mergedNoPhoto",
        item.name
      );
      return;
    }
    // Someone changed it meanwhile: show the current quantity before trying again.
    const latest = await checkDuplicates({ data: { name: item.name } }).catch(
      () => null
    );
    if (latest?.ok) {
      setDuplicates(latest.data);
    }
  };

  return (
    <>
      <PageHeader fallback="/items" title={t("item.add")} />
      {draft ? <PhotoDraftNote draft={draft} /> : null}
      <ItemForm
        error={error}
        footer={
          duplicates.length ? (
            <Duplicates
              items={duplicates}
              onMerge={merge}
              pending={pending}
              quantity={checkedQuantity}
            />
          ) : null
        }
        initial={
          draft
            ? {
                ...EMPTY_ITEM,
                name: draft.name,
                category: draft.category,
                condition: draft.condition,
                quantity: draft.quantity,
                notes: draft.notes,
              }
            : { ...EMPTY_ITEM, category: category ?? EMPTY_ITEM.category }
        }
        // A new draft replaces what is in the fields.
        key={draft ? JSON.stringify(draft) : "empty"}
        lead={
          IS_DEMO ? null : (
            <PhotoField
              error={reading.error}
              file={photo}
              filling={reading.pending}
              onFile={(file) => {
                setPhoto(file);
                reading.setError(undefined);
              }}
              onFill={fill}
            />
          )
        }
        onSubmit={submit}
        pending={pending}
        submitLabel={t(duplicates.length ? "duplicate.save" : "item.save")}
      >
        <PlaceSelect
          emptyLabel={t("location.none")}
          label={t("item.location")}
          name="place"
          onChange={(event) => setPlaceId(event.target.value)}
          places={places}
          value={placeId}
        />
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
