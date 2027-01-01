import { useHydrated } from "@tanstack/react-router";
import { ImagePlus } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormDialog } from "@/components/ui/form-dialog";
import { useI18n } from "@/i18n/provider";
import { IS_DEMO } from "@/lib/build";
import type { ItemDetail } from "@/lib/inventory";
import { PHOTOS_MAX } from "@/lib/inventory";
import { erasePhoto, photoUrl, sendPhoto } from "@/lib/photo";
import { useSave } from "@/lib/use-save";

const RemovePhotoDialog = ({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) => {
  const { t } = useI18n();
  const { error, pending, save } = useSave();
  return (
    <FormDialog
      danger
      description={t("photo.removeBody")}
      error={error}
      onClose={onClose}
      onSubmit={async () => {
        if (await save(() => erasePhoto(id))) {
          onClose();
        }
      }}
      pending={pending}
      submitLabel={t("common.delete")}
      title={t("photo.remove")}
    />
  );
};

/** IV-06 */
export const PhotoGallery = ({
  editable,
  item,
}: {
  editable: boolean;
  item: ItemDetail;
}) => {
  const { t } = useI18n();
  const hydrated = useHydrated();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const [viewing, setViewing] = useState<string>();
  const [removing, setRemoving] = useState<string>();
  const canAdd = !IS_DEMO && editable && item.photoIds.length < PHOTOS_MAX;

  const add = async (file: File | undefined) => {
    if (file && (await save(() => sendPhoto(item.id, file)))) {
      showToast(t("history.photo_added"));
    }
  };

  if (!(canAdd || item.photoIds.length)) {
    return null;
  }
  return (
    <section aria-label={t("photo.title")} className="stack">
      <div className="gallery">
        {item.photoIds.map((id, index) => (
          <button
            aria-label={t("photo.view", { number: index + 1 })}
            className="press"
            key={id}
            onClick={() => setViewing(id)}
            type="button"
          >
            <img
              alt=""
              height={240}
              src={photoUrl(id, index === 0 ? "full" : "thumb")}
              width={240}
            />
          </button>
        ))}
        {canAdd ? (
          <label className="add-photo">
            <ImagePlus aria-hidden size={24} />
            {t(pending ? "photo.adding" : "photo.add")}
            <input
              accept="image/*"
              disabled={pending || !hydrated}
              onChange={(event) => {
                add(event.target.files?.[0]);
                event.target.value = "";
              }}
              type="file"
            />
          </label>
        ) : null}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
      {viewing ? (
        <Dialog
          closeLabel={t("common.close")}
          footer={
            editable ? (
              <Button
                compact
                danger
                onClick={() => {
                  setRemoving(viewing);
                  setViewing(undefined);
                }}
                type="button"
                variant="quiet"
              >
                {t("photo.remove")}
              </Button>
            ) : undefined
          }
          onOpenChange={() => setViewing(undefined)}
          open
          title={item.name}
        >
          <img
            alt={t("photo.alt", { name: item.name })}
            className="full-photo"
            height={800}
            src={photoUrl(viewing, "full")}
            width={800}
          />
        </Dialog>
      ) : null}
      {removing ? (
        <RemovePhotoDialog
          id={removing}
          onClose={() => setRemoving(undefined)}
        />
      ) : null}
    </section>
  );
};
