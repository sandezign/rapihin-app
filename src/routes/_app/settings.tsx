import { createFileRoute, useRouter } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";
import { LanguageSwitch } from "@/components/language-switch";
import { Dialog } from "@/components/ui/dialog";
import { TextInput } from "@/components/ui/text-input";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { authClient } from "@/lib/auth-client";
import { can } from "@/lib/roles";
import { getMembers, renameFamilySpace } from "@/server/functions";

const RenameDialog = ({ onClose }: { onClose: () => void }) => {
  const { t } = useI18n();
  const router = useRouter();
  const { workspace } = Route.useRouteContext();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey>();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) {
      setError("family.nameRequired");
      return;
    }
    setPending(true);
    try {
      const result = await renameFamilySpace({
        data: { name, expectedVersion: workspace.version },
      });
      await router.invalidate();
      if (result.ok) {
        onClose();
        return;
      }
      setError(`error.${result.code}`);
    } catch {
      setError("error.unexpected");
    }
    setPending(false);
  };

  return (
    <Dialog
      closeLabel={t("common.close")}
      footer={
        <>
          <button
            className="button quiet compact press"
            onClick={onClose}
            type="button"
          >
            {t("common.cancel")}
          </button>
          <button
            className="button compact press"
            disabled={pending}
            form="rename-family"
            type="submit"
          >
            {t(pending ? "common.saving" : "common.save")}
          </button>
        </>
      }
      onOpenChange={onClose}
      open
      title={t("family.rename")}
    >
      <form id="rename-family" noValidate onSubmit={submit}>
        <TextInput
          autoComplete="off"
          defaultValue={workspace.name}
          error={error && t(error)}
          label={t("family.name")}
          maxLength={60}
          name="name"
          required
        />
      </form>
    </Dialog>
  );
};

/** ST-01 Preferences and FM-01 Family Space */
const SettingsPage = () => {
  const { locale, t } = useI18n();
  const { user, workspace } = Route.useRouteContext();
  const members = Route.useLoaderData();
  const [renaming, setRenaming] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const formatDate = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  });

  const signOut = async () => {
    const result = await authClient.signOut().catch(() => ({ error: true }));
    if (result.error) {
      setSignOutFailed(true);
      return;
    }
    // A full reload drops every household record held in memory.
    window.location.assign("/");
  };

  return (
    <>
      <h1>{t("nav.settings")}</h1>

      <section className="stack">
        <h2>{t("family.space")}</h2>
        <div className="card row">
          <span className="row-text">
            <span className="row-title">{workspace.name}</span>
            <span className="secondary small">
              {t(`role.${workspace.role}`)}
            </span>
          </span>
          {can(workspace.role, "household.update") ? (
            <button
              className="button quiet compact press"
              onClick={() => setRenaming(true)}
              type="button"
            >
              {t("family.rename")}
            </button>
          ) : null}
        </div>
      </section>

      <section className="stack">
        <h2>{t("family.members")}</h2>
        <ul className="card list">
          {members.map((member) => (
            <li className="row" key={member.id}>
              <span aria-hidden className="tile round">
                {member.name.charAt(0).toUpperCase()}
              </span>
              <span className="row-text">
                <span className="row-title">
                  {member.name}
                  {member.isYou ? ` (${t("common.you")})` : ""}
                </span>
                <span className="secondary small">
                  {t("family.joined", {
                    date: formatDate.format(member.joinedAt),
                  })}
                </span>
              </span>
              <span className="badge">{t(`role.${member.role}`)}</span>
            </li>
          ))}
        </ul>
        <p className="note">{t("family.privacy")}</p>
      </section>

      <section className="stack">
        <h2>{t("language.label")}</h2>
        <LanguageSwitch />
        <p className="secondary small">{t("language.note")}</p>
      </section>

      <section className="stack">
        <h2>{t("settings.account")}</h2>
        <div className="card row">
          <span className="row-text">
            <span className="row-title">{user.name}</span>
            <span className="secondary small">{user.email}</span>
          </span>
        </div>
        <button
          className="button quiet danger press"
          onClick={signOut}
          type="button"
        >
          <LogOut aria-hidden size={18} />
          {t("settings.signOut")}
        </button>
        {signOutFailed ? (
          <p className="field-error" role="alert">
            {t("error.unexpected")}
          </p>
        ) : null}
      </section>

      {renaming ? <RenameDialog onClose={() => setRenaming(false)} /> : null}
    </>
  );
};

export const Route = createFileRoute("/_app/settings")({
  loader: async () => {
    const result = await getMembers();
    if (!result.ok) {
      throw new Error(result.code);
    }
    return result.data;
  },
  component: SettingsPage,
});
