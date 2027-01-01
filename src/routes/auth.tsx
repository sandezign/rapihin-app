import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft, CircleAlert } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import { authClient } from "@/lib/auth-client";

// Removed from production bundles: the condition is a build-time constant.
const DevSignIn = import.meta.env.DEV
  ? lazy(() => import("@/components/dev-sign-in"))
  : null;

// Written out here so that other builds drop the import too (D-48).
const TryDemo =
  import.meta.env.MODE === "demo"
    ? lazy(() => import("@/components/demo/try-demo"))
    : null;

/** AU-02 Login and registration */
const SignIn = () => {
  const { t } = useI18n();
  const { googleSignIn } = Route.useRouteContext();
  const { error, next } = Route.useSearch();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(error !== undefined);

  const continueWithGoogle = async () => {
    setPending(true);
    setFailed(false);
    const result = await authClient.signIn
      .social({
        provider: "google",
        callbackURL: next ?? "/home",
        errorCallbackURL: "/auth",
      })
      .catch(() => ({ error: true }));
    if (result.error) {
      setFailed(true);
      setPending(false);
    }
  };

  return (
    <main className="focused-page enter">
      <Link aria-label={t("common.back")} className="icon-button press" to="/">
        <ArrowLeft aria-hidden />
      </Link>
      <div className="stack">
        <h1>{t("auth.title")}</h1>
        <p className="lead">{t(TryDemo ? "demo.body" : "auth.body")}</p>
      </div>
      {failed ? (
        <p className="note error" role="alert">
          <CircleAlert aria-hidden size={18} />
          {t("auth.failed")}
        </p>
      ) : null}
      {TryDemo ? (
        <Suspense>
          <TryDemo next={next} />
        </Suspense>
      ) : (
        <div className="stack">
          <Button
            disabled={pending || !googleSignIn}
            onClick={continueWithGoogle}
            type="button"
          >
            {t("auth.google")}
          </Button>
          <p className="secondary small">
            {t(googleSignIn ? "auth.privacy" : "auth.googleMissing")}
          </p>
        </div>
      )}
      {DevSignIn ? (
        <Suspense>
          <DevSignIn next={next ?? "/home"} />
        </Suspense>
      ) : null}
    </main>
  );
};

/** Only an invitation link may be the place to return to, so this cannot send people elsewhere. */
const JOIN_PATH = /^\/join\/[\w-]{43}$/u;

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({
    error: z.string().optional().catch(undefined),
    next: z.string().regex(JOIN_PATH).optional().catch(undefined),
  }),
  beforeLoad: ({ context, search }) => {
    if (context.user) {
      throw redirect({ href: search.next ?? "/home" });
    }
  },
  component: SignIn,
});
