import { Sparkles } from "lucide-react";
import type { RefObject } from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { CategorySuggestion as Suggestion } from "@/lib/assistant";
import type { Category } from "@/lib/inventory";
import { useAsk } from "@/lib/use-ask";
import { askForCategory } from "@/server/assistant/functions";
import { AiLabel } from "./ai-label";

/** IV-04. Suggests a category from the name and notes; the person picks it. */
export const CategorySuggestion = ({
  form,
  onUse,
}: {
  form: RefObject<HTMLFormElement | null>;
  onUse: (category: Category) => void;
}) => {
  const { locale, t } = useI18n();
  const { ask, error, pending, setError } = useAsk();
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);

  const suggest = async () => {
    const data = form.current ? new FormData(form.current) : null;
    const name = String(data?.get("name") ?? "").trim();
    if (!name) {
      setError("item.nameRequired");
      return;
    }
    const notes = String(data?.get("notes") ?? "").trim();
    setSuggestion(
      await ask(() => askForCategory({ data: { locale, name, notes } }))
    );
  };

  return (
    <div className="stack tight">
      {suggestion ? (
        <div className="card padded ai-result">
          <AiLabel />
          <p>
            <strong>
              {t("category.suggested", {
                category: t(`category.${suggestion.category}`),
              })}
            </strong>
            <br />
            <span className="secondary small">{suggestion.reason}</span>
          </p>
          <Button
            compact
            onClick={() => {
              onUse(suggestion.category);
              setSuggestion(null);
            }}
            type="button"
          >
            {t("category.use")}
          </Button>
        </div>
      ) : (
        <button
          className="text-link plain press"
          disabled={pending}
          onClick={suggest}
          type="button"
        >
          <Sparkles aria-hidden size={16} />
          {pending ? t("category.suggesting") : t("category.suggest")}
        </button>
      )}
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
};
