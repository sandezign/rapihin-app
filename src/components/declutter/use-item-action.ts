import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { addDays } from "@/lib/declutter";
import type { ItemSummary } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { useSave } from "@/lib/use-save";
import {
  bringBack,
  completeFollowUp,
  saveDecision,
  undoRelease,
} from "@/server/declutter/functions";
import { useUndoableToast } from "./use-undo-decision";

const SNOOZE_DAYS = 7;

type Action = (options: {
  data: { expectedVersion: number; id: string };
}) => Promise<Result<null>>;

/** Item actions that need one tap and no further questions. */
export const useItemAction = (item: ItemSummary) => {
  const { t } = useI18n();
  const showToast = useToast();
  const showUndoable = useUndoableToast();
  const { error, pending, save } = useSave();
  const run = async (action: Action, message: MessageKey, undoable = false) => {
    const data = { id: item.id, expectedVersion: item.version };
    if (await save(() => action({ data }))) {
      const text = t(message, { name: item.name });
      if (undoable) {
        showUndoable(text, item);
      } else {
        showToast(text);
      }
    }
  };
  return {
    cancelRelease: () => run(undoRelease, "release.cancelled"),
    error,
    finishFollowUp: () => run(completeFollowUp, "activity.followUpDone", true),
    pending,
    /** Puts a review off by a week, from its date or from today if that has passed. */
    snooze: (today: string) => {
      const from =
        item.reviewOn && item.reviewOn > today ? item.reviewOn : today;
      const reviewOn = addDays(from, SNOOZE_DAYS);
      return run(
        ({ data }) =>
          saveDecision({
            data: { ...data, decision: "review_later", reviewOn },
          }),
        "activity.snoozed",
        true
      );
    },
    restore: () => run(bringBack, "archive.restored"),
  };
};
