import { Link, useRouter } from "@tanstack/react-router";
import { CalendarCheck, Lightbulb } from "lucide-react";
import { useState } from "react";
import { SimulatedBadge } from "@/components/assistant/simulated-badge";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import { useFormatDate } from "@/lib/use-format-date";
import { completeReview } from "@/server/family/functions";
import type { Reminders, Suggestion } from "@/server/reminders/service";

const SuggestionRow = ({ suggestion }: { suggestion: Suggestion }) => {
  const { t } = useI18n();
  if (suggestion.kind === "category_waiting") {
    return (
      <li>
        <Link className="row" to="/declutter">
          <span className="row-title">
            {t("reminders.suggestion.category_waiting", {
              category: t(`category.${suggestion.category}`),
              count: suggestion.count,
            })}
          </span>
        </Link>
      </li>
    );
  }
  return (
    <li>
      <Link
        className="row"
        search={suggestion.kind === "no_location" ? { place: "none" } : {}}
        to="/items"
      >
        <span className="row-title">
          {t(`reminders.suggestion.${suggestion.kind}`, {
            count: suggestion.count,
          })}
        </span>
      </Link>
    </li>
  );
};

/** RT-03 and AI-07, in the app only (D-10). */
export const RemindersCard = ({ reminders }: { reminders: Reminders }) => {
  const { t } = useI18n();
  const router = useRouter();
  const showToast = useToast();
  const formatDate = useFormatDate();
  const [pending, setPending] = useState(false);
  const { review, suggestions } = reminders;

  const done = async () => {
    setPending(true);
    const result = await completeReview().catch(() => null);
    showToast(t(result?.ok ? "reminders.checkupSaved" : "error.unexpected"));
    await router.invalidate();
    setPending(false);
  };

  if (!(review?.due || suggestions.length)) {
    return review ? (
      <p className="secondary small">
        {t("reminders.checkupNext", { date: formatDate(review.nextAt) })}
      </p>
    ) : null;
  }

  return (
    <section className="stack">
      <h2>{t("reminders.title")}</h2>
      {review?.due ? (
        <div className="card padded stack">
          <p className="suggestion">
            <CalendarCheck aria-hidden size={20} />
            <strong>{t("reminders.checkupDue")}</strong>
          </p>
          <p className="secondary small">{t("reminders.checkupBody")}</p>
          <Button
            compact
            disabled={pending}
            onClick={done}
            type="button"
            variant="quiet"
          >
            {t("reminders.checkupDone")}
          </Button>
        </div>
      ) : null}
      {suggestions.length ? (
        <>
          <p className="suggestion small">
            <Lightbulb aria-hidden size={16} />
            {t("reminders.suggested")}
            <SimulatedBadge />
          </p>
          <ul className="card list">
            {suggestions.map((suggestion) => (
              <SuggestionRow key={suggestion.kind} suggestion={suggestion} />
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
};
