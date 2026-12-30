import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/i18n/provider";
import type { CategoryProgress } from "@/lib/declutter";
import { KONMARI_CATEGORIES, stateOf } from "@/lib/declutter";

export const stepsFrom = (progress: CategoryProgress[]) =>
  KONMARI_CATEGORIES.flatMap((category) =>
    progress.filter((entry) => entry.category === category)
  );

/** DC-01 and HM-03. The five steps in KonMari order. */
export const Roadmap = ({
  action,
  progress,
}: {
  action?: (entry: CategoryProgress) => ReactNode;
  progress: CategoryProgress[];
}) => {
  const { t } = useI18n();
  return (
    <ol className="card list">
      {stepsFrom(progress).map((entry, index) => {
        const state = stateOf(entry);
        return (
          <li className="row" key={entry.category}>
            <span aria-hidden className="step" data-state={state}>
              {state === "done" ? (
                <Check size={14} strokeWidth={3} />
              ) : (
                index + 1
              )}
            </span>
            <span className="row-text">
              <span className="row-title">
                {t(`category.${entry.category}`)}
              </span>
              <span className="secondary small">
                {entry.total
                  ? t("declutter.reviewed", {
                      reviewed: entry.reviewed,
                      total: entry.total,
                    })
                  : t("declutter.noItems")}
                {entry.released
                  ? ` · ${t("declutter.released", { count: entry.released })}`
                  : null}
              </span>
            </span>
            {action ? (
              action(entry)
            ) : (
              <span className="small state" data-state={state}>
                {t(`declutter.state.${state}`)}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
};
