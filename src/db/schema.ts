import { sql } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { ASSISTANT_KINDS } from "../lib/assistant.ts";
import {
  AVAILABILITIES,
  CATEGORIES,
  CONDITIONS,
  DECISIONS,
  ITEM_EVENTS,
  LIFECYCLES,
  OWNER_TYPES,
  PLACE_TYPES,
} from "../lib/inventory.ts";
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

/* Spaces (SP-01, SP-03). A room, its storage and their sections share one table. */

export const places = sqliteTable(
  "places",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id),
    parentId: text("parent_id"),
    type: text("type", { enum: PLACE_TYPES }).notNull(),
    name: text("name").notNull(),
    /** The family's own order among siblings. Zero until arranged, then from 1. */
    position: integer("position").notNull().default(0),
    creationRequestId: text("creation_request_id").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("places_scope_idx").on(table.householdId, table.id),
    uniqueIndex("places_creation_request_idx").on(
      table.householdId,
      table.creationRequestId
    ),
    index("places_parent_idx").on(table.householdId, table.parentId),
    foreignKey({
      columns: [table.householdId, table.parentId],
      foreignColumns: [
        table.householdId as AnySQLiteColumn,
        table.id as AnySQLiteColumn,
      ],
      name: "places_parent_fk",
    }),
    check("places_name_check", sql`length(trim(${table.name})) > 0`),
    check(
      "places_type_check",
      sql`(${table.type} = 'room' and ${table.parentId} is null) or (${table.type} in ('storage', 'section') and ${table.parentId} is not null)`
    ),
  ]
);

/* Inventory. One authoritative row per item or group of equal items (BR-01). */

export const items = sqliteTable(
  "items",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id),
    name: text("name").notNull(),
    /** Lower-cased name. SQLite only lower-cases ASCII itself. */
    searchName: text("search_name").notNull(),
    category: text("category", { enum: CATEGORIES }).notNull(),
    ownerType: text("owner_type", { enum: OWNER_TYPES }).notNull(),
    ownerMemberId: text("owner_member_id"),
    placeId: text("place_id"),
    quantity: integer("quantity").notNull(),
    condition: text("condition", { enum: CONDITIONS }).notNull(),
    lifecycle: text("lifecycle", { enum: LIFECYCLES })
      .notNull()
      .default("active"),
    availability: text("availability", { enum: AVAILABILITIES })
      .notNull()
      .default("unknown"),
    decision: text("decision", { enum: DECISIONS })
      .notNull()
      .default("unevaluated"),
    notes: text("notes").notNull().default(""),
    locationUpdatedAt: timestamp("location_updated_at"),
    locationConfirmedAt: timestamp("location_confirmed_at"),
    createdByMemberId: text("created_by_member_id").notNull(),
    creationRequestId: text("creation_request_id").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
    archivedAt: timestamp("archived_at"),
    /** Calendar date in the household's time zone, for "review later" (DC-07). */
    reviewOn: text("review_on"),
  },
  (table) => [
    uniqueIndex("items_scope_idx").on(table.householdId, table.id),
    uniqueIndex("items_creation_request_idx").on(
      table.createdByMemberId,
      table.creationRequestId
    ),
    index("items_recent_idx").on(
      table.householdId,
      table.lifecycle,
      table.updatedAt
    ),
    index("items_place_idx").on(table.householdId, table.placeId),
    // Household-scoped links: another household's place or member cannot match (BR-13).
    foreignKey({
      columns: [table.householdId, table.placeId],
      foreignColumns: [places.householdId, places.id],
      name: "items_place_fk",
    }),
    foreignKey({
      columns: [table.householdId, table.ownerMemberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "items_owner_fk",
    }),
    foreignKey({
      columns: [table.householdId, table.createdByMemberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "items_creator_fk",
    }),
    check("items_name_check", sql`length(trim(${table.name})) > 0`),
    check(
      "items_quantity_check",
      sql`${table.quantity} > 0 and typeof(${table.quantity}) = 'integer'`
    ),
    check(
      "items_owner_check",
      sql`(${table.ownerType} = 'personal') = (${table.ownerMemberId} is not null)`
    ),
    check(
      "items_archived_check",
      sql`(${table.lifecycle} = 'archived') = (${table.archivedAt} is not null)`
    ),
  ]
);

export const itemPhotos = sqliteTable(
  "item_photos",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    itemId: text("item_id").notNull(),
    uploadedByMemberId: text("uploaded_by_member_id").notNull(),
    createdAt: timestamp("created_at").notNull(),
  },
  (table) => [
    index("item_photos_item_idx").on(table.itemId, table.createdAt),
    foreignKey({
      columns: [table.householdId, table.itemId],
      foreignColumns: [items.householdId, items.id],
      name: "item_photos_item_fk",
    }),
  ]
);

