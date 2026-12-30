import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  DecideDialog,
  ReleaseDialog,
} from "@/components/declutter/item-dialogs";
import { useItemAction } from "@/components/declutter/use-item-action";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { ActionKind } from "@/lib/declutter";
import { ACTION_KINDS, actionOf } from "@/lib/declutter";
import type { ItemSummary } from "@/lib/inventory";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useFormatDay, useToday } from "@/lib/use-format-date";
import { fetchActions } from "@/server/declutter/functions";

const TITLES: Record<ActionKind, MessageKey> = {
  release: "activity.release",
  approval: "activity.approval",
  due: "activity.due",
  followUp: "activity.followUp",
  later: "activity.later",
};

const ActionRow = ({
  editable,
  item,
  kind,
}: {
  editable: boolean;
  item: ItemSummary;
  kind: ActionKind;
}) => {
  const { t } = useI18n();
  const formatDay = useFormatDay();
  const [open, setOpen] = useState(false);
  const { cancelRelease, error, finishFollowUp, pending } = useItemAction(item);
  const close = () => setOpen(false);

  const openButton = (label: MessageKey) => (
    <button
      className="button compact press"
      onClick={() => setOpen(true)}
      type="button"
    >
      {t(label)}
    </button>
  );
  const cancelButton = (
    <button
      className="button quiet compact press"
      disabled={pending}
      onClick={cancelRelease}
      type="button"
    >
      {t("release.cancel")}
    </button>
  );
  const actions: Record<ActionKind, ReactNode> = {
    release: (
      <>
        {cancelButton}
        {openButton("release.confirm")}
      </>
    ),
    approval: cancelButton,
    due: openButton("decision.decide"),
    followUp: (
      <button
        className="button compact press"
        disabled={pending}
        onClick={finishFollowUp}
        type="button"
      >
        {t("common.done")}
      </button>
    ),
    later: (
      <button
        className="button quiet compact press"
        onClick={() => setOpen(true)}
        type="button"
      >
        {t("common.change")}
      </button>
    ),
  };

  return (
    <li className="row action-row">
      <Link
        className="row-text"
        params={{ itemId: item.id }}
        to="/items/$itemId"
      >
        <span className="row-title">
          {item.name} <span className="secondary">×{item.quantity}</span>
        </span>
        <span className="secondary small">
          {item.reviewOn
            ? t("activity.reviewOn", { date: formatDay(item.reviewOn) })
            : t(`decision.${item.decision}`)}
          {" · "}
          {t(`owner.${item.ownerType}`)}
        </span>
      </Link>
      {editable ? <div className="row-actions">{actions[kind]}</div> : null}
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
      {open && kind === "release" ? (
        <ReleaseDialog item={item} onClose={close} />
      ) : null}
      {open && kind !== "release" ? (
        <DecideDialog item={item} onClose={close} />
      ) : null}
    </li>
  );
};

/** HM-02 and DC-05: what waits for someone. Approving comes in Phase 5. */
const ActivityPage = () => {
  const { t } = useI18n();
  const today = useToday();
  const { workspace } = Route.useRouteContext();
  const items = Route.useLoaderData();
  const editable = can(workspace.role, "inventory.edit");
  const sections = ACTION_KINDS.map((kind) => ({
    kind,
    items: items.filter((item) => actionOf(item, today) === kind),
  })).filter((section) => section.items.length);
  return (
    <>
      <header>
        <h1>{t("nav.activity")}</h1>
        <p className="secondary">{t("activity.body")}</p>
      </header>
      {sections.map((section) => (
        <section className="stack" key={section.kind}>
          <h2>
            {t(TITLES[section.kind])}{" "}
            <span className="secondary">{section.items.length}</span>
          </h2>
          <ul className="card list">
            {section.items.map((item) => (
              <ActionRow
                editable={editable}
                item={item}
                key={item.id}
                kind={section.kind}
              />
            ))}
          </ul>
        </section>
      ))}
      {sections.length ? null : (
        <div className="card empty enter">
          <span className="tile">
            <CircleCheck aria-hidden size={28} />
          </span>
          <h2>{t("activity.emptyTitle")}</h2>
          <p className="secondary">{t("activity.emptyBody")}</p>
        </div>
      )}
    </>
  );
};

export const Route = createFileRoute("/_app/activity")({
  loader: async () => unwrap(await fetchActions()),
  component: ActivityPage,
});
