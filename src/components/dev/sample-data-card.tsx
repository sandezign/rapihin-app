import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import { useSave } from "@/lib/use-save";
import { clearSampleData, loadSampleData } from "@/server/samples/functions";

/**
 * Local development only (D-47): fills the Family Space with sample rooms and
 * items for trying the app, and takes them out again.
 */
export const SampleDataCard = () => {
  const { t } = useI18n();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const [loaded, setLoaded] = useState(false);

  const load = async () => {
    const result = await save(() => loadSampleData());
    if (result) {
      setLoaded(true);
      showToast(
        result.data.added
          ? t("sample.added", { count: result.data.added })
          : t("sample.already")
      );
    }
  };

  const clear = async () => {
    if (await save(() => clearSampleData())) {
      setLoaded(false);
      showToast(t("sample.removed"));
    }
  };

  return (
    <section className="stack">
      <h2>{t("sample.title")}</h2>
      <p className="secondary small">{t("sample.body")}</p>
      <div className="row-actions">
        <button
          className="button quiet compact press"
          disabled={pending}
          onClick={clear}
          type="button"
        >
          {t("sample.remove")}
        </button>
        <button
          className="button compact press"
          disabled={pending}
          onClick={load}
          type="button"
        >
          {t("sample.add")}
        </button>
      </div>
      {loaded ? (
        <Link className="text-link press" to="/items">
          {t("sample.open")}
        </Link>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </section>
  );
};