/** Append-only item history (IV-09). Readable only by people who can see the item. */
export const itemEvents = sqliteTable(
  "item_events",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    itemId: text("item_id").notNull(),
    actorMemberId: text("actor_member_id").notNull(),
    type: text("type", { enum: ITEM_EVENTS }).notNull(),
    /** JSON. Place names are copied, so history survives a renamed or deleted place. */
    metadata: text("metadata"),
    occurredAt: timestamp("occurred_at").notNull(),
  },
  (table) => [
    index("item_events_item_idx").on(table.itemId, table.occurredAt),
    foreignKey({
      columns: [table.householdId, table.itemId],
      foreignColumns: [items.householdId, items.id],
      name: "item_events_item_fk",
    }),
    foreignKey({
      columns: [table.householdId, table.actorMemberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "item_events_actor_fk",
    }),
  ]
);

/* Decluttering (DC-02, DC-06). The item row holds the current decision; its history is in item_events. */

/** A session belongs to one member, because it can contain their personal items. */
export const declutterSessions = sqliteTable(
  "declutter_sessions",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    memberId: text("member_id").notNull(),
    /** Null when the session started from a room. */
    category: text("category", { enum: CATEGORIES }),
    status: text("status", {
      enum: ["in_progress", "paused", "completed"],
    }).notNull(),
    creationRequestId: text("creation_request_id").notNull(),
    startedAt: timestamp("started_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    uniqueIndex("declutter_sessions_scope_idx").on(table.householdId, table.id),
    uniqueIndex("declutter_sessions_open_idx")
      .on(table.memberId)
      .where(sql`status <> 'completed'`),
    uniqueIndex("declutter_sessions_creation_request_idx").on(
      table.memberId,
      table.creationRequestId
    ),
    foreignKey({
      columns: [table.householdId, table.memberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "declutter_sessions_member_fk",
    }),
    check(
      "declutter_sessions_completed_check",
      sql`(${table.status} = 'completed') = (${table.completedAt} is not null)`
    ),
  ]
);

export const declutterSessionItems = sqliteTable(
  "declutter_session_items",
  {
    sessionId: text("session_id").notNull(),
    itemId: text("item_id").notNull(),
    householdId: text("household_id").notNull(),
    position: integer("position").notNull(),
    decision: text("decision", { enum: DECISIONS }),
    decidedAt: timestamp("decided_at"),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.itemId] }),
    foreignKey({
      columns: [table.householdId, table.sessionId],
      foreignColumns: [declutterSessions.householdId, declutterSessions.id],
      name: "declutter_session_items_session_fk",
    }),
    foreignKey({
      columns: [table.householdId, table.itemId],
      foreignColumns: [items.householdId, items.id],
      name: "declutter_session_items_item_fk",
    }),
  ]
);

/**
 * Consent to release a shared item (BR-06). When no other Admin or Co-Admin
 * exists, the requester is recorded as the one who approved.
 */
