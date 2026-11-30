import { AuditEventDto, CaseStatus, FactDto } from "@/types/intake";
import { CompletenessSummary } from "./completeness";
import { FIELD_SPECS } from "./fields";
import { generatePrioritizedFollowups } from "./followups";
import { ConflictRecord } from "./merging";

export type WorkflowStatus =
  | "Draft"
  | "Intake in progress"
  | "Needs follow-up"
  | "Ready for review"
  | "Approved"
  | "Reopened";

export type QueueFilterKey =
  | "needs_followup"
  | "ready_for_review"
  | "approved"
  | "all";

export interface DerivedWorkflowState {
  workflowStatus: WorkflowStatus;
  queueBucket: Exclude<QueueFilterKey, "all">;
  wasReopened: boolean;
  isReadyForReview: boolean;
  urgencyRank: number;
  complaintType: string | null;
  nextSuggestedAction: string;
  unclearCount: number;
}

export function hasActiveReopen(
  status: CaseStatus,
  auditEvents: ReadonlyArray<Pick<AuditEventDto, "action" | "createdAt">>
): boolean {
  if (status === "approved") return false;
  let latestApproveIdx = -1;
  let latestReopenIdx = -1;
  auditEvents.forEach((ev, idx) => {
    if (ev.action === "approve") latestApproveIdx = idx;
    if (ev.action === "reopen") latestReopenIdx = idx;
  });
  return latestReopenIdx !== -1 && latestReopenIdx > latestApproveIdx;
}

export function deriveComplaintType(
  activeFacts: ReadonlyArray<FactDto>
): string | null {
  const claimCategory = activeFacts.find(
    (f) => f.active && f.fieldKey === "claim_category"
  )?.displayValue;
  const jobType = activeFacts.find(
    (f) => f.active && f.fieldKey === "job_type"
  )?.displayValue;

  if (claimCategory && jobType) {
    return `${claimCategory} · ${jobType}`;
  }
  return claimCategory ?? jobType ?? null;
}

export function deriveWorkflowState(input: {
  status: CaseStatus;
  consented: boolean;
  approvedAt: string | null;
  segmentCount: number;
  factCount: number;
  completeness: CompletenessSummary;
  conflicts: ReadonlyArray<ConflictRecord>;
  activeFacts: ReadonlyArray<FactDto>;
  wasReopened: boolean;
}): DerivedWorkflowState {
  const unresolvedConflicts = input.conflicts.filter((c) => !c.resolved);
  const unresolvedCount = unresolvedConflicts.length;
  const missingRequiredCount = Math.max(
    0,
    input.completeness.requiredTotal - input.completeness.requiredComplete
  );

  const unclearCount = FIELD_SPECS.filter((spec) => {
    const st = input.completeness.fieldStatuses[spec.key];
    return st === "Unclear" || st === "Needs confirmation";
  }).length;

  const hasBlockers =
    !input.consented ||
    unresolvedCount > 0 ||
    missingRequiredCount > 0 ||
    input.completeness.requiredUnclearFields.length > 0;

  let workflowStatus: WorkflowStatus;
  if (input.status === "approved" && Boolean(input.approvedAt)) {
    workflowStatus = "Approved";
  } else if (input.wasReopened) {
    workflowStatus = "Reopened";
  } else if (
    !input.consented ||
    (input.status === "draft" && input.segmentCount === 0)
  ) {
    workflowStatus = "Draft";
  } else if (input.segmentCount > 0 && input.factCount === 0) {
    workflowStatus = "Intake in progress";
  } else if (
    unresolvedCount > 0 ||
    missingRequiredCount > 0 ||
    input.completeness.requiredUnclearFields.length > 0
  ) {
    workflowStatus = "Needs follow-up";
  } else {
    workflowStatus = "Ready for review";
  }

  const isReadyForReview =
    input.status !== "approved" &&
    input.segmentCount > 0 &&
    input.factCount > 0 &&
    !hasBlockers;

  let queueBucket: Exclude<QueueFilterKey, "all">;
  if (workflowStatus === "Approved") {
    queueBucket = "approved";
  } else if (
    workflowStatus === "Ready for review" ||
    (workflowStatus === "Reopened" && !hasBlockers)
  ) {
    queueBucket = "ready_for_review";
  } else {
    queueBucket = "needs_followup";
  }

  let urgencyRank: number;
  if (workflowStatus === "Approved") {
    urgencyRank = 6;
  } else if (unresolvedCount > 0) {
    urgencyRank = 1;
  } else if (workflowStatus === "Reopened") {
    urgencyRank = 2;
  } else if (workflowStatus === "Needs follow-up") {
    urgencyRank = 3;
  } else if (
    workflowStatus === "Intake in progress" ||
    workflowStatus === "Draft"
  ) {
    urgencyRank = 4;
  } else {
    urgencyRank = 5;
  }

  let nextSuggestedAction: string;
  if (workflowStatus === "Approved") {
    nextSuggestedAction = "Approved · Ready for export";
  } else if (!input.consented) {
    nextSuggestedAction = "Record caller consent";
  } else if (input.segmentCount === 0) {
    nextSuggestedAction = "Capture voice or text statement";
  } else if (input.factCount === 0) {
    nextSuggestedAction = "Extract structured facts";
  } else if (unresolvedConflicts.length > 0) {
    nextSuggestedAction = `Resolve conflict: ${unresolvedConflicts[0].fieldLabel}`;
  } else {
    const topFollowup = generatePrioritizedFollowups(
      input.completeness,
      input.conflicts,
      1
    )[0];
    if (topFollowup && topFollowup.priorityRank <= 3) {
      const cleanLabel = topFollowup.reasonLabel.replace(
        /^(Missing|Unclear) required:\s*/i,
        ""
      );
      nextSuggestedAction = `Ask follow-up: ${cleanLabel}`;
    } else if (workflowStatus === "Reopened") {
      nextSuggestedAction = "Review edits & re-approve";
    } else if (topFollowup) {
      const cleanLabel = topFollowup.reasonLabel.replace(
        /^Missing important:\s*/i,
        ""
      );
      nextSuggestedAction = `Review & approve (optional: ${cleanLabel})`;
    } else {
      nextSuggestedAction = "Review & approve intake record";
    }
  }

  return {
    workflowStatus,
    queueBucket,
    wasReopened: input.wasReopened,
    isReadyForReview,
    urgencyRank,
    complaintType: deriveComplaintType(input.activeFacts),
    nextSuggestedAction,
    unclearCount,
  };
}
