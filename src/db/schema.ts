import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { MEMBER_ROLES } from "../lib/roles.ts";

const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });

/* Identity. Table shapes for user, session, account and verification follow Better Auth. */

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull(),
  image: text("image"),
  preferredLocale: text("preferred_locale", { enum: ["id", "en"] }),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_idx").on(table.userId)]
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [
    index("account_user_idx").on(table.userId),
    uniqueIndex("account_provider_idx").on(table.providerId, table.accountId),
  ]
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);

export const rateLimit = sqliteTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: integer("last_request").notNull(),
});

/* Households (FM-01, FM-03). Every household-owned table carries household_id. */

export const households = sqliteTable(
  "households",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    timezone: text("timezone").notNull().default("Asia/Jakarta"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    /** Client request ID, so a repeated submit cannot create a second household (BR-18). */
    creationRequestId: text("creation_request_id").notNull(),
    /** Optimistic concurrency (BR-10). */
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("households_creation_request_idx").on(
      table.createdBy,
      table.creationRequestId
    ),
    check("households_name_check", sql`length(trim(${table.name})) > 0`),
  ]
);

export const householdMembers = sqliteTable(
  "household_members",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    role: text("role", { enum: MEMBER_ROLES }).notNull(),
    status: text("status", { enum: ["active", "removed"] }).notNull(),
    joinedAt: timestamp("joined_at").notNull(),
  },
  (table) => [
    uniqueIndex("household_members_active_idx")
      .on(table.householdId, table.userId)
      .where(sql`status = 'active'`),
    // Target for composite foreign keys, so later tables cannot reference
    // a member of another household (BR-13).
    uniqueIndex("household_members_scope_idx").on(table.householdId, table.id),
    index("household_members_user_idx").on(table.userId, table.status),
    check(
      "household_members_role_check",
      sql`${table.role} in ('admin', 'co_admin', 'member', 'limited')`
    ),
    check(
      "household_members_status_check",
      sql`${table.status} in ('active', 'removed')`
    ),
  ]
);

/** Append-only. Metadata must stay minimal and free of names or photos (SEC-001). */
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id),
    actorMemberId: text("actor_member_id").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    eventType: text("event_type").notNull(),
    metadata: text("metadata"),
    occurredAt: timestamp("occurred_at").notNull(),
  },
  (table) => [
    index("audit_logs_household_idx").on(table.householdId, table.occurredAt),
  ]
);
