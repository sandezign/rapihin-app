/**
 * True only in builds made with `--mode demo` (D-48): visitors try sample data
 * without an account, and photos, Google sign-in and Claude are left out.
 * The condition is a build-time constant, so other builds drop the demo code.
 */
export const IS_DEMO = import.meta.env.MODE === "demo";
