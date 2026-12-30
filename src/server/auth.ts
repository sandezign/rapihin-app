import { env } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createDb } from "@/db/client";
import { account, rateLimit, session, user, verification } from "@/db/schema";

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      }
    : null;

export const isGoogleConfigured = google !== null;

export const createAuth = (request: Request) =>
  betterAuth({
    appName: "Rapihin",
    baseURL: new URL(request.url).origin,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(createDb(env.DB), {
      provider: "sqlite",
      schema: { user, session, account, verification, rateLimit },
    }),
    socialProviders: google ? { google } : {},
    // Local development and tests only. The flag is false in every build that
    // `cf build` produces, so deployed environments accept Google alone.
    emailAndPassword: { enabled: import.meta.env.DEV },
    user: {
      additionalFields: {
        preferredLocale: { type: "string", required: false, input: false },
      },
    },
    rateLimit: { enabled: !import.meta.env.DEV, storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
  });
