import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useState } from "react";
import { formatPath } from "@/components/items/item-list";
import { Thumb } from "@/components/items/thumb";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { AssistantAction } from "@/lib/assistant";
import { isRelease } from "@/lib/declutter";
import { useFormatDay } from "@/lib/use-format-date";
import { useSave } from "@/lib/use-save";
import { saveDecision, takeBackDecision } from "@/server/declutter/functions";
import { relocateItem, takeBackMove } from "@/server/items/functions";

type State = "dismissed" | "open" | "saved" | "undone";

const OUTCOMES: Record<Exclude<State, "open">, MessageKey> = {
  dismissed: "assistant.dismissed",
  saved: "assistant.confirmed",
  undone: "common.undone",
};

/**
 * AI-05. A step Claude prepared. Confirming sends it to the ordinary server
 * function, which checks permission, version and the decision rules again.
 */
export const ActionCard = ({ action }: { action: AssistantAction }) => {
  const { t } = useI18n();
  const formatDay = useFormatDay();
  const { error, pending, save } = useSave();
  const [state, setState] = useState<State>("open");
  const { item } = action;

  const confirm = async () => {
    const target = { id: item.id, expectedVersion: item.version };
    const saved = await save(() =>
      action.kind === "decide"
        ? saveDecision({
            data: {
              ...target,
              decision: action.decision,
              reviewOn: action.reviewOn,
            },
          })
        : relocateItem({ data: { ...target, placeId: action.placeId } })
    );
    if (saved) {
      setState("saved");
    }
  };

  const undo = async () => {
    const data = { id: item.id, expectedVersion: item.version + 1 };
    const takeBack = action.kind === "decide" ? takeBackDecision : takeBackMove;
    if (await save(() => takeBack({ data }))) {
      setState("undone");
    }
  };

  let summary: string;
  if (action.kind === "decide") {
    summary = t("assistant.confirmDecide", {
      decision: t(`decision.${action.decision}`),
      name: item.name,
    });
  } else if (action.placePath) {
    summary = t("assistant.confirmMove", {
      name: item.name,
      place: formatPath(action.placePath),
    });
  } else {
    summary = t("assistant.confirmClear", { name: item.name });
  }

  if (state !== "open") {
    return (
      <div className="note" role="status">
        {state === "saved" ? <Check aria-hidden size={18} /> : null}
        <span className="row-text">
          <span>
            {t(OUTCOMES[state])}{" "}
            <Link
              className="text-link"
              params={{ itemId: item.id }}
              to="/items/$itemId"
            >
              {item.name}
            </Link>
          </span>
          {error ? <span className="field-error">{t(error)}</span> : null}
        </span>
        {state === "saved" ? (
          <button
            className="text-link plain"
            disabled={pending}
            onClick={undo}
            type="button"
          >
            {t("common.undo")}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="card padded ai-result">
      <p className="secondary small">{t("assistant.prepared")}</p>
      <div className="draft-item">
        <Thumb drawingSize={40} item={item} />
        <p>
          <strong>{summary}</strong>
          {action.kind === "decide" && action.reviewOn ? (
            <>
              <br />
              <span className="secondary small">
                {t("assistant.reviewOn", { date: formatDay(action.reviewOn) })}
              </span>
            </>
          ) : null}
        </p>
      </div>
      {action.kind === "decide" && isRelease(action.decision) ? (
        <p className="secondary small">
          {t(
            item.ownerType === "shared"
              ? "decision.sharedNote"
              : "decision.personalNote"
          )}
        </p>
      ) : null}
      <div className="row-actions">
        <button
          className="button quiet compact press"
          disabled={pending}
          onClick={() => setState("dismissed")}
          type="button"
        >
          {t("assistant.dismiss")}
        </button>
        <button
          className="button compact press"
          disabled={pending}
          onClick={confirm}
          type="button"
        >
          {pending ? t("common.saving") : t("assistant.confirm")}
        </button>
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
};
