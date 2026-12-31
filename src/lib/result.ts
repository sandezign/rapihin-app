/** Expected failures. Codes are stable and map to `error.*` translation keys. */
export type ErrorCode =
  | "already_in_household"
  | "assistant_declined"
  | "assistant_limit"
  | "assistant_unavailable"
  | "forbidden"
  | "invitation_invalid"
  | "not_found"
  | "photo_invalid"
  | "photo_limit"
  | "quantity_limit"
  | "review_date_invalid"
  | "session_open"
  | "version_conflict";

export type Result<T> = { ok: true; data: T } | { ok: false; code: ErrorCode };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (code: ErrorCode): Result<never> => ({ ok: false, code });
