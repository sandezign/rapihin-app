/** Household roles (PT-02, SEC-001). Codes are stored; labels are translated. */
export const MEMBER_ROLES = ["admin", "co_admin", "member", "limited"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export type HouseholdAction = "household.update" | "members.changeRole";

/**
 * Household-level permissions. A role never grants access to another member's
 * private belongings: that is an ownership check, not a role check.
 */
const ALLOWED_ROLES: Record<HouseholdAction, readonly MemberRole[]> = {
  "household.update": ["admin", "co_admin"],
  "members.changeRole": ["admin"],
};

export const can = (role: MemberRole, action: HouseholdAction): boolean =>
  ALLOWED_ROLES[action].includes(role);
