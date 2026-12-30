import { useId } from "react";
import { useI18n } from "@/i18n/provider";
import type { DecisionChoice } from "@/lib/declutter";
import { addDays, DECISION_CHOICES, isRelease } from "@/lib/declutter";
import type { OwnerType } from "@/lib/inventory";
import { useToday } from "@/lib/use-format-date";

const REVIEW_DAYS_MAX = 730;
export const REVIEW_DAYS_DEFAULT = 30;

/** DC-05. The choice and, for "review later", its date. */
export const DecisionFields = ({
  decision,
  onDecision,
  onReviewOn,
  ownerType,
  reviewOn,
}: {
  decision: DecisionChoice | undefined;
  onDecision: (decision: DecisionChoice) => void;
  onReviewOn: (date: string) => void;
  ownerType: OwnerType;
  reviewOn: string;
}) => {
  const { t } = useI18n();
  const today = useToday();
  const name = useId();
  const dateId = useId();
  return (
    <>
      <fieldset aria-label={t("decision.title")} className="decisions">
        {DECISION_CHOICES.map((choice) => (
          <label className="chip" key={choice}>
            <input
              checked={choice === decision}
              name={name}
              onChange={() => onDecision(choice)}
              type="radio"
            />
            {t(`decision.${choice}`)}
          </label>
        ))}
      </fieldset>
      {decision === "review_later" ? (
        <div className="field">
          <label htmlFor={dateId}>{t("decision.reviewOn")}</label>
          <input
            id={dateId}
            max={addDays(today, REVIEW_DAYS_MAX)}
            min={addDays(today, 1)}
            onChange={(event) => onReviewOn(event.target.value)}
            type="date"
            value={reviewOn}
          />
        </div>
      ) : null}
      {decision && isRelease(decision) ? (
        <p className="note">
          {t(
            ownerType === "shared"
              ? "decision.sharedNote"
              : "decision.personalNote"
          )}
        </p>
      ) : null}
    </>
  );
};
