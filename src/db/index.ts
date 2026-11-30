import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export type CaseCueDatabase = BetterSQLite3Database<typeof schema>;

export interface DatabaseHandle {
  db: CaseCueDatabase;
  sqlite: Database.Database;
}

const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "casecue.db");

function getTableColumns(sqlite: Database.Database, tableName: string): Set<string> {
  const rows = sqlite
    .prepare(`PRAGMA table_info(${tableName})`)
    .all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function ensureColumn(
  sqlite: Database.Database,
  tableName: string,
  columnName: string,
  definitionSql: string
): void {
  const cols = getTableColumns(sqlite, tableName);
  if (!cols.has(columnName)) {
    sqlite.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definitionSql}`);
  }
}

function ensureSchema(sqlite: Database.Database): void {
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      case_number TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      caseworker_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      language TEXT NOT NULL DEFAULT 'auto',
      consented INTEGER NOT NULL DEFAULT 0,
      consented_at TEXT,
      disclosure_version TEXT NOT NULL DEFAULT 'v1.0-intake-consent',
      approved_at TEXT,
      approved_by TEXT,
      approval_override_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transcript_segments (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      sequence INTEGER NOT NULL,
      speaker TEXT NOT NULL,
      language_code TEXT NOT NULL DEFAULT 'en-IN',
      language_label TEXT NOT NULL DEFAULT 'EN / Mixed',
      text TEXT NOT NULL,
      original_text TEXT NOT NULL DEFAULT '',
      english_translation TEXT,
      edited INTEGER NOT NULL DEFAULT 0,
      confidence REAL NOT NULL DEFAULT 1.0,
      unclear_tokens_json TEXT,
      source_type TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS facts (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      field_key TEXT NOT NULL,
      value_json TEXT NOT NULL,
      display_value TEXT NOT NULL,
      source_segment_id TEXT REFERENCES transcript_segments(id) ON DELETE SET NULL,
      source_quote TEXT,
      confidence REAL NOT NULL DEFAULT 1.0,
      origin TEXT NOT NULL DEFAULT 'caseworker',
      evidence_status TEXT NOT NULL DEFAULT 'Claimed',
      verification_basis TEXT,
      verified_by TEXT,
      verified_at TEXT,
      conflict_group_id TEXT,
      resolution_reason TEXT,
      resolved_by TEXT,
      resolved_at TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      field_key TEXT,
      fact_id TEXT,
      summary TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      reason TEXT,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_transcript_segments_case_seq
      ON transcript_segments(case_id, sequence);
    CREATE INDEX IF NOT EXISTS idx_facts_case_field
      ON facts(case_id, field_key);
    CREATE INDEX IF NOT EXISTS idx_audit_events_case_created
      ON audit_events(case_id, created_at);
  `);

  // Safe incremental column upgrades for pre-existing local SQLite databases
  ensureColumn(sqlite, "cases", "status", "TEXT NOT NULL DEFAULT 'draft'");
  ensureColumn(sqlite, "cases", "approved_at", "TEXT");
  ensureColumn(sqlite, "cases", "approved_by", "TEXT");
  ensureColumn(sqlite, "cases", "approval_override_reason", "TEXT");

  ensureColumn(
    sqlite,
    "transcript_segments",
    "original_text",
    "TEXT NOT NULL DEFAULT ''"
  );
  ensureColumn(sqlite, "transcript_segments", "english_translation", "TEXT");
  ensureColumn(
    sqlite,
    "transcript_segments",
    "edited",
    "INTEGER NOT NULL DEFAULT 0"
  );
  ensureColumn(
    sqlite,
    "transcript_segments",
    "confidence",
    "REAL NOT NULL DEFAULT 1.0"
  );
  ensureColumn(sqlite, "transcript_segments", "unclear_tokens_json", "TEXT");
  ensureColumn(
    sqlite,
    "transcript_segments",
    "source_type",
    "TEXT NOT NULL DEFAULT 'manual'"
  );
}

export function resolveDbPath(): string {
  return process.env.CASEQUE_DB_PATH || DEFAULT_DB_PATH;
}

export function createDatabase(dbPath: string = resolveDbPath()): DatabaseHandle {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const sqlite = new Database(dbPath);
  if (dbPath !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }
  ensureSchema(sqlite);
  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}

const globalForDb = globalThis as unknown as {
  __casecueDbHandle?: DatabaseHandle;
  __casecueDbPath?: string;
};

export function getDbHandle(): DatabaseHandle {
  const configuredPath = resolveDbPath();
  if (
    !globalForDb.__casecueDbHandle ||
    globalForDb.__casecueDbPath !== configuredPath
  ) {
    globalForDb.__casecueDbHandle?.sqlite.close();
    globalForDb.__casecueDbHandle = createDatabase(configuredPath);
    globalForDb.__casecueDbPath = configuredPath;
  }
  return globalForDb.__casecueDbHandle;
}

export function getDb(): CaseCueDatabase {
  return getDbHandle().db;
}

export function checkDatabaseHealth(dbHandle: DatabaseHandle = getDbHandle()): {
  ok: boolean;
  caseCount: number;
  segmentCount: number;
  factCount: number;
  auditEventCount: number;
} {
  const row = dbHandle.sqlite
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM cases) AS caseCount,
        (SELECT COUNT(*) FROM transcript_segments) AS segmentCount,
        (SELECT COUNT(*) FROM facts) AS factCount,
        (SELECT COUNT(*) FROM audit_events) AS auditEventCount`
    )
    .get() as {
    caseCount: number;
    segmentCount: number;
    factCount: number;
    auditEventCount: number;
  };

  return {
    ok: true,
    caseCount: Number(row.caseCount),
    segmentCount: Number(row.segmentCount),
    factCount: Number(row.factCount),
    auditEventCount: Number(row.auditEventCount),
  };
}
