/** Household roles (PT-02, SEC-001). Codes are stored; labels are translated. */
export const MEMBER_ROLES = ["admin", "co_admin", "member", "limited"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export type HouseholdAction =
  | "household.update"
  | "inventory.edit"
  | "members.changeRole"
  | "members.invite"
  | "release.approve";

/**
 * Household-level permissions. A role never grants access to another member's
 * private belongings: that is an ownership check, not a role check.
 */
const ALLOWED_ROLES: Record<HouseholdAction, readonly MemberRole[]> = {
  "household.update": ["admin", "co_admin"],
  // Items and places. Limited members can only look at shared items.
  "inventory.edit": ["admin", "co_admin", "member"],
  "members.changeRole": ["admin"],
  // FM-02. Co-Admins may invite, but only to roles below their own.
  "members.invite": ["admin", "co_admin"],
  // FM-06. Approving a shared release, never one's own request.
  "release.approve": ["admin", "co_admin"],
};

/** The roles an inviter may hand out. Nobody invites a new Admin (D-15). */
export const invitableRoles = (role: MemberRole): readonly MemberRole[] => {
  if (role === "admin") {
    return ["co_admin", "member", "limited"];
  }
  return role === "co_admin" ? ["member", "limited"] : [];
};

export const can = (role: MemberRole, action: HouseholdAction): boolean =>
  ALLOWED_ROLES[action].includes(role);
