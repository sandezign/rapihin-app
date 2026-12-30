import { Link } from "@tanstack/react-router";
import { Check, MapPin } from "lucide-react";
import { useState } from "react";
import { SimulatedBadge } from "@/components/assistant/simulated-badge";
import { formatPath, ItemList } from "@/components/items/item-list";
import { useI18n } from "@/i18n/provider";
import type { AssistantReply } from "@/lib/assistant/reply";
import type { ItemSummary } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { adviseOnItem } from "@/server/assistant/functions";
import { saveDecision } from "@/server/declutter/functions";
import { relocateItem } from "@/server/items/functions";

type Reply<K extends AssistantReply["kind"]> = Extract<
  AssistantReply,
  { kind: K }
>;

/** Lets a reply add a follow-up reply, such as advice on a picked item. */
export type AddReply = (reply: AssistantReply) => void;

const Bubble = ({ children }: { children: string }) => (
  <p className="bubble bot">{children}</p>
);

type ActionState = "cancelled" | "done" | "failed" | "open" | "pending";

/** AI-05: a draft runs only after the person confirms, and the server checks it again. */
const useConfirm = () => {
  const [state, setState] = useState<ActionState>("open");
  const run = async (request: () => Promise<Result<unknown>>) => {
    setState("pending");
    try {
      setState((await request()).ok ? "done" : "failed");
    } catch {
      setState("failed");
    }
  };
  return { state, run, cancel: () => setState("cancelled") };
};

const ActionOutcome = ({
  done,
  state,
}: {
  done: string;
  state: ActionState;
}) => {
  const { t } = useI18n();
  if (state === "done") {
    return (
      <p className="note" role="status">
        <Check aria-hidden size={18} />
        {done}
      </p>
    );
  }
  if (state === "failed") {
    return (
      <p className="note error" role="alert">
        {t("assistant.actionFailed")}
      </p>
    );
  }
  return state === "cancelled" ? (
    <p className="note" role="status">
      {t("assistant.cancelled")}
    </p>
  ) : null;
};

const MoveDraft = ({ reply }: { reply: Reply<"move_draft"> }) => {
  const { t } = useI18n();
  const { cancel, run, state } = useConfirm();
  const { item, to } = reply;
  return (
    <>
      <Bubble>{t("assistant.moveDraft")}</Bubble>
      <section aria-label={t("assistant.draft")} className="draft card">
        <header>
          <span>{t("assistant.draft")}</span>
          <SimulatedBadge />
        </header>
        <dl>
          <dt>{t("assistant.item")}</dt>
          <dd>
            <strong>{item.name}</strong> · {t(`owner.${item.ownerType}`)}
          </dd>
          <dt>{t("assistant.from")}</dt>
          <dd>
            {item.placePath ? formatPath(item.placePath) : t("location.none")}
          </dd>
          <dt>{t("assistant.to")}</dt>
          <dd>
            <strong>{formatPath(to.path)}</strong>
          </dd>
        </dl>
        {state === "open" || state === "pending" ? (
          <div className="draft-actions">
            <button
              className="button compact press"
              disabled={state === "pending"}
              onClick={() =>
                run(() =>
                  relocateItem({
                    data: {
                      id: item.id,
                      expectedVersion: item.version,
                      placeId: to.id,
                    },
                  })
                )
              }
              type="button"
            >
              {state === "pending"
                ? t("common.saving")
                : t("assistant.confirmMove")}
            </button>
            <button
              className="button quiet compact press"
              disabled={state === "pending"}
              onClick={cancel}
              type="button"
            >
              {t("common.cancel")}
            </button>
          </div>
        ) : (
          <ActionOutcome done={t("assistant.moved")} state={state} />
        )}
      </section>
    </>
  );
};

