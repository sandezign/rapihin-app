import { createFileRoute } from "@tanstack/react-router";
import { Download, LogOut } from "lucide-react";
import { useState } from "react";
import { SampleDataCard } from "@/components/dev/sample-data-card";
import { InviteCard } from "@/components/family/invite-card";
import { ReminderSettings } from "@/components/family/reminder-settings";
import { RoleSelect } from "@/components/family/role-select";
import { LanguageSwitch } from "@/components/language-switch";
import { NameDialog } from "@/components/ui/name-dialog";
import { useI18n } from "@/i18n/provider";
import { authClient } from "@/lib/auth-client";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useFormatDate } from "@/lib/use-format-date";
import { fetchInvitations, fetchPreferences } from "@/server/family/functions";
import { getMembers, renameFamilySpace } from "@/server/functions";

/** ST-01 Preferences, FM-01 Family Space, FM-02 and FM-03 members, AI-09 reminders */
const SettingsPage = () => {
  const { t } = useI18n();
  const { user, workspace } = Route.useRouteContext();
  const { invitations, members, preferences } = Route.useLoaderData();
  const changesRoles = can(workspace.role, "members.changeRole");
  const [renaming, setRenaming] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const formatDate = useFormatDate();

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
                    date: formatDate(member.joinedAt),
                  })}
                </span>
              </span>
              {changesRoles && !member.isYou ? (
                <RoleSelect
                  memberId={member.id}
                  name={member.name}
                  role={member.role}
                />
              ) : (
                <span className="badge">{t(`role.${member.role}`)}</span>
              )}
            </li>
          ))}
        </ul>
        <p className="note">{t("family.privacy")}</p>
      </section>

      {invitations ? (
        <InviteCard invitations={invitations} role={workspace.role} />
      ) : null}

      <ReminderSettings key={preferences.version} preferences={preferences} />

      <section className="stack">
        <h2>{t("language.label")}</h2>
        <LanguageSwitch />
        <p className="secondary small">{t("language.note")}</p>
      </section>

      {import.meta.env.DEV && can(workspace.role, "inventory.edit") ? (
        <SampleDataCard />
      ) : null}

      <section className="stack">
        <h2>{t("backup.title")}</h2>
        <p className="secondary small">{t("backup.body")}</p>
        <a className="button quiet press" download href="/api/export">
          <Download aria-hidden size={18} />
          {t("backup.download")}
        </a>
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

      {renaming ? (
        <NameDialog
          initialName={workspace.name}
          label={t("family.name")}
          maxLength={60}
          onClose={() => setRenaming(false)}
          onSave={(name) =>
            renameFamilySpace({
              data: { name, expectedVersion: workspace.version },
            })
          }
          requiredMessage="family.nameRequired"
          title={t("family.rename")}
        />
      ) : null}
    </>
  );
};

export const Route = createFileRoute("/_app/settings")({
  loader: async ({ context }) => {
    const [members, invitations, preferences] = await Promise.all([
      getMembers(),
      can(context.workspace.role, "members.invite") ? fetchInvitations() : null,
      fetchPreferences(),
    ]);
    return {
      members: unwrap(members),
      invitations: invitations ? unwrap(invitations) : null,
      preferences: unwrap(preferences),
    };
  },
  component: SettingsPage,
});
