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
  primaryKey,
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
export const inviteStatus = pgEnum("invite_status", ["none", "invited", "accepted", "declined"]);
export const subscriptionStatus = pgEnum("subscription_status", ["active", "non_renewing", "past_due", "ended"]);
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
    /** While travelling: the next check-in is never due before this date. */
    pausedUntil: timestamp("paused_until", { withTimezone: true }),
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
    nameEncrypted: text("name_encrypted"),
    /** Only set on files from before name_encrypted. */
    originalName: text("original_name"),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    purpose: filePurpose("purpose").notNull(),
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
    /** Type, name, institution, location and value, as one encrypted JSON document. */
    detailsEncrypted: text("details_encrypted"),
    // Before details_encrypted these were readable. Emptied by encryptExisting(); never written again.
    category: text("category"),
    name: text("name"),
    institution: text("institution"),
    location: text("location"),
    estimatedValueNgn: numeric("estimated_value_ngn", { precision: 16, scale: 2 }),
    identifierHintEncrypted: text("identifier_hint_encrypted"),
    notesEncrypted: text("notes_encrypted"),
    docFileId: uuid("doc_file_id").references(() => files.id, { onDelete: "set null" }),
    /**
     * true: every beneficiary sees this asset after release.
     * false: only the trustees listed in asset_trustees do. Deleting a trustee therefore
     * narrows access (possibly to nobody); it never widens it.
     */
    sharedWithAll: boolean("shared_with_all").notNull().default(true),
    /** When the owner last confirmed the details are still right. */
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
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
    accessTokenHash: text("access_token_hash"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    inviteStatus: inviteStatus("invite_status").notNull().default("none"),
    inviteTokenHash: text("invite_token_hash"),
    inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }),
    invitedAt: timestamp("invited_at", { withTimezone: true }),
    inviteRespondedAt: timestamp("invite_responded_at", { withTimezone: true }),
  },
  (t) => [
    index("trustees_user_id_idx").on(t.userId),
    uniqueIndex("trustees_access_token_hash_idx").on(t.accessTokenHash),
    uniqueIndex("trustees_invite_token_hash_idx").on(t.inviteTokenHash),
  ],
).enableRLS();

export const assetTrustees = pgTable(
  "asset_trustees",
  {
    userId: userRef(),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    trusteeId: uuid("trustee_id")
      .notNull()
      .references(() => trustees.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.assetId, t.trusteeId] }), index("asset_trustees_trustee_id_idx").on(t.trusteeId)],
).enableRLS();

export const securityQuestions = pgTable(
  "security_questions",
  {
    id: id(),
    createdAt: createdAt(),
    userId: userRef(),
    question: text("question").notNull(),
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
    stage: text("stage").notNull(),
    cycleDueAt: timestamp("cycle_due_at", { withTimezone: true }).notNull(),
    channel: text("channel").notNull(),
    recipient: text("recipient").notNull(),
    status: text("status").notNull(),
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

/** Personal letters, encrypted, delivered only after a release is approved. */
export const letters = pgTable(
  "letters",
  {
    id: id(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    userId: userRef(),
    titleEncrypted: text("title_encrypted").notNull(),
    bodyEncrypted: text("body_encrypted").notNull(),
    /** true: every beneficiary reads it. false: only trusteeId does (nobody, if that person was removed). */
    sharedWithAll: boolean("shared_with_all").notNull().default(false),
    trusteeId: uuid("trustee_id").references(() => trustees.id, { onDelete: "set null" }),
  },
  (t) => [index("letters_user_id_idx").on(t.userId)],
).enableRLS();

/** Funeral and family wishes: one encrypted JSON document per owner. */
export const wishes = pgTable("wishes", {
  id: id(),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  userId: userRef().unique(),
  contentEncrypted: text("content_encrypted"),
}).enableRLS();

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: id(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    userId: userRef().unique(),
    plan: planId("plan").notNull(),
    billing: text("billing").notNull(),
    status: subscriptionStatus("status").notNull().default("active"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
    customerCode: text("customer_code"),
    subscriptionCode: text("subscription_code"),
    emailTokenEncrypted: text("email_token_encrypted"),
    lastReference: text("last_reference"),
  },
  (t) => [index("subscriptions_customer_code_idx").on(t.customerCode), index("subscriptions_subscription_code_idx").on(t.subscriptionCode)],
).enableRLS();

/** Payment pages that were opened but not confirmed yet, so a payment still counts if the browser never comes back. */
export const checkouts = pgTable("checkouts", {
  reference: text("reference").primaryKey(),
  createdAt: createdAt(),
  userId: userRef(),
}).enableRLS();

/** One row per payment event we have acted on, so a repeated webhook does nothing. */
export const paymentEvents = pgTable("payment_events", {
  id: id(),
  createdAt: createdAt(),
  key: text("key").notNull().unique(),
  type: text("type").notNull(),
}).enableRLS();

export const systemHeartbeat = pgTable("system_heartbeat", {
  id: text("id").primaryKey(),
  lastTickAt: timestamp("last_tick_at", { withTimezone: true }).notNull(),
  lastResult: jsonb("last_result").notNull().default(sql`'{}'::jsonb`),
}).enableRLS();

export type Profile = typeof profiles.$inferSelect;
export type Asset = typeof assets.$inferSelect;
export type Trustee = typeof trustees.$inferSelect;
export type Letter = typeof letters.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type ReleaseRequest = typeof releaseRequests.$inferSelect;
export type TrusteeConfirmation = typeof trusteeConfirmations.$inferSelect;
export type ReminderLogRow = typeof reminderLog.$inferSelect;
