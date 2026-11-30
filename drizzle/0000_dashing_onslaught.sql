CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`action` text NOT NULL,
	`field_key` text,
	`fact_id` text,
	`summary` text NOT NULL,
	`old_value` text,
	`new_value` text,
	`reason` text,
	`actor` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_audit_events_case_created` ON `audit_events` (`case_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `cases` (
	`id` text PRIMARY KEY NOT NULL,
	`case_number` text NOT NULL,
	`title` text NOT NULL,
	`caseworker_name` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`language` text DEFAULT 'auto' NOT NULL,
	`consented` integer DEFAULT false NOT NULL,
	`consented_at` text,
	`disclosure_version` text DEFAULT 'v1.0-intake-consent' NOT NULL,
	`approved_at` text,
	`approved_by` text,
	`approval_override_reason` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cases_case_number_unique` ON `cases` (`case_number`);--> statement-breakpoint
CREATE TABLE `facts` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`field_key` text NOT NULL,
	`value_json` text NOT NULL,
	`display_value` text NOT NULL,
	`source_segment_id` text,
	`source_quote` text,
	`confidence` real DEFAULT 1 NOT NULL,
	`origin` text DEFAULT 'caseworker' NOT NULL,
	`evidence_status` text DEFAULT 'Claimed' NOT NULL,
	`verification_basis` text,
	`verified_by` text,
	`verified_at` text,
	`conflict_group_id` text,
	`resolution_reason` text,
	`resolved_by` text,
	`resolved_at` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_segment_id`) REFERENCES `transcript_segments`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_facts_case_field` ON `facts` (`case_id`,`field_key`);--> statement-breakpoint
CREATE TABLE `transcript_segments` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`sequence` integer NOT NULL,
	`speaker` text NOT NULL,
	`language_code` text DEFAULT 'en-IN' NOT NULL,
	`language_label` text DEFAULT 'EN / Mixed' NOT NULL,
	`text` text NOT NULL,
	`original_text` text NOT NULL,
	`english_translation` text,
	`edited` integer DEFAULT false NOT NULL,
	`confidence` real DEFAULT 1 NOT NULL,
	`unclear_tokens_json` text,
	`source_type` text DEFAULT 'manual' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_transcript_segments_case_seq` ON `transcript_segments` (`case_id`,`sequence`);