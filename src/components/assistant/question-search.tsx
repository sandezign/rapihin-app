import { Sparkles } from "lucide-react";
import { formatPath, ItemList } from "@/components/items/item-list";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { SearchAnswer } from "@/lib/assistant";
import type { Place } from "@/lib/inventory";
import { AiLabel } from "./ai-label";

const OWNER_LABELS = {
  mine: "owner.personal",
  shared: "owner.shared",
} as const;

/** FD-02. Shows how Claude read the question, then the ordinary search results. */
export const QuestionAnswer = ({
  answer,
  onClose,
  places,
}: {
  answer: SearchAnswer;
  onClose: () => void;
  places: Place[];
}) => {
  const { t } = useI18n();
  const { interpretation, items } = answer;
  const place =
    interpretation.placeId === "none"
      ? t("spaces.noPlace")
      : places.find((entry) => entry.id === interpretation.placeId)?.path;
  const filters = [
    interpretation.terms.length
      ? t("search.lookedFor", {
          terms: interpretation.terms
            .map((term) => `“${term}”`)
            .join(t("search.or")),
        })
      : t("search.lookedForAll"),
    interpretation.category ? t(`category.${interpretation.category}`) : null,
    interpretation.owner === "all"
      ? null
      : t(OWNER_LABELS[interpretation.owner]),
    place
      ? t("search.inPlace", {
          place: typeof place === "string" ? place : formatPath(place),
        })
      : null,
  ].filter(Boolean);

  return (
    <section aria-live="polite" className="stack">
      <div className="card padded ai-result">
        <h2 className="small">{t("search.askedTitle")}</h2>
        <AiLabel />
        <p className="secondary small">{filters.join(" · ")}</p>
      </div>
      {items.length ? (
        <ItemList items={items} />
      ) : (
        <p className="note">{t("search.noMatch")}</p>
      )}
      <Button onClick={onClose} type="button" variant="quiet">
        {t("search.close")}
      </Button>
    </section>
  );
};

export const AskButton = ({
  onAsk,
  pending,
}: {
  onAsk: () => void;
  pending: boolean;
}) => {
  const { t } = useI18n();
  return (
    <button
      className="text-link plain press"
      disabled={pending}
      onClick={onAsk}
      type="button"
    >
      <Sparkles aria-hidden size={16} />
      {pending ? t("search.asking") : t("search.ask")}
    </button>
  );
};
