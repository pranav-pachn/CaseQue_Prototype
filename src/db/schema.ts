import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const cases = sqliteTable("cases", {
  id: text("id").primaryKey(),
  caseNumber: text("case_number").notNull().unique(),
  title: text("title").notNull(),
  caseworkerName: text("caseworker_name").notNull(),
  status: text("status").notNull().default("draft"),
  language: text("language").notNull().default("auto"),
  consented: integer("consented", { mode: "boolean" }).notNull().default(false),
  consentedAt: text("consented_at"),
  disclosureVersion: text("disclosure_version")
    .notNull()
    .default("v1.0-intake-consent"),
  approvedAt: text("approved_at"),
  approvedBy: text("approved_by"),
  approvalOverrideReason: text("approval_override_reason"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const transcriptSegments = sqliteTable(
  "transcript_segments",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    speaker: text("speaker").notNull(),
    languageCode: text("language_code").notNull().default("en-IN"),
    languageLabel: text("language_label").notNull().default("EN / Mixed"),
    text: text("text").notNull(),
    originalText: text("original_text").notNull(),
    englishTranslation: text("english_translation"),
    edited: integer("edited", { mode: "boolean" }).notNull().default(false),
    confidence: real("confidence").notNull().default(1.0),
    unclearTokensJson: text("unclear_tokens_json"),
    sourceType: text("source_type").notNull().default("manual"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_transcript_segments_case_seq").on(table.caseId, table.sequence),
  ]
);

export const facts = sqliteTable(
  "facts",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id, { onDelete: "cascade" }),
    fieldKey: text("field_key").notNull(),
    valueJson: text("value_json").notNull(),
    displayValue: text("display_value").notNull(),
    sourceSegmentId: text("source_segment_id").references(
      () => transcriptSegments.id,
      { onDelete: "set null" }
    ),
    sourceQuote: text("source_quote"),
    confidence: real("confidence").notNull().default(1.0),
    origin: text("origin").notNull().default("caseworker"),
    evidenceStatus: text("evidence_status").notNull().default("Claimed"),
    verificationBasis: text("verification_basis"),
    verifiedBy: text("verified_by"),
    verifiedAt: text("verified_at"),
    conflictGroupId: text("conflict_group_id"),
    resolutionReason: text("resolution_reason"),
    resolvedBy: text("resolved_by"),
    resolvedAt: text("resolved_at"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_facts_case_field").on(table.caseId, table.fieldKey)]
);

export const auditEvents = sqliteTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    fieldKey: text("field_key"),
    factId: text("fact_id"),
    summary: text("summary").notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    reason: text("reason"),
    actor: text("actor").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_audit_events_case_created").on(table.caseId, table.createdAt),
  ]
);

export type CaseRow = typeof cases.$inferSelect;
export type NewCaseRow = typeof cases.$inferInsert;
export type TranscriptSegmentRow = typeof transcriptSegments.$inferSelect;
export type NewTranscriptSegmentRow = typeof transcriptSegments.$inferInsert;
export type FactRow = typeof facts.$inferSelect;
export type NewFactRow = typeof facts.$inferInsert;
export type AuditEventRow = typeof auditEvents.$inferSelect;
export type NewAuditEventRow = typeof auditEvents.$inferInsert;
