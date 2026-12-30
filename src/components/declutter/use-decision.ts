import { useState } from "react";
import type { DecisionChoice } from "@/lib/declutter";
import { addDays } from "@/lib/declutter";
import type { ItemSummary } from "@/lib/inventory";
import { useToday } from "@/lib/use-format-date";
import { useSave } from "@/lib/use-save";
import { saveDecision } from "@/server/declutter/functions";
import { REVIEW_DAYS_DEFAULT } from "./decision-fields";

/** State for taking one decision about one item. */
export const useDecision = (item: ItemSummary) => {
  const today = useToday();
  const { error, pending, save, setError } = useSave();
  const [decision, setDecision] = useState<DecisionChoice>();
  const [reviewOn, setReviewOn] = useState(addDays(today, REVIEW_DAYS_DEFAULT));

  const submit = async () => {
    if (!decision) {
      setError("decision.required");
      return false;
    }
    const saved = await save(() =>
      saveDecision({
        data: {
          id: item.id,
          expectedVersion: item.version,
          decision,
          // An empty date field sends null, which the server refuses with a clear message.
          reviewOn: decision === "review_later" ? reviewOn || null : null,
        },
      })
    );
    return saved !== null;
  };

  return {
    error,
    fields: {
      decision,
      onDecision: setDecision,
      onReviewOn: setReviewOn,
      ownerType: item.ownerType,
      reviewOn,
    },
    pending,
    submit,
  };
};
