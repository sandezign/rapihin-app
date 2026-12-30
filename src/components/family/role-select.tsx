import { useRouter } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/provider";
import type { MemberRole } from "@/lib/roles";
import { MEMBER_ROLES } from "@/lib/roles";
import { setMemberRole } from "@/server/family/functions";

/** FM-03 for Admins. The server checks the role again inside the write. */
export const RoleSelect = ({
  memberId,
  name,
  role,
}: {
  memberId: string;
  name: string;
  role: MemberRole;
}) => {
  const { t } = useI18n();
  const id = useId();
  const router = useRouter();
  const showToast = useToast();
  const [pending, setPending] = useState(false);

  const change = async (next: MemberRole) => {
    setPending(true);
    const result = await setMemberRole({
      data: { memberId, role: next },
    }).catch(() => null);
    showToast(
      t(
        result?.ok
          ? "members.roleSaved"
          : `error.${result?.code ?? "unexpected"}`
      )
    );
    await router.invalidate();
    setPending(false);
  };

  return (
    <>
      <label className="visually-hidden" htmlFor={id}>
        {t("members.roleFor", { name })}
      </label>
      <select
        className="chip"
        disabled={pending}
        id={id}
        onChange={(event) => change(event.target.value as MemberRole)}
        value={role}
      >
        {MEMBER_ROLES.map((option) => (
          <option key={option} value={option}>
            {t(`role.${option}`)}
          </option>
        ))}
      </select>
    </>
  );
};