const AddDraft = ({ reply }: { reply: Reply<"add_draft"> }) => {
  const { t } = useI18n();
  return (
    <>
      <Bubble>{t("assistant.addDraft")}</Bubble>
      <section aria-label={t("assistant.draft")} className="draft card">
        <header>
          <span>{t("assistant.draft")}</span>
          <SimulatedBadge />
        </header>
        <dl>
          <dt>{t("assistant.item")}</dt>
          <dd>
            <strong>{reply.name}</strong>
          </dd>
          <dt>{t("assistant.quantity")}</dt>
          <dd>{reply.quantity}</dd>
          <dt>{t("assistant.category")}</dt>
          <dd>
            {t(`category.${reply.category}`)}
            {reply.categorySuggested ? (
              <span className="secondary">
                {" "}
                · {t("assistant.categoryGuess")}
              </span>
            ) : null}
          </dd>
          <dt>{t("assistant.to")}</dt>
          <dd>
            {reply.placePath ? formatPath(reply.placePath) : t("location.none")}
          </dd>
        </dl>
        <div className="draft-actions">
          <Link
            className="button compact press"
            search={{
              name: reply.name,
              quantity: reply.quantity,
              category: reply.category,
              place: reply.placeId ?? undefined,
            }}
            to="/items/new"
          >
            {t("assistant.openForm")}
          </Link>
        </div>
      </section>
    </>
  );
};

const APPLICABLE = new Set(["keep", "relocate", "repair"]);

const Decide = ({ reply }: { reply: Reply<"decide"> }) => {
  const { t } = useI18n();
  const { cancel, run, state } = useConfirm();
  const { guidance, item } = reply;
  const { suggestion } = guidance;
  const label = suggestion ? t(`decision.${suggestion}`) : "";
  const canApply =
    suggestion !== null &&
    APPLICABLE.has(suggestion) &&
    item.lifecycle === "active" &&
    item.decision !== suggestion;
  return (
    <>
      <Bubble>{t("assistant.decideIntro", { name: item.name })}</Bubble>
      <section className="card padded stack">
        <ul className="reasons">
          {guidance.reasons.map((reason) => (
            <li key={reason}>{t(`assistant.reason.${reason}`)}</li>
          ))}
        </ul>
        <p>
          {suggestion
            ? t("assistant.suggestion", { decision: label })
            : t("assistant.noSuggestion")}
        </p>
        <div className="draft-actions">
          {canApply && (state === "open" || state === "pending") ? (
            <button
              className="button compact press"
              disabled={state === "pending"}
              onClick={() =>
                run(() =>
                  saveDecision({
                    data: {
                      id: item.id,
                      expectedVersion: item.version,
                      decision: suggestion,
                      reviewOn: null,
                    },
                  })
                )
              }
              type="button"
            >
              {t("assistant.applySuggestion", { decision: label })}
            </button>
          ) : null}
          <Link
            className="button quiet compact press"
            onClick={state === "open" ? cancel : undefined}
            params={{ itemId: item.id }}
            to="/items/$itemId"
          >
            {t("assistant.openItem")}
          </Link>
        </div>
        <ActionOutcome
          done={t("assistant.decided", { decision: label })}
          state={state === "cancelled" ? "open" : state}
        />
        <SimulatedBadge />
      </section>
    </>
  );
};

