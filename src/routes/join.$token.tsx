import {
  createFileRoute,
  Link,
  useHydrated,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { CircleAlert, Users } from "lucide-react";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { fetchInvitation, joinFamily } from "@/server/family/functions";

/** ON-01 by invitation (FM-02). The link works once and only for 7 days. */
const Join = () => {
  const { t } = useI18n();
  const router = useRouter();
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const { token } = Route.useParams();
  const { user, workspace } = Route.useRouteContext();
  const preview = Route.useLoaderData();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey>();

  if (!preview.ok) {
    return (
      <main className="focused-page enter">
        <div className="stack">
          <span className="tile">
            <CircleAlert aria-hidden size={28} />
          </span>
          <h1>{t("join.invalidTitle")}</h1>
          <p className="lead">{t("error.invitation_invalid")}</p>
        </div>
        <Link className={buttonClass({ variant: "quiet" })} to="/">
          {t("common.back")}
        </Link>
      </main>
    );
  }

  const { householdName, invitedBy, role } = preview.data;

  const accept = async () => {
    setPending(true);
    setError(undefined);
    try {
      const result = await joinFamily({ data: { token } });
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

  let action = (
    <Link
      className={buttonClass()}
      search={{ next: `/join/${token}` }}
      to="/auth"
    >
      {t("join.signIn")}
    </Link>
  );
  if (user && workspace) {
    action = (
      <div className="stack">
        <div className="note">
          <span>
            <strong>{t("join.alreadyTitle")}</strong>
            <br />
            {t("join.alreadyBody")}
          </span>
        </div>
        <Link className={buttonClass({ variant: "quiet" })} to="/home">
          {t("join.goHome")}
        </Link>
      </div>
    );
  } else if (user) {
    action = (
      <div className="stack">
        <p className="secondary small">
          {t("join.signedInAs", { name: user.name })}
        </p>
        <Button disabled={pending || !hydrated} onClick={accept} type="button">
          {t(pending ? "join.joining" : "join.accept")}
        </Button>
      </div>
    );
  }

  return (
    <main className="focused-page enter">
      <div className="stack">
        <span className="tile">
          <Users aria-hidden size={28} />
        </span>
        <h1>{t("join.title", { household: householdName })}</h1>
        <p className="lead">
          {t("join.body", { name: invitedBy, role: t(`role.${role}`) })}
        </p>
        <p className="secondary small">{t("join.privacy")}</p>
      </div>
      {error ? (
        <p className="note error" role="alert">
          {t(error)}
        </p>
      ) : null}
      {action}
    </main>
  );
};

export const Route = createFileRoute("/join/$token")({
  loader: ({ params }) => fetchInvitation({ data: { token: params.token } }),
  component: Join,
});
