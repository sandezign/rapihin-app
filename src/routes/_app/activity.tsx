import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  DecideDialog,
  ReleaseDialog,
} from "@/components/declutter/item-dialogs";
import { useItemAction } from "@/components/declutter/use-item-action";
import { Drawing } from "@/components/drawing";
import { RemindersCard } from "@/components/family/reminders-card";
import { Thumb } from "@/components/items/thumb";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { ActionKind } from "@/lib/declutter";
import { ACTION_KINDS, actionOf } from "@/lib/declutter";
import type { ItemSummary } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useFormatDay, useToday } from "@/lib/use-format-date";
import { fetchActions } from "@/server/declutter/functions";
import type { PendingApproval } from "@/server/family/approvals";
import {
  approveItemRelease,
  fetchApprovals,
  fetchReminders,
  refuseItemRelease,
} from "@/server/family/functions";

const TITLES: Record<ActionKind, MessageKey> = {
  release: "activity.release",
  approval: "activity.approval",
  due: "activity.due",
  followUp: "activity.followUp",
  later: "activity.later",
};

/** FM-06: another Admin or Co-Admin approves or refuses a shared release. */
const ApprovalActions = ({
  approval,
  item,
}: {
  approval: PendingApproval;
  item: ItemSummary;
}) => {
  const { t } = useI18n();
  const router = useRouter();
  const showToast = useToast();
  const [pending, setPending] = useState(false);
  const run = async (
    request: () => Promise<Result<null>>,
    done: "approval.approved" | "approval.refused"
  ) => {
    setPending(true);
    const result = await request().catch(() => null);
    showToast(t(result?.ok ? done : `error.${result?.code ?? "unexpected"}`));
    await router.invalidate();
    setPending(false);
  };
  const target = { id: item.id, expectedVersion: item.version };
  return approval.canResolve ? (
    <>
      <button
        className="button quiet compact press"
        disabled={pending}
        onClick={() =>
          run(() => refuseItemRelease({ data: target }), "approval.refused")
        }
        type="button"
      >
        {t("approval.refuse")}
      </button>
      <button
        className="button compact press"
        disabled={pending}
        onClick={() =>
          run(() => approveItemRelease({ data: target }), "approval.approved")
        }
        type="button"
      >
        {t("approval.approve")}
      </button>
    </>
  ) : null;
};

const ActionRow = ({
  approval,
  editable,
  item,
  kind,
}: {
  approval?: PendingApproval;
  editable: boolean;
  item: ItemSummary;
  kind: ActionKind;
}) => {
  const { t } = useI18n();
  const formatDay = useFormatDay();
  const [open, setOpen] = useState(false);
  const { cancelRelease, error, finishFollowUp, pending, snooze } =
    useItemAction(item);
  const today = useToday();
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
  const snoozeButton = (
    <button
      className="button quiet compact press"
      disabled={pending}
      onClick={() => snooze(today)}
      type="button"
    >
      {t("activity.snooze")}
    </button>
  );
  const actions: Record<ActionKind, ReactNode> = {
    release: (
      <>
        {cancelButton}
        {openButton("release.confirm")}
      </>
    ),
    approval: (
      <>
        {approval ? <ApprovalActions approval={approval} item={item} /> : null}
        {cancelButton}
      </>
    ),
    due: (
      <>
        {snoozeButton}
        {openButton("decision.decide")}
      </>
    ),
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
      <>
        {snoozeButton}
        <button
          className="button quiet compact press"
          onClick={() => setOpen(true)}
          type="button"
        >
          {t("common.change")}
        </button>
      </>
    ),
  };

  return (
    <li className={`row action-row ${approval?.canResolve ? "asked" : ""}`}>
      <Thumb drawingSize={approval?.canResolve ? 52 : 32} item={item} />
      <Link
        className="row-text"
        params={{ itemId: item.id }}
        to="/items/$itemId"
      >
        <span className="row-title">
          {item.name} <span className="secondary">×{item.quantity}</span>
        </span>
        {approval ? (
          <span className="small">
            {t("approval.askedBy", {
              name: approval.requesterName,
              decision: t(`decision.${approval.decision}`).toLowerCase(),
            })}
            {approval.canResolve ? "" : ` · ${t("approval.waiting")}`}
          </span>
        ) : null}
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

/** HM-02, DC-05 and FM-06: what waits for someone, with reminders (DC-07, RT-03, AI-07). */
const ActivityPage = () => {
  const { t } = useI18n();
  const today = useToday();
  const { workspace } = Route.useRouteContext();
  const { approvals, items, reminders } = Route.useLoaderData();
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
                approval={approvals.find(
                  (approval) => approval.itemId === item.id
                )}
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
          <span className="tile drawn">
            <Drawing name="done" size={58} />
          </span>
          <h2>{t("activity.emptyTitle")}</h2>
          <p className="secondary">{t("activity.emptyBody")}</p>
        </div>
      )}
      <RemindersCard reminders={reminders} />
    </>
  );
};

export const Route = createFileRoute("/_app/activity")({
  loader: async () => {
    const [items, approvals, reminders] = await Promise.all([
      fetchActions(),
      fetchApprovals(),
      fetchReminders(),
    ]);
    return {
      items: unwrap(items),
      approvals: unwrap(approvals),
      reminders: unwrap(reminders),
    };
  },
  component: ActivityPage,
});