const Choose = ({
  addReply,
  reply,
}: {
  addReply: AddReply;
  reply: Reply<"choose">;
}) => {
  const { t } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const pick = async (item: ItemSummary) => {
    setPicked(item.id);
    if (reply.next === "move" && reply.to) {
      addReply({ kind: "move_draft", item, to: reply.to });
      return;
    }
    const result = await adviseOnItem({ data: { itemId: item.id } }).catch(
      () => null
    );
    addReply(result?.ok ? result.data : { kind: "not_found", query: "" });
  };
  return (
    <>
      <Bubble>{t("assistant.choose")}</Bubble>
      <ul className="card list">
        {reply.items.map((item) => (
          <li key={item.id}>
            <button
              aria-pressed={picked === item.id}
              className="row press"
              disabled={picked !== null}
              onClick={() => pick(item)}
              type="button"
            >
              <span className="row-text">
                <span className="row-title">{item.name}</span>
                <span className="secondary small">
                  <MapPin aria-hidden size={14} />{" "}
                  {item.placePath
                    ? formatPath(item.placePath)
                    : t("location.none")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
};

const Shortcuts = () => {
  const { t } = useI18n();
  return (
    <div className="chips">
      <Link className="chip press" to="/items">
        {t("assistant.linkItems")}
      </Link>
      <Link className="chip press" to="/items/new">
        {t("assistant.linkAdd")}
      </Link>
      <Link className="chip press" to="/declutter">
        {t("assistant.linkDeclutter")}
      </Link>
      <Link className="chip press" to="/spaces">
        {t("assistant.linkSpaces")}
      </Link>
    </div>
  );
};

const Review = ({ reply }: { reply: Reply<"review"> }) => {
  const { t } = useI18n();
  const rows = [
    {
      count: reply.noLocation,
      key: "assistant.reviewNoLocation",
      search: { place: "none" as const },
    },
    {
      count: reply.toReview,
      key: "assistant.reviewToDecide",
      to: "/declutter" as const,
    },
    {
      count: reply.unconfirmed,
      key: "assistant.reviewUnconfirmed",
      search: {},
    },
  ] as const;
  if (!rows.some((row) => row.count > 0)) {
    return <Bubble>{t("assistant.reviewNone")}</Bubble>;
  }
  return (
    <>
      <Bubble>{t("assistant.review")}</Bubble>
      <ul className="card list">
        {rows
          .filter((row) => row.count > 0)
          .map((row) => (
            <li key={row.key}>
              {"to" in row ? (
                <Link className="row" to={row.to}>
                  <span className="row-title">
                    {t(row.key, { count: row.count })}
                  </span>
                </Link>
              ) : (
                <Link className="row" search={row.search} to="/items">
                  <span className="row-title">
                    {t(row.key, { count: row.count })}
                  </span>
                </Link>
              )}
            </li>
          ))}
      </ul>
    </>
  );
};

/** One assistant turn, drawn for its kind. */
export const ReplyView = ({
  addReply,
  reply,
}: {
  addReply: AddReply;
  reply: AssistantReply;
}) => {
  const { t } = useI18n();
  switch (reply.kind) {
    case "found":
      return (
        <>
          <Bubble>{t("assistant.found")}</Bubble>
          <ItemList items={reply.items} />
          {reply.total > reply.items.length ? (
            <p className="secondary small">
              {t("assistant.foundMore", {
                shown: reply.items.length,
                count: reply.total,
              })}{" "}
              <Link
                className="text-link"
                search={{
                  q: reply.search.query || undefined,
                  owner:
                    reply.search.owner === "all"
                      ? undefined
                      : reply.search.owner,
                  place: reply.search.placeId,
                  category: reply.search.category,
                }}
                to="/items"
              >
                {t("assistant.seeAll")}
              </Link>
            </p>
          ) : null}
        </>
      );
    case "not_found":
      return (
        <>
          <Bubble>
            {reply.query
              ? t("assistant.notFound", { query: reply.query })
              : t("assistant.notFoundAny")}
          </Bubble>
          <Shortcuts />
        </>
      );
    case "count":
      return <Bubble>{t("assistant.count", { count: reply.total })}</Bubble>;
    case "review":
      return <Review reply={reply} />;
    case "move_draft":
      return <MoveDraft reply={reply} />;
    case "add_draft":
      return <AddDraft reply={reply} />;
    case "decide":
      return <Decide reply={reply} />;
    case "choose":
      return <Choose addReply={addReply} reply={reply} />;
    case "no_place":
      return (
        <Bubble>{t("assistant.noPlace", { place: reply.placeText })}</Bubble>
      );
    case "not_allowed":
      return <Bubble>{t("assistant.notAllowed")}</Bubble>;
    default:
      return (
        <>
          <Bubble>{t("assistant.help")}</Bubble>
          <Shortcuts />
        </>
      );
  }
};
