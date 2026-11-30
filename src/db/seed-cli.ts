import { getDb, resolveDbPath } from "./index";
import { seedDatabase } from "./seed";

const db = getDb();
const result = seedDatabase(db);

console.log(
  `CaseCue SQLite seed complete (${resolveDbPath()}): inserted=${result.insertedCases}, skipped=${result.skippedCases}`
);
