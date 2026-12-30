import { useHydrated } from "@tanstack/react-router";
import { useState } from "react";
import { useI18n } from "@/i18n/provider";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/unwrap";
import { createFamilySpace } from "@/server/functions";
import { loadSampleData } from "@/server/samples/functions";

/**
 * Demo builds only (D-48). Creates a throwaway account that nobody can sign in
 * to again, with its own Family Space full of sample items. Someone who came
 * from an invitation joins that Family Space instead.
 */
const TryDemo = ({ next }: { next?: string }) => {
  const { t } = useI18n();
  const hydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const prepare = async () => {
    const visitor = crypto.randomUUID();
    const account = await authClient.signUp.email({
      email: `${visitor}@demo.invalid`,
      name: t("demo.visitor"),
      password: crypto.randomUUID(),
    });
    if (account.error) {
      throw new Error("Could not create a demo account");
    }
    if (!next) {
      const name = t("demo.home");
      unwrap(await createFamilySpace({ data: { name, requestId: visitor } }));
      unwrap(await loadSampleData());
    }
  };

  const start = async () => {
    setPending(true);
    setFailed(false);
    try {
      await prepare();
      window.location.assign(next ?? "/home");
    } catch {
      setFailed(true);
      setPending(false);
    }
  };

  return (
    <div className="stack">
      <button
        className="button press"
        disabled={pending || !hydrated}
        onClick={start}
        type="button"
      >
        {t(pending ? "demo.preparing" : "demo.start")}
      </button>
      <p className="secondary small">{t("demo.note")}</p>
      {failed ? (
        <p className="field-error" role="alert">
          {t("error.unexpected")}
        </p>
      ) : null}
    </div>
  );
};

export default TryDemo;
