import { useRouter } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { savePreferenceSettings } from "@/server/family/functions";
import type { Preferences, ReviewInterval } from "@/server/reminders/service";

const INTERVALS: { label: MessageKey; value: ReviewInterval | null }[] = [
  { value: null, label: "notifications.off" },
  { value: 7, label: "notifications.weekly" },
  { value: 30, label: "notifications.monthly" },
  { value: 90, label: "notifications.quarterly" },
];

type Toggle = "remindApprovals" | "remindDue" | "suggestions";
const TOGGLES: { key: Toggle; label: MessageKey }[] = [
  { key: "remindDue", label: "notifications.due" },
  { key: "remindApprovals", label: "notifications.approvals" },
  { key: "suggestions", label: "notifications.suggestions" },
];

/** AI-09. In-app reminders only (D-10); each member sets their own. */
export const ReminderSettings = ({
  preferences,
}: {
  preferences: Preferences;
}) => {
  const { t } = useI18n();
  const router = useRouter();
  const showToast = useToast();
  const intervalId = useId();
  const [draft, setDraft] = useState(preferences);
  const [pending, setPending] = useState(false);

  const save = async (next: Preferences) => {
    setDraft(next);
    setPending(true);
    const { version, ...fields } = next;
    const result = await savePreferenceSettings({
      data: { ...fields, expectedVersion: preferences.version },
    }).catch(() => null);
    showToast(
      t(
        result?.ok
          ? "notifications.saved"
          : `error.${result?.code ?? "unexpected"}`
      )
    );
    await router.invalidate();
    setPending(false);
  };

  return (
    <section className="stack">
      <h2>{t("notifications.title")}</h2>
      <div className="card padded stack">
        <p className="secondary small">{t("notifications.body")}</p>
        {TOGGLES.map(({ key, label }) => (
          <label className="toggle-row" key={key}>
            <span>{t(label)}</span>
            <input
              checked={draft[key]}
              disabled={pending}
              onChange={(event) =>
                save({ ...draft, [key]: event.target.checked })
              }
              type="checkbox"
            />
          </label>
        ))}
        <div className="field">
          <label htmlFor={intervalId}>{t("notifications.checkup")}</label>
          <select
            disabled={pending}
            id={intervalId}
            onChange={(event) =>
              save({
                ...draft,
                reviewEveryDays: event.target.value
                  ? (Number(event.target.value) as ReviewInterval)
                  : null,
              })
            }
            value={draft.reviewEveryDays ?? ""}
          >
            {INTERVALS.map((option) => (
              <option key={option.label} value={option.value ?? ""}>
                {t(option.label)}
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
};
