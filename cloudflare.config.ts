import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/server.ts" with { type: "cf-worker" };

/** Fixed ID for the local simulation only. It is not a real database. */
const LOCAL_DATABASE_ID = "00000000-0000-4000-8000-000000000001";

const ENVIRONMENTS = {
  production: { suffix: "", databaseId: undefined },
  staging: { suffix: "-staging", databaseId: undefined },
  demo: { suffix: "-demo", databaseId: undefined },
  development: { suffix: "-dev", databaseId: LOCAL_DATABASE_ID },
} as const;

export default defineConfig(({ mode }) => {
  const environment =
    mode === "production" || mode === "staging" || mode === "demo"
      ? mode
      : "development";
  const { suffix, databaseId } = ENVIRONMENTS[environment];

  // The demo has no photos, Google sign-in or Claude (D-48).
  const accountServices = {
    PHOTOS: bindings.r2({ name: `rapihin-photos${suffix}` }),
    GOOGLE_CLIENT_ID: bindings.secret(),
    GOOGLE_CLIENT_SECRET: bindings.secret(),
    // Claude API key for the assistant (Phase 4). Without it the assistant gives sample answers.
    ANTHROPIC_API_KEY: bindings.secret(),
  };

  return {
    worker: {
      name: `rapihin-app${suffix}`,
      entrypoint,
      compatibilityDate: "2026-08-22",
      compatibilityFlags: ["nodejs_compat"],
      env: {
        APP_ENV: bindings.text(environment),
        DB: bindings.d1({ name: `rapihin${suffix}`, id: databaseId }),
        BETTER_AUTH_SECRET: bindings.secret(),
        // Typed as always present, because every other environment has them.
        ...(environment === "demo"
          ? ({} as typeof accountServices)
          : accountServices),
      },
    },
  };
});
