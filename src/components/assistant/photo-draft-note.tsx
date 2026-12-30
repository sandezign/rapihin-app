import { useI18n } from "@/i18n/provider";
import type { PhotoDraft } from "@/lib/assistant";
import { AiLabel } from "./ai-label";

/** Shown above a form the assistant filled in (IV-02), until the person saves. */
export const PhotoDraftNote = ({ draft }: { draft: PhotoDraft }) => {
  const { t } = useI18n();
  return (
    <section className="card padded ai-result" role="status">
      <AiLabel>{t("capture.filled")}</AiLabel>
      {draft.confidence === "low" ? (
        <p className="small">{t("capture.low")}</p>
      ) : null}
      {draft.otherItems.length ? (
        <p className="secondary small">
          {t("capture.others", { names: draft.otherItems.join(", ") })}
        </p>
      ) : null}
    </section>
  );
};
