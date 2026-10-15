/**
 * MyWillApp database schema (Drizzle). Users live in Supabase's `auth.users`;
 * every app table references it with ON DELETE CASCADE so account deletion is a hard delete.
 *
 * All tables have Row Level Security ENABLED with NO policies: the public anon key
 * (which ships to browsers) can read/write nothing via PostgREST. The app talks to the
 * database only from the server through Drizzle, scoped by user id in src/server/data/*.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => authUsers.id, { onDelete: "cascade" });

export const userRole = pgEnum("user_role", ["user", "admin"]);
export const planId = pgEnum("plan_id", ["free", "family", "legacy"]);
export const profileStatus = pgEnum("profile_status", ["active", "reminding", "warning", "released"]);
export const trusteeRole = pgEnum("trustee_role", ["beneficiary", "verifier", "both"]);
export const checkinSource = pgEnum("checkin_source", ["app", "email_link", "sms_link", "whatsapp_link"]);
export const releaseStatus = pgEnum("release_status", ["pending", "approved", "rejected", "expired", "cancelled"]);
export const filePurpose = pgEnum("file_purpose", ["asset_doc", "evidence"]);

export const profiles = pgTable(
  "profiles",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef().unique(),
    email: text("email").notNull(),
    fullName: text("full_name").notNull().default(""),
    phone: text("phone"),
    role: userRole("role").notNull().default("user"),
    plan: planId("plan").notNull().default("free"),
    checkinIntervalDays: integer("checkin_interval_days").notNull().default(90),
    graceDays: integer("grace_days").notNull().default(30),
    channels: text("channels").array().notNull().default(sql`ARRAY['email']::text[]`),
    lastCheckinAt: timestamp("last_checkin_at", { withTimezone: true }),
    status: profileStatus("status").notNull().default("active"),
    nextReminderAt: timestamp("next_reminder_at", { withTimezone: true }),
    disclaimerAcceptedAt: timestamp("disclaimer_accepted_at", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
  },
  (t) => [index("profiles_status_idx").on(t.status)],
).enableRLS();

export const files = pgTable(
  "files",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    storageKey: text("storage_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    purpose: filePurpose("purpose").notNull(),
    /** For evidence: the trustee who uploaded it. */
    uploadedByTrusteeId: uuid("uploaded_by_trustee_id"),
  },
  (t) => [index("files_user_id_idx").on(t.userId)],
).enableRLS();

export const assets = pgTable(
  "assets",
  {
    id: id(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    userId: userRef(),
    category: text("category").notNull(),
    name: text("name").notNull(),
    institution: text("institution"),
    /** AES-256-GCM ciphertext (server-side encryption). */
    identifierHintEncrypted: text("identifier_hint_encrypted"),
    estimatedValueNgn: numeric("estimated_value_ngn", { precision: 16, scale: 2 }),
    location: text("location"),
    /** AES-256-GCM ciphertext (server-side encryption). */
    notesEncrypted: text("notes_encrypted"),
    docFileId: uuid("doc_file_id").references(() => files.id, { onDelete: "set null" }),
  },
  (t) => [index("assets_user_id_idx").on(t.userId)],
).enableRLS();

export const trustees = pgTable(
  "trustees",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    fullName: text("full_name").notNull(),
    relationship: text("relationship").notNull(),
    phoneE164: text("phone_e164").notNull(),
    email: text("email"),
    role: trusteeRole("role").notNull().default("beneficiary"),
    /** SHA-256/HMAC of the release-link token. The token itself is never stored. */
    accessTokenHash: text("access_token_hash"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  },
  (t) => [
    index("trustees_user_id_idx").on(t.userId),
    uniqueIndex("trustees_access_token_hash_idx").on(t.accessTokenHash),
  ],
).enableRLS();

export const securityQuestions = pgTable(
  "security_questions",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    question: text("question").notNull(),
    /** Argon2id PHC string (includes its own random salt). */
    answerHash: text("answer_hash").notNull(),
    hashParams: jsonb("hash_params").notNull(),
    isPassphrase: boolean("is_passphrase").notNull().default(false),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("security_questions_user_id_idx").on(t.userId)],
).enableRLS();

export const checkins = pgTable(
  "checkins",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    source: checkinSource("source").notNull(),
  },
  (t) => [index("checkins_user_id_idx").on(t.userId, t.createdAt)],
).enableRLS();

