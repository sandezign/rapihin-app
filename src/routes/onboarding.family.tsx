import {
  createFileRoute,
  redirect,
  useHydrated,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useRef, useState } from "react";
import { TextInput } from "@/components/ui/text-input";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { createFamilySpace } from "@/server/functions";

/** ON-01 Create family (FM-01). Joining by invitation is at /join/$token (FM-02). */
const CreateFamily = () => {
  const { t } = useI18n();
  const router = useRouter();
  const hydrated = useHydrated();
  const navigate = useNavigate();
  // One ID for the whole visit, so retries cannot create a second household.
  const requestId = useRef<string>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey>();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) {
      setError("family.nameRequired");
      return;
    }
    requestId.current ??= crypto.randomUUID();
    setPending(true);
    setError(undefined);
    try {
      const result = await createFamilySpace({
        data: { name, requestId: requestId.current },
      });
      if (result.ok) {
        await router.invalidate();
        await navigate({ to: "/home" });
        return;
      }
      setError(`error.${result.code}`);
    } catch {
      setError("error.unexpected");
    }
    setPending(false);
  };

  return (
    <main className="focused-page enter">
      <div className="stack">
        <h1>{t("family.title")}</h1>
        <p className="lead">{t("family.body")}</p>
      </div>
      <form className="stack" method="post" noValidate onSubmit={submit}>
        <TextInput
          autoComplete="off"
          error={error && t(error)}
          label={t("family.name")}
          maxLength={60}
          name="name"
          placeholder={t("family.namePlaceholder")}
          required
        />
        <button
          className="button press"
          disabled={pending || !hydrated}
          type="submit"
        >
          {t(pending ? "common.saving" : "family.create")}
        </button>
      </form>
      <p className="note">{t("family.haveInvite")}</p>
    </main>
  );
};

export const Route = createFileRoute("/onboarding/family")({
  beforeLoad: ({ context }) => {
    if (!context.user) {
      throw redirect({ to: "/auth" });
    }
    if (context.workspace) {
      throw redirect({ to: "/home" });
    }
  },
  component: CreateFamily,
});
