import { useRouter } from "@tanstack/react-router";
import { Copy, Share2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { MemberRole } from "@/lib/roles";
import { invitableRoles } from "@/lib/roles";
import { useFormatDate } from "@/lib/use-format-date";
import { cancelInvitation, inviteMember } from "@/server/family/functions";
import type { InvitationSummary } from "@/server/family/service";

const HINTS: Partial<Record<MemberRole, MessageKey>> = {
  co_admin: "invite.roleHint.co_admin",
  member: "invite.roleHint.member",
  limited: "invite.roleHint.limited",
};

/**
 * FM-02. The person sends the link themselves; Rapihin sends no email or
 * message (D-10). The link is shown once, because only its hash is stored.
 */
export const InviteCard = ({
  invitations,
  role,
}: {
  invitations: InvitationSummary[];
  role: MemberRole;
}) => {
  const { t } = useI18n();
  const router = useRouter();
  const showToast = useToast();
  const formatDate = useFormatDate();
  const roles = invitableRoles(role);
  const [chosen, setChosen] = useState<MemberRole>("member");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey>();
  const [created, setCreated] = useState<{
    expiresAt: number;
    link: string;
  } | null>(null);

  const create = async () => {
    setPending(true);
    setError(undefined);
    try {
      const result = await inviteMember({ data: { role: chosen } });
      if (result.ok) {
        setCreated({
          expiresAt: result.data.expiresAt,
          link: `${window.location.origin}/join/${result.data.token}`,
        });
        await router.invalidate();
      } else {
        setError(`error.${result.code}`);
      }
    } catch {
      setError("error.unexpected");
    }
    setPending(false);
  };

  const copy = async (link: string) => {
    await navigator.clipboard?.writeText(link).catch(() => undefined);
    showToast(t("invite.copied"));
  };

  const share = (link: string) =>
    navigator
      .share({ title: "Rapihin", text: t("invite.shareText"), url: link })
      .catch(() => undefined);

  const revoke = async (id: string) => {
    const result = await cancelInvitation({ data: { id } }).catch(() => null);
    showToast(t(result?.ok ? "invite.revoked" : "error.unexpected"));
    await router.invalidate();
  };

  return (
    <section className="stack">
      <h2>{t("invite.title")}</h2>
      <div className="card padded stack">
        <p className="secondary small">{t("invite.body")}</p>
        <ChoiceChips
          label={t("invite.role")}
          onChange={setChosen}
          options={roles.map((value) => ({
            value,
            label: t(`role.${value}`),
          }))}
          value={chosen}
        />
        <p className="secondary small">
          {t(HINTS[chosen] ?? "invite.roleHint.member")}
        </p>
        <button
          className="button press"
          disabled={pending}
          onClick={create}
          type="button"
        >
          {t(pending ? "invite.creating" : "invite.create")}
        </button>
        {error ? (
          <p className="note error" role="alert">
            {t(error)}
          </p>
        ) : null}
        {created ? (
          <div className="stack" role="status">
            <p className="small">
              <strong>{t("invite.ready")}</strong>
            </p>
            <label className="field">
              <span>{t("invite.link")}</span>
              <input readOnly value={created.link} />
            </label>
            <p className="secondary small">
              {t("invite.expires", { date: formatDate(created.expiresAt) })}
            </p>
            <div className="draft-actions">
              <button
                className="button quiet compact press"
                onClick={() => copy(created.link)}
                type="button"
              >
                <Copy aria-hidden size={16} />
                {t("invite.copy")}
              </button>
              {typeof navigator !== "undefined" && "share" in navigator ? (
                <button
                  className="button quiet compact press"
                  onClick={() => share(created.link)}
                  type="button"
                >
                  <Share2 aria-hidden size={16} />
                  {t("invite.share")}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      {invitations.length ? (
        <>
          <h3>{t("invite.pending")}</h3>
          <ul className="card list">
            {invitations.map((invitation) => (
              <li className="row" key={invitation.id}>
                <span className="row-text">
                  <span className="row-title">
                    {t("invite.pendingRow", {
                      role: t(`role.${invitation.role}`),
                      name: invitation.invitedBy,
                    })}
                  </span>
                  <span className="secondary small">
                    {t("invite.expires", {
                      date: formatDate(invitation.expiresAt),
                    })}
                  </span>
                </span>
                <button
                  className="button quiet compact press"
                  onClick={() => revoke(invitation.id)}
                  type="button"
                >
                  {t("invite.revoke")}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
};