/** One-tap check-in links sent in reminders. Single use, 14-day expiry. */
export const checkinTokens = pgTable(
  "checkin_tokens",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    tokenHash: text("token_hash").notNull().unique(),
    channel: text("channel").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [index("checkin_tokens_user_id_idx").on(t.userId)],
).enableRLS();

export const reminderLog = pgTable(
  "reminder_log",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    /** e.g. reminder_d0, reminder_d3, warning_day_2, trustee_warning, release */
    stage: text("stage").notNull(),
    /** Start of the check-in cycle this send belongs to (last check-in + interval). */
    cycleDueAt: timestamp("cycle_due_at", { withTimezone: true }).notNull(),
    channel: text("channel").notNull(),
    recipient: text("recipient").notNull(), // "owner" or "trustee:<id>"
    status: text("status").notNull(), // sent | failed | skipped
    attempts: integer("attempts").notNull().default(1),
    error: text("error"),
    providerMessageId: text("provider_message_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("reminder_log_user_id_idx").on(t.userId, t.cycleDueAt),
    // Idempotency: one row per stage/channel/recipient per cycle.
    uniqueIndex("reminder_log_dedupe_idx").on(t.userId, t.cycleDueAt, t.stage, t.channel, t.recipient),
  ],
).enableRLS();

export const releaseRequests = pgTable(
  "release_requests",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    /** The first trustee who completed verification + evidence. */
    trusteeId: uuid("trustee_id").references(() => trustees.id, { onDelete: "set null" }),
    status: releaseStatus("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    requiredConfirmations: integer("required_confirmations").notNull().default(1),
    evidenceFileIds: uuid("evidence_file_ids").array().notNull().default(sql`ARRAY[]::uuid[]`),
    readyForReviewAt: timestamp("ready_for_review_at", { withTimezone: true }),
    reviewerId: uuid("reviewer_id"),
    reviewerNote: text("reviewer_note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [index("release_requests_user_id_idx").on(t.userId), index("release_requests_status_idx").on(t.status)],
).enableRLS();

export const trusteeConfirmations = pgTable(
  "trustee_confirmations",
  {
    id: id(),
    createdAt: createdAt(),
    releaseRequestId: uuid("release_request_id")
      .notNull()
      .references(() => releaseRequests.id, { onDelete: "cascade" }),
    trusteeId: uuid("trustee_id")
      .notNull()
      .references(() => trustees.id, { onDelete: "cascade" }),
    attempts: integer("attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    evidenceFileIds: uuid("evidence_file_ids").array().notNull().default(sql`ARRAY[]::uuid[]`),
    /** Set once verification AND evidence are complete. */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("trustee_confirmations_unique").on(t.releaseRequestId, t.trusteeId)],
).enableRLS();

export const rateLimits = pgTable(
  "rate_limits",
  {
    id: id(),
    createdAt: createdAt(),
    key: text("key").notNull().unique(),
    count: integer("count").notNull().default(0),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  },
).enableRLS();

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    createdAt: createdAt(),
    /** "user:<uuid>", "trustee:<uuid>", "admin:<uuid>", "system" */
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    metadata: jsonb("metadata").notNull().default(sql`'{}'::jsonb`),
    ip: text("ip"),
  },
  (t) => [index("audit_log_created_at_idx").on(t.createdAt), index("audit_log_target_idx").on(t.target)],
).enableRLS();

export const waitlist = pgTable(
  "waitlist",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    email: text("email").notNull(),
    plan: planId("plan").notNull(),
    billing: text("billing").notNull().default("monthly"),
  },
  (t) => [index("waitlist_user_id_idx").on(t.userId), uniqueIndex("waitlist_user_plan_idx").on(t.userId, t.plan)],
).enableRLS();

/** Liveness of the check-in engine, read by /api/health. */
export const systemHeartbeat = pgTable("system_heartbeat", {
  id: text("id").primaryKey(),
  lastTickAt: timestamp("last_tick_at", { withTimezone: true }).notNull(),
  lastResult: jsonb("last_result").notNull().default(sql`'{}'::jsonb`),
}).enableRLS();

export type Profile = typeof profiles.$inferSelect;
export type Asset = typeof assets.$inferSelect;
export type Trustee = typeof trustees.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type ReleaseRequest = typeof releaseRequests.$inferSelect;
export type TrusteeConfirmation = typeof trusteeConfirmations.$inferSelect;
export type ReminderLogRow = typeof reminderLog.$inferSelect;
