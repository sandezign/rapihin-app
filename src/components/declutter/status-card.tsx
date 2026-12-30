import { useState } from "react";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { ItemDetail } from "@/lib/inventory";
import { useFormatDate, useFormatDay } from "@/lib/use-format-date";
import { DecideDialog, ReleaseDialog, SplitDialog } from "./item-dialogs";
import { useItemAction } from "./use-item-action";

type OpenDialog = "decide" | "release" | "split";

const NextSteps = ({
  item,
  onOpen,
}: {
  item: ItemDetail;
  onOpen: (dialog: OpenDialog) => void;
}) => {
  const { t } = useI18n();
  const { cancelRelease, error, finishFollowUp, pending, restore } =
    useItemAction(item);
  const button = (
    label: MessageKey,
    onClick: () => void,
    style: "primary" | "quiet" = "quiet"
  ) => (
    <button
      className={`button press ${style}`}
      disabled={pending}
      onClick={onClick}
      type="button"
    >
      {t(label)}
    </button>
  );
  const steps = {
    active: () => (
      <>
        {item.decision === "relocate" || item.decision === "repair"
          ? button("common.done", finishFollowUp, "primary")
          : null}
        {button(
          item.decision === "unevaluated" ? "decision.decide" : "common.change",
          () => onOpen("decide")
        )}
      </>
    ),
    archived: () => button("archive.restore", restore),
    pending_approval: () => button("release.cancel", cancelRelease),
    pending_release: () => (
      <>
        {button("release.cancel", cancelRelease)}
        {button("release.confirm", () => onOpen("release"), "primary")}
      </>
    ),
  };
  return (
    <>
      <div className="columns">{steps[item.lifecycle]()}</div>
      {item.lifecycle === "active" && item.quantity > 1 ? (
        <button
          className="text-link plain"
          onClick={() => onOpen("split")}
          type="button"
        >
          {t("split.action")}
        </button>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </>
  );
};

/** What has been decided about an item, and the next step. */
export const StatusCard = ({
  editable,
  item,
}: {
  editable: boolean;
  item: ItemDetail;
}) => {
  const { t } = useI18n();
  const formatDate = useFormatDate();
  const formatDay = useFormatDay();
  const [open, setOpen] = useState<OpenDialog>();
  const close = () => setOpen(undefined);
  const explanations = {
    active: () =>
      item.reviewOn
        ? t("activity.reviewOn", { date: formatDay(item.reviewOn) })
        : null,
    archived: () =>
      t("release.archivedOn", { date: formatDate(item.archivedAt ?? 0) }),
    pending_approval: () => t("release.approvalBody"),
    pending_release: () => t("release.readyBody"),
  };
  const explanation = explanations[item.lifecycle]();

  return (
    <section className="card padded">
      <div className="section-header">
        <h2 className="secondary small">{t("decision.label")}</h2>
        {item.lifecycle === "active" ? null : (
          <span className="badge release">
            {t(`release.${item.lifecycle}`)}
          </span>
        )}
      </div>
      <p className="row-title">{t(`decision.${item.decision}`)}</p>
      {explanation ? <p className="secondary small">{explanation}</p> : null}
      {editable ? <NextSteps item={item} onOpen={setOpen} /> : null}
      {open === "decide" ? <DecideDialog item={item} onClose={close} /> : null}
      {open === "release" ? (
        <ReleaseDialog item={item} onClose={close} />
      ) : null}
      {open === "split" ? <SplitDialog item={item} onClose={close} /> : null}
    </section>
  );
};
