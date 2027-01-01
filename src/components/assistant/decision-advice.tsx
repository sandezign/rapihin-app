import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { DecisionAdvice as Advice } from "@/lib/assistant";
import type { DecisionChoice } from "@/lib/declutter";
import { addDays } from "@/lib/declutter";
import { useAsk } from "@/lib/use-ask";
import { useToday } from "@/lib/use-format-date";
import { askForAdvice } from "@/server/assistant/functions";
import { AiLabel } from "./ai-label";

/**
 * AI-04 and AI-05. Claude suggests a decision; "Use this choice" only selects it,
 * so the person still saves it with the usual button.
 */
export const DecisionAdvice = ({
  itemId,
  onUse,
}: {
  itemId: string;
  onUse: (decision: DecisionChoice, reviewOn: string | null) => void;
}) => {
  const { locale, t } = useI18n();
  const today = useToday();
  const { ask, error, pending } = useAsk();
  const [advice, setAdvice] = useState<Advice | null>(null);

  if (!advice) {
    return (
      <div>
        <button
          className="text-link plain press"
          disabled={pending}
          onClick={async () =>
            setAdvice(
              await ask(() => askForAdvice({ data: { itemId, locale } }))
            )
          }
          type="button"
        >
          <Sparkles aria-hidden size={16} />
          {pending ? t("advice.asking") : t("advice.ask")}
        </button>
        {error ? (
          <p className="field-error" role="alert">
            {t(error)}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <section aria-live="polite" className="card padded ai-result">
      <AiLabel>{t("advice.note")}</AiLabel>
      <h3>
        {t("advice.title", { decision: t(`decision.${advice.decision}`) })}
      </h3>
      <ul className="small">
        {advice.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      {advice.questions.length ? (
        <>
          <p className="secondary small">{t("advice.questions")}</p>
          <ul className="small">
            {advice.questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </>
      ) : null}
      <Button
        compact
        onClick={() =>
          onUse(
            advice.decision,
            advice.reviewInDays ? addDays(today, advice.reviewInDays) : null
          )
        }
        type="button"
      >
        {t("advice.use")}
      </Button>
    </section>
  );
};
