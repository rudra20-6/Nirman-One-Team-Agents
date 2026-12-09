import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  real,
  serial,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ Better Auth (staff accounts) */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  // admin plugin
  role: text("role"),
  banned: boolean("banned"),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
  // Nirmaan One: which program a manager works in (null = all programs)
  program: text("program"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  impersonatedBy: text("impersonated_by"),
});

export const account = pgTable("account", {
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
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

/* ------------------------------------------------------------------ Reference data */

/** The programs Nirmaan runs. Each one had its own portal and its own ID format before Nirmaan One. */
export const programs = pgTable("programs", {
  code: text("code").primaryKey(), // SCHOOL | WIT | SKILLS | HIRING | HELPLINE
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  description: text("description").notNull().default(""),
  portalName: text("portal_name").notNull(), // e.g. shiksha.nirmaan.org
  portalIdExample: text("portal_id_example").notNull(), // e.g. SHK-24-001234
  stage: integer("stage").notNull(), // order in the lifecycle (school=1 ... hiring=3)
  color: text("color").notNull(),
  eligibility: jsonb("eligibility").notNull().default({}), // EligibilityRules (src/lib/eligibility.ts)
  active: boolean("active").notNull().default(true),
});

/** Schools (UDISE), skill centres, employers, colleges. */
export const sites = pgTable(
  "sites",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // school | centre | employer | institution
    name: text("name").notNull(),
    district: text("district"),
    city: text("city"),
    program: text("program"),
  },
  (t) => [index("sites_kind_idx").on(t.kind)],
);

export const batches = pgTable(
  "batches",
  {
    id: text("id").primaryKey(),
    program: text("program").notNull(),
    siteId: text("site_id").notNull(),
    course: text("course").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    capacity: integer("capacity").notNull(),
    status: text("status").notNull(), // upcoming | running | completed
  },
  (t) => [index("batches_program_idx").on(t.program)],
);

/* ------------------------------------------------------------------ The registry */

/** One row per real person. n1_id is the universal Nirmaan One ID. */
export const persons = pgTable(
  "persons",
  {
    n1Id: text("n1_id").primaryKey(),
    fullName: text("full_name").notNull(),
    gender: text("gender"), // F | M | O
    dob: date("dob"),
    dobQuality: text("dob_quality"), // exact | year_only | from_age | swapped | unknown
    phone: text("phone"), // own mobile, last 10 digits
    guardianName: text("guardian_name"),
    guardianPhone: text("guardian_phone"),
    email: text("email"),
    district: text("district"),
    city: text("city"),
    pincode: text("pincode"),
    educationLevel: text("education_level"), // class_6..class_10, class_12, diploma, graduate, postgraduate
    educationStatus: text("education_status"), // studying | completed | dropped
    degree: text("degree"), // B.Sc, B.Tech, MCA ...
    passoutYear: integer("passout_year"),
    institution: text("institution"),
    disability: boolean("disability").notNull().default(false),
    contactAsOf: date("contact_as_of"), // date of the record the current phone/email came from
    consentReferral: boolean("consent_referral").notNull().default(true),
    consentGuardian: boolean("consent_guardian").notNull().default(false),
    status: text("status").notNull().default("active"), // active | merged | erased
    mergedInto: text("merged_into"),
    // matching keys (derived, see src/lib/normalize.ts)
    nameKey: text("name_key"),
    firstKey: text("first_key"),
    phoneticKey: text("phonetic_key"),
    birthYear: integer("birth_year"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("persons_phone_idx").on(t.phone),
    index("persons_gphone_idx").on(t.guardianPhone),
    index("persons_dob_idx").on(t.dob),
    index("persons_phonetic_idx").on(t.phoneticKey, t.birthYear),
    index("persons_name_key_idx").on(t.nameKey),
    index("persons_status_idx").on(t.status),
  ],
);

/**
 * Crosswalk: every record from every portal, old or new, with its portal-specific ID and the N1 ID it belongs to.
 * The old portal IDs keep working: search and APIs resolve them through this table.
 */
export const sourceRecords = pgTable(
  "source_records",
  {
    id: serial("id").primaryKey(),
    portal: text("portal").notNull(), // program code of the portal
    portalRecordId: text("portal_record_id").notNull(),
    n1Id: text("n1_id"),
    importRunId: integer("import_run_id"),
    channel: text("channel").notNull(), // migration | signup | bulk_upload
    raw: jsonb("raw").notNull(),
    norm: jsonb("norm").notNull(),
    matchScore: real("match_score"),
    matchRule: text("match_rule"), // new | exact_id | auto_link | steward_merge | review_pending
    rowHash: text("row_hash").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("source_records_portal_id_uq").on(t.portal, t.portalRecordId),
    index("source_records_n1_idx").on(t.n1Id),
  ],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: serial("id").primaryKey(),
    n1Id: text("n1_id").notNull(),
    program: text("program").notNull(),
    batchId: text("batch_id"),
    siteId: text("site_id"),
    sourceRecordId: integer("source_record_id"),
    ref: text("ref").notNull(), // the portal's own enrolment / registration number
    course: text("course"),
    status: text("status").notNull(), // applied | active | completed | dropped | placed | left_job
    startedOn: date("started_on"),
    endedOn: date("ended_on"),
    details: jsonb("details").notNull().default({}),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("enrollments_program_ref_uq").on(t.program, t.ref),
    index("enrollments_n1_idx").on(t.n1Id),
    index("enrollments_program_idx").on(t.program, t.status),
    index("enrollments_batch_idx").on(t.batchId),
  ],
);

/** Journey timeline. */
export const events = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    n1Id: text("n1_id").notNull(),
    program: text("program"),
    type: text("type").notNull(),
    occurredOn: date("occurred_on").notNull(),
    title: text("title").notNull(),
    details: jsonb("details").notNull().default({}),
    sourceRecordId: integer("source_record_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("events_n1_idx").on(t.n1Id, t.occurredOn)],
);

/** Possible matches a data steward must decide on. */
export const matchReviews = pgTable(
  "match_reviews",
  {
    id: serial("id").primaryKey(),
    sourceRecordId: integer("source_record_id").notNull(),
    candidateN1: text("candidate_n1").notNull(),
    provisionalN1: text("provisional_n1"),
    score: real("score").notNull(),
    breakdown: jsonb("breakdown").notNull(),
    status: text("status").notNull().default("open"), // open | merged | separate
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("match_reviews_status_idx").on(t.status)],
);

/** Reach-out list: who a manager should contact, and why. */
export const outreach = pgTable(
  "outreach",
  {
    id: serial("id").primaryKey(),
    n1Id: text("n1_id").notNull(),
    ruleId: text("rule_id").notNull(),
    kind: text("kind").notNull(), // next_step | support
    ownerProgram: text("owner_program").notNull(), // which program's team should act
    targetProgram: text("target_program"),
    reason: text("reason").notNull(),
    priority: integer("priority").notNull().default(2), // 1 high .. 3 low
    suggestedBatchId: text("suggested_batch_id"),
    status: text("status").notNull().default("open"), // open | contacted | enrolled | not_interested | unreachable | dismissed
    note: text("note"),
    lastContactedAt: timestamp("last_contacted_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("outreach_person_rule_uq").on(t.n1Id, t.ruleId),
    index("outreach_owner_idx").on(t.ownerProgram, t.status),
  ],
);

/** Email / SMS sent from the platform (the Outbox). */
export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    n1Id: text("n1_id").notNull(),
    outreachId: integer("outreach_id"),
    channel: text("channel").notNull(), // email | sms
    toAddress: text("to_address").notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    status: text("status").notNull(), // sent | logged | failed
    provider: text("provider").notNull(), // smtp | outbox
    error: text("error"),
    sentBy: text("sent_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("messages_n1_idx").on(t.n1Id)],
);

export const importRuns = pgTable("import_runs", {
  id: serial("id").primaryKey(),
  portal: text("portal").notNull(),
  fileName: text("file_name").notNull(),
  channel: text("channel").notNull(), // migration | bulk_upload
  rowsTotal: integer("rows_total").notNull(),
  stats: jsonb("stats").notNull().default({}),
  mapping: jsonb("mapping").notNull().default({}),
  status: text("status").notNull(), // committed | failed
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Append-only, hash-chained audit log. */
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  payload: jsonb("payload").notNull().default({}),
  prevHash: text("prev_hash"),
  hash: text("hash").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const askLog = pgTable("ask_log", {
  id: serial("id").primaryKey(),
  actor: text("actor"),
  question: text("question").notNull(),
  plan: jsonb("plan"),
  outcome: text("outcome").notNull(), // answered | refused | clarify | error
  provider: text("provider"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Person = typeof persons.$inferSelect;
export type NewPerson = typeof persons.$inferInsert;
export type Enrollment = typeof enrollments.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type Batch = typeof batches.$inferSelect;
