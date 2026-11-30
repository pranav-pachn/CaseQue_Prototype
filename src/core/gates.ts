import { CaseStatus } from "@/types/intake";
import { CompletenessSummary } from "./completeness";
import { ConflictRecord } from "./merging";

export interface ApprovalEligibilityInput {
  consented: boolean;
  completeness: CompletenessSummary;
  conflicts: ReadonlyArray<ConflictRecord>;
  approverName: string;
  overrideReason?: string | null;
  confirmed?: boolean;
}

export interface ApprovalEligibilityResult {
  eligible: boolean;
  requiresOverride: boolean;
  overrideValid: boolean;
  blockers: string[];
}

export function evaluateApprovalEligibility(
  input: ApprovalEligibilityInput
): ApprovalEligibilityResult {
  const blockers: string[] = [];

  if (!input.consented) {
    blockers.push("Caller consent must be recorded before approval.");
  }

  if (!input.approverName.trim()) {
    blockers.push("Approver name is required.");
  }

  if (input.confirmed === false) {
    blockers.push("Explicit approval confirmation is required.");
  }

  const unresolvedRequiredConflicts = input.conflicts.filter(
    (c) => !c.resolved && c.tier === "required"
  );
  const incompleteRequiredCount =
    input.completeness.requiredTotal - input.completeness.requiredComplete;

  const requiresOverride =
    unresolvedRequiredConflicts.length > 0 || incompleteRequiredCount > 0;

  const trimmedOverride = input.overrideReason?.trim() ?? "";
  const overrideValid = !requiresOverride || trimmedOverride.length >= 5;

  if (unresolvedRequiredConflicts.length > 0) {
    blockers.push(
      `${unresolvedRequiredConflicts.length} required ${
        unresolvedRequiredConflicts.length === 1 ? "conflict is" : "conflicts are"
      } unresolved.`
    );
  }

  if (incompleteRequiredCount > 0) {
    blockers.push(
      `${incompleteRequiredCount} required ${
        incompleteRequiredCount === 1 ? "field is" : "fields are"
      } incomplete.`
    );
  }

  if (requiresOverride && !overrideValid) {
    blockers.push(
      "A written override reason (at least 5 characters) is required when approving with incomplete required fields or unresolved conflicts."
    );
  }

  const hardBlocked =
    !input.consented ||
    !input.approverName.trim() ||
    input.confirmed === false;

  const eligible = !hardBlocked && (!requiresOverride || overrideValid);

  return {
    eligible,
    requiresOverride,
    overrideValid,
    blockers,
  };
}

export interface ExportEligibilityResult {
  allowed: boolean;
  reason: string | null;
}

export function evaluateExportEligibility(input: {
  status: CaseStatus;
  approvedAt: string | null;
  approvedBy: string | null;
}): ExportEligibilityResult {
  if (input.status !== "approved" || !input.approvedAt || !input.approvedBy) {
    return {
      allowed: false,
      reason:
        "Export is blocked until the case record has been explicitly approved.",
    };
  }

  return {
    allowed: true,
    reason: null,
  };
}