export const approvalRequests = sqliteTable(
  "approval_requests",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    itemId: text("item_id").notNull(),
    decision: text("decision", { enum: DECISIONS }).notNull(),
    requesterMemberId: text("requester_member_id").notNull(),
    status: text("status", {
      enum: ["pending", "approved", "rejected", "cancelled"],
    }).notNull(),
    resolvedByMemberId: text("resolved_by_member_id"),
    requestedAt: timestamp("requested_at").notNull(),
    resolvedAt: timestamp("resolved_at"),
  },
  (table) => [
    uniqueIndex("approval_requests_pending_idx")
      .on(table.itemId)
      .where(sql`status = 'pending'`),
    index("approval_requests_household_idx").on(
      table.householdId,
      table.status
    ),
    foreignKey({
      columns: [table.householdId, table.itemId],
      foreignColumns: [items.householdId, items.id],
      name: "approval_requests_item_fk",
    }),
    foreignKey({
      columns: [table.householdId, table.requesterMemberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "approval_requests_requester_fk",
    }),
    foreignKey({
      columns: [table.householdId, table.resolvedByMemberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "approval_requests_resolver_fk",
    }),
    check(
      "approval_requests_resolved_check",
      sql`(${table.status} = 'pending') = (${table.resolvedAt} is null)`
    ),
  ]
);

/* Family (FM-02) and reminders (DC-07, RT-03, AI-07, AI-09). */

/**
 * A single-use invitation (D-09). Only a hash of the token is stored, so a
 * copy of the database cannot be used to join a household.
 */
export const invitations = sqliteTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    role: text("role", { enum: MEMBER_ROLES }).notNull(),
    invitedByMemberId: text("invited_by_member_id").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    acceptedAt: timestamp("accepted_at"),
    acceptedByUserId: text("accepted_by_user_id").references(() => user.id),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("invitations_token_idx").on(table.tokenHash),
    index("invitations_household_idx").on(table.householdId, table.expiresAt),
    foreignKey({
      columns: [table.householdId, table.invitedByMemberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "invitations_inviter_fk",
    }),
    check(
      "invitations_role_check",
      sql`${table.role} in ('co_admin', 'member', 'limited')`
    ),
    check(
      "invitations_used_once_check",
      sql`not (${table.acceptedAt} is not null and ${table.revokedAt} is not null)`
    ),
  ]
);

/** In-app reminder settings, one row per member. Missing means the defaults. */
export const memberPreferences = sqliteTable(
  "member_preferences",
  {
    memberId: text("member_id").primaryKey(),
    householdId: text("household_id").notNull(),
    remindDue: integer("remind_due", { mode: "boolean" }).notNull(),
    remindApprovals: integer("remind_approvals", { mode: "boolean" }).notNull(),
    suggestions: integer("suggestions", { mode: "boolean" }).notNull(),
    /** RT-03. Days between whole-home check-ups; null turns them off. */
    reviewEveryDays: integer("review_every_days"),
    lastReviewAt: timestamp("last_review_at"),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.householdId, table.memberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "member_preferences_member_fk",
    }),
    check(
      "member_preferences_interval_check",
      sql`${table.reviewEveryDays} is null or ${table.reviewEveryDays} in (7, 30, 90)`
    ),
  ]
);

/* Assistant (Phase 4). Only how often it was used, never what was asked (D-43). */

export const assistantRequests = sqliteTable(
  "assistant_requests",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").notNull(),
    memberId: text("member_id").notNull(),
    kind: text("kind", { enum: ASSISTANT_KINDS }).notNull(),
    requestedAt: timestamp("requested_at").notNull(),
  },
  (table) => [
    index("assistant_requests_member_idx").on(
      table.memberId,
      table.requestedAt
    ),
    foreignKey({
      columns: [table.householdId, table.memberId],
      foreignColumns: [householdMembers.householdId, householdMembers.id],
      name: "assistant_requests_member_fk",
    }),
  ]
);
