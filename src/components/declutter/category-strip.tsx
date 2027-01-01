import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Drawing } from "@/components/drawing";
import { Thumb } from "@/components/items/thumb";
import { useI18n } from "@/i18n/provider";
import type { CategoryProgress } from "@/lib/declutter";
import { stateOf } from "@/lib/declutter";
import type { Category } from "@/lib/inventory";
import { stepsFrom } from "./roadmap";

/** HM-03 on Home: the five KonMari steps as photos of what is in them. */
export const CategoryStrip = ({
  next,
  photos,
  progress,
}: {
  next?: Category;
  photos: Partial<Record<Category, string>>;
  progress: CategoryProgress[];
}) => {
  const { t } = useI18n();
  return (
    <ol className="categories">
      {stepsFrom(progress).map((entry) => {
        const { category } = entry;
        const state = stateOf(entry);
        const photoId = photos[category] ?? null;
        return (
          <li className={category === next ? "next" : undefined} key={category}>
            <Link className="press" to="/declutter">
              <span className="sticker">
                <Thumb drawingSize={48} item={{ category, photoId }} />
                {photoId ? (
                  <Drawing
                    className="corner-drawing"
                    name={category}
                    size={34}
                  />
                ) : null}
                {state === "done" ? (
                  <span className="tick">
                    <Check aria-hidden size={15} strokeWidth={2.5} />
                  </span>
                ) : null}
              </span>
              <span className="category-name">{t(`category.${category}`)}</span>
              <span className="secondary small">
                {state === "started"
                  ? t("declutter.reviewed", {
                      reviewed: entry.reviewed,
                      total: entry.total,
                    })
                  : t(`declutter.state.${state}`)}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
};
