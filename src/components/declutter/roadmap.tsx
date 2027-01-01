import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Drawing } from "@/components/drawing";
import { Thumb } from "@/components/items/thumb";
import { useI18n } from "@/i18n/provider";
import type { CategoryProgress } from "@/lib/declutter";
import { KONMARI_CATEGORIES, nextCategory, stateOf } from "@/lib/declutter";
import type { Category } from "@/lib/inventory";

export const stepsFrom = (progress: CategoryProgress[]) =>
  KONMARI_CATEGORIES.flatMap((category) =>
    progress.filter((entry) => entry.category === category)
  );

/** DC-01. The five steps in KonMari order, each shown by something in it. */
export const Roadmap = ({
  action,
  photos,
  progress,
}: {
  action?: (entry: CategoryProgress, isNext: boolean) => ReactNode;
  photos: Partial<Record<Category, string>>;
  progress: CategoryProgress[];
}) => {
  const { t } = useI18n();
  const next = nextCategory(progress)?.category;
  return (
    <ol className="card list roadmap">
      {stepsFrom(progress).map((entry) => {
        const { category } = entry;
        const state = stateOf(entry);
        const isNext = category === next;
        const photoId = photos[category] ?? null;
        const name = t(`category.${category}`);
        return (
          <li className="row" key={category}>
            <span aria-hidden className="roadmap-photo">
              <Thumb drawingSize={44} item={{ category, photoId }} />
              {photoId ? (
                <Drawing className="corner-drawing" name={category} size={30} />
              ) : null}
              {state === "done" ? (
                <span className="tick">
                  <Check size={15} strokeWidth={2.5} />
                </span>
              ) : null}
            </span>
            <span className="row-text">
              <span className="roadmap-name">
                <span className={isNext ? "highlighted" : undefined}>
                  {name}
                </span>
              </span>
              {category === "komono" ? (
                <span className="secondary small">
                  {t("declutter.komonoBody")}
                </span>
              ) : null}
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
              action(entry, isNext)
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
