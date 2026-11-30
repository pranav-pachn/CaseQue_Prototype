import { FactDto } from "@/types/intake";
import {
  FIELD_SPECS,
  FieldCompletenessStatus,
  FieldKey,
  FieldTier,
} from "./fields";
import { ConflictRecord, detectConflicts } from "./merging";

export interface CompletenessSummary {
  weightedScore: number;
  requiredComplete: number;
  requiredTotal: number;
  importantComplete: number;
  importantTotal: number;
  optionalComplete: number;
  optionalTotal: number;
  fieldStatuses: Record<FieldKey, FieldCompletenessStatus>;
  requiredMissingFields: FieldKey[];
  requiredUnclearFields: FieldKey[];
  requiredConflictingFields: FieldKey[];
  missingChips: Array<{ fieldKey: FieldKey; label: string; tier: FieldTier }>;
  blockerReasons: string[];
}

export function computeFieldStatus(
  fieldKey: FieldKey,
  activeFactsForField: ReadonlyArray<FactDto>,
  hasUnresolvedConflict: boolean
): FieldCompletenessStatus {
  if (activeFactsForField.length === 0) {
    return "Missing";
  }

  if (
    hasUnresolvedConflict ||
    activeFactsForField.some((f) => f.evidenceStatus === "Conflicting")
  ) {
    return "Conflicting";
  }

  // An explicitly verified fact satisfies the field
  if (activeFactsForField.some((f) => f.evidenceStatus === "Verified")) {
    return "Complete";
  }

  const bestFact = [...activeFactsForField].sort(
    (a, b) => b.confidence - a.confidence
  )[0];

  if (bestFact.evidenceStatus === "Unclear" || bestFact.confidence < 0.6) {
    return "Unclear";
  }

  if (bestFact.confidence < 0.75) {
    return "Needs confirmation";
  }

  // Caseworker entries or high-confidence grounded claims are Complete
  void fieldKey;
  return "Complete";
}

export function computeCompleteness(
  facts: ReadonlyArray<FactDto>,
  precomputedConflicts?: ReadonlyArray<ConflictRecord>
): CompletenessSummary {
  const conflicts = precomputedConflicts ?? detectConflicts(facts);
  const conflictFieldSet = new Set(
    conflicts.filter((c) => !c.resolved).map((c) => c.fieldKey)
  );

  const activeByField = new Map<FieldKey, FactDto[]>();
  for (const fact of facts) {
    if (!fact.active) continue;
    const key = fact.fieldKey as FieldKey;
    const list = activeByField.get(key) ?? [];
    list.push(fact);
    activeByField.set(key, list);
  }

  const fieldStatuses = {} as Record<FieldKey, FieldCompletenessStatus>;
  let totalWeight = 0;
  let earnedWeight = 0;

  let requiredComplete = 0;
  let requiredTotal = 0;
  let importantComplete = 0;
  let importantTotal = 0;
  let optionalComplete = 0;
  let optionalTotal = 0;

  const requiredMissingFields: FieldKey[] = [];
  const requiredUnclearFields: FieldKey[] = [];
  const requiredConflictingFields: FieldKey[] = [];
  const missingChips: Array<{
    fieldKey: FieldKey;
    label: string;
    tier: FieldTier;
  }> = [];

  for (const spec of FIELD_SPECS) {
    const fieldFacts = activeByField.get(spec.key) ?? [];
    const status = computeFieldStatus(
      spec.key,
      fieldFacts,
      conflictFieldSet.has(spec.key)
    );
    fieldStatuses[spec.key] = status;

    totalWeight += spec.weight;
    if (status === "Complete") {
      earnedWeight += spec.weight;
    }

    if (spec.tier === "required") {
      requiredTotal += 1;
      if (status === "Complete") {
        requiredComplete += 1;
      } else if (status === "Missing") {
        requiredMissingFields.push(spec.key);
      } else if (status === "Conflicting") {
        requiredConflictingFields.push(spec.key);
      } else {
        requiredUnclearFields.push(spec.key);
      }
    } else if (spec.tier === "important") {
      importantTotal += 1;
      if (status === "Complete") importantComplete += 1;
    } else {
      optionalTotal += 1;
      if (status === "Complete") optionalComplete += 1;
    }

    if (status === "Missing" && spec.tier !== "optional") {
      missingChips.push({
        fieldKey: spec.key,
        label: spec.missingChipLabel,
        tier: spec.tier,
      });
    }
  }

  const weightedScore =
    totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  const blockerReasons: string[] = [];
  if (requiredConflictingFields.length > 0) {
    blockerReasons.push(
      `${requiredConflictingFields.length} required ${
        requiredConflictingFields.length === 1 ? "conflict" : "conflicts"
      } unresolved`
    );
  }
  if (requiredMissingFields.length > 0) {
    blockerReasons.push(
      `${requiredMissingFields.length} required ${
        requiredMissingFields.length === 1 ? "field" : "fields"
      } missing`
    );
  }
  if (requiredUnclearFields.length > 0) {
    blockerReasons.push(
      `${requiredUnclearFields.length} required ${
        requiredUnclearFields.length === 1 ? "field needs" : "fields need"
      } clarity or confirmation`
    );
  }

  return {
    weightedScore,
    requiredComplete,
    requiredTotal,
    importantComplete,
    importantTotal,
    optionalComplete,
    optionalTotal,
    fieldStatuses,
    requiredMissingFields,
    requiredUnclearFields,
    requiredConflictingFields,
    missingChips,
    blockerReasons,
  };
}
