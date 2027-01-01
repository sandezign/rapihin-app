import { Archive, Check, ChevronRight, Heart, Wrench } from "lucide-react";
import { useId, useState } from "react";
import { useI18n } from "@/i18n/provider";
import type { DecisionChoice } from "@/lib/declutter";
import { addDays, DECISION_CHOICES, isRelease } from "@/lib/declutter";
import type { OwnerType } from "@/lib/inventory";
import { useToday } from "@/lib/use-format-date";

const REVIEW_DAYS_MAX = 730;
export const REVIEW_DAYS_DEFAULT = 30;

/** Keep, follow up or let go first; the exact decision second. */
const PATHS = [
  {
    path: "follow",
    Icon: Wrench,
    choices: DECISION_CHOICES.filter(
      (choice) => choice !== "keep" && !isRelease(choice)
    ),
  },
  {
    path: "release",
    Icon: Archive,
    choices: DECISION_CHOICES.filter(isRelease),
  },
] as const;
type Path = (typeof PATHS)[number]["path"];

const pathOf = (decision?: DecisionChoice): Path | undefined =>
  PATHS.find(({ choices }) => decision && choices.includes(decision))?.path;

/** DC-05. The choice and, for "review later", its date. */
export const DecisionFields = ({
  decision,
  onDecision,
  onReviewOn,
  ownerType,
  reviewOn,
}: {
  decision: DecisionChoice | undefined;
  onDecision: (decision: DecisionChoice | undefined) => void;
  onReviewOn: (date: string) => void;
  ownerType: OwnerType;
  reviewOn: string;
}) => {
  const { t } = useI18n();
  const today = useToday();
  const name = useId();
  const dateId = useId();
  const [opened, setOpened] = useState<Path | null>(null);
  // A decision, also one the assistant suggested, opens its own path.
  const open = decision ? pathOf(decision) : opened;

  const radio = (choice: DecisionChoice) => ({
    checked: choice === decision,
    name,
    onChange: () => {
      setOpened(pathOf(choice) ?? null);
      onDecision(choice);
    },
  });

  return (
    <fieldset aria-label={t("decision.title")} className="paths">
      <label className={`path ${decision === "keep" ? "on" : ""}`}>
        <input {...radio("keep")} type="radio" />
        <span className="path-header">
          <Heart aria-hidden size={20} />
          <span className="row-text">
            <span className="row-title">{t("decision.keep")}</span>
            <span className="secondary small">{t("decision.keepBody")}</span>
          </span>
          {decision === "keep" ? <Check aria-hidden size={18} /> : null}
        </span>
      </label>
      {PATHS.map(({ choices, Icon, path }) => {
        const isOpen = open === path;
        return (
          <div className={`path ${isOpen ? "on" : ""}`} key={path}>
            <button
              aria-expanded={isOpen}
              className="path-header"
              onClick={() => {
                setOpened(isOpen ? null : path);
                onDecision(undefined);
              }}
              type="button"
            >
              <Icon aria-hidden size={20} />
              <span className="row-text">
                <span className="row-title">{t(`decision.path.${path}`)}</span>
                {isOpen ? null : (
                  <span className="secondary small">
                    {t(`decision.path.${path}Body`)}
                  </span>
                )}
              </span>
              <ChevronRight aria-hidden className="path-arrow" size={18} />
            </button>
            {isOpen ? (
              <div className="path-choices enter">
                {choices.map((choice) => (
                  <label className="chip" key={choice}>
                    <input {...radio(choice)} type="radio" />
                    {t(`decision.${choice}`)}
                  </label>
                ))}
              </div>
            ) : null}
            {isOpen && decision === "review_later" ? (
              <div className="field path-note">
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
            {isOpen && decision && isRelease(decision) ? (
              <p className="secondary small path-note">
                {t(
                  ownerType === "shared"
                    ? "decision.sharedNote"
                    : "decision.personalNote"
                )}
              </p>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
};
