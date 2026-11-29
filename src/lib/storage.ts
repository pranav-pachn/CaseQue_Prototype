import { CaseRecord } from "@/core/types";
import { SEED_CASES } from "@/core/seed";

const STORAGE_KEY = "casecue_prototype_cases_v1";

export function loadCasesFromStorage(): CaseRecord[] {
  if (typeof window === "undefined") return SEED_CASES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_CASES));
      return SEED_CASES;
    }
    const parsed = JSON.parse(raw) as CaseRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return SEED_CASES;
    }
    return parsed;
  } catch {
    return SEED_CASES;
  }
}

export function saveCasesToStorage(cases: CaseRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cases));
  } catch {
    // Graceful no-op if storage quota reached
  }
}

export function resetSeedCases(): CaseRecord[] {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_CASES));
  }
  return SEED_CASES;
}
