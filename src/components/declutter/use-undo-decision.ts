import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { useSave } from "@/lib/use-save";
import { takeBackDecision } from "@/server/declutter/functions";

/**
 * Says what was saved, with a way to take it back (D-50). The item is the one
 * shown before saving, so its next version is the one to undo.
 */
export const useUndoableToast = () => {
  const { t } = useI18n();
  const showToast = useToast();
  const { save } = useSave();
  return (message: string, item: ItemSummary) =>
    showToast(message, {
      label: t("common.undo"),
      onAction: async () => {
        const undone = await save(() =>
          takeBackDecision({
            data: { id: item.id, expectedVersion: item.version + 1 },
          })
        );
        showToast(t(undone ? "common.undone" : "common.undoFailed"));
      },
    });
};
