import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { ItemSummary } from "@/lib/inventory";
import type { Result } from "@/lib/result";
import { useSave } from "@/lib/use-save";
import {
  bringBack,
  completeFollowUp,
  undoRelease,
} from "@/server/declutter/functions";

type Action = (options: {
  data: { expectedVersion: number; id: string };
}) => Promise<Result<null>>;

/** Item actions that need one tap and no further questions. */
export const useItemAction = (item: ItemSummary) => {
  const { t } = useI18n();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const run = async (action: Action, message: MessageKey) => {
    const data = { id: item.id, expectedVersion: item.version };
    if (await save(() => action({ data }))) {
      showToast(t(message, { name: item.name }));
    }
  };
  return {
    cancelRelease: () => run(undoRelease, "release.cancelled"),
    error,
    finishFollowUp: () => run(completeFollowUp, "activity.followUpDone"),
    pending,
    restore: () => run(bringBack, "archive.restored"),
  };
};
