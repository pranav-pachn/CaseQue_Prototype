export type FieldTier = "required" | "important" | "optional";

export type FieldKey =
  | "worker_name"
  | "worker_location"
  | "employer_contractor"
  | "job_type"
  | "work_start_date"
  | "promised_wage"
  | "complaint_description"
  | "worker_contact"
  | "contractor_contact"
  | "workplace"
  | "work_end_date"
  | "wage_frequency"
  | "amount_received"
  | "amount_owed"
  | "last_payment_date"
  | "evidence_available"
  | "requested_assistance"
  | "witnesses"
  | "timeline_events";

export type FieldGroup =
  | "worker"
  | "contractor_work"
  | "wages"
  | "evidence_next";

export type FieldCompletenessStatus =
  | "Missing"
  | "Unclear"
  | "Needs confirmation"
  | "Conflicting"
  | "Complete";

export interface FieldSpec {
  key: FieldKey;
  label: string;
  tier: FieldTier;
  weight: 3 | 2 | 1;
  group: FieldGroup;
  conflictSensitive: boolean;
  missingChipLabel: string;
}

export const FIELD_SPECS: ReadonlyArray<FieldSpec> = [
  // Required fields (weight 3)
  {
    key: "worker_name",
    label: "Worker Name",
    tier: "required",
    weight: 3,
    group: "worker",
    conflictSensitive: false,
    missingChipLabel: "Worker name missing",
  },
  {
    key: "worker_location",
    label: "Worker Location",
    tier: "required",
    weight: 3,
    group: "worker",
    conflictSensitive: true,
    missingChipLabel: "Location missing",
  },
  {
    key: "employer_contractor",
    label: "Employer / Contractor",
    tier: "required",
    weight: 3,
    group: "contractor_work",
    conflictSensitive: true,
    missingChipLabel: "Employer/contractor missing",
  },
  {
    key: "job_type",
    label: "Job Type",
    tier: "required",
    weight: 3,
    group: "contractor_work",
    conflictSensitive: false,
    missingChipLabel: "Job type missing",
  },
  {
    key: "work_start_date",
    label: "Work Start Date",
    tier: "required",
    weight: 3,
    group: "contractor_work",
    conflictSensitive: true,
    missingChipLabel: "Start date missing",
  },
  {
    key: "promised_wage",
    label: "Promised Wage",
    tier: "required",
    weight: 3,
    group: "wages",
    conflictSensitive: true,
    missingChipLabel: "Promised wage missing",
  },
  {
    key: "complaint_description",
    label: "Complaint Description",
    tier: "required",
    weight: 3,
    group: "evidence_next",
    conflictSensitive: false,
    missingChipLabel: "Complaint summary missing",
  },

  // Important fields (weight 2)
  {
    key: "worker_contact",
    label: "Worker Contact",
    tier: "important",
    weight: 2,
    group: "worker",
    conflictSensitive: false,
    missingChipLabel: "Worker phone missing",
  },
  {
    key: "contractor_contact",
    label: "Contractor Contact",
    tier: "important",
    weight: 2,
    group: "contractor_work",
    conflictSensitive: false,
    missingChipLabel: "Contractor phone missing",
  },
  {
    key: "workplace",
    label: "Worksite / Workplace",
    tier: "important",
    weight: 2,
    group: "contractor_work",
    conflictSensitive: true,
    missingChipLabel: "Worksite missing",
  },
  {
    key: "work_end_date",
    label: "Work End Date",
    tier: "important",
    weight: 2,
    group: "contractor_work",
    conflictSensitive: true,
    missingChipLabel: "End date missing",
  },
  {
    key: "wage_frequency",
    label: "Wage Frequency",
    tier: "important",
    weight: 2,
    group: "wages",
    conflictSensitive: true,
    missingChipLabel: "Wage frequency missing",
  },
  {
    key: "amount_received",
    label: "Amount Received",
    tier: "important",
    weight: 2,
    group: "wages",
    conflictSensitive: true,
    missingChipLabel: "Amount paid missing",
  },
  {
    key: "amount_owed",
    label: "Amount Owed",
    tier: "important",
    weight: 2,
    group: "wages",
    conflictSensitive: true,
    missingChipLabel: "Amount owed missing",
  },
  {
    key: "last_payment_date",
    label: "Last Payment Date",
    tier: "important",
    weight: 2,
    group: "wages",
    conflictSensitive: true,
    missingChipLabel: "Last payment date missing",
  },
  {
    key: "evidence_available",
    label: "Evidence Available",
    tier: "important",
    weight: 2,
    group: "evidence_next",
    conflictSensitive: false,
    missingChipLabel: "Evidence check missing",
  },
  {
    key: "requested_assistance",
    label: "Requested Assistance",
    tier: "important",
    weight: 2,
    group: "evidence_next",
    conflictSensitive: false,
    missingChipLabel: "Requested assistance missing",
  },

  // Optional fields (weight 1)
  {
    key: "witnesses",
    label: "Witnesses",
    tier: "optional",
    weight: 1,
    group: "evidence_next",
    conflictSensitive: false,
    missingChipLabel: "Witnesses not noted",
  },
  {
    key: "timeline_events",
    label: "Additional Timeline Events",
    tier: "optional",
    weight: 1,
    group: "evidence_next",
    conflictSensitive: false,
    missingChipLabel: "Timeline notes missing",
  },
];

export const FIELD_SPEC_MAP: Record<FieldKey, FieldSpec> = Object.fromEntries(
  FIELD_SPECS.map((spec) => [spec.key, spec])
) as Record<FieldKey, FieldSpec>;

export function isValidFieldKey(key: string): key is FieldKey {
  return key in FIELD_SPEC_MAP;
}

export type CaseDetailCategoryId =
  | "worker"
  | "employment"
  | "wages"
  | "complaint_evidence";

export interface CaseDetailCategorySpec {
  id: CaseDetailCategoryId;
  title: string;
  description: string;
  fieldKeys: ReadonlyArray<FieldKey>;
}

export const CASE_DETAIL_CATEGORIES: ReadonlyArray<CaseDetailCategorySpec> = [
  {
    id: "worker",
    title: "Worker Details",
    description: "Identity, location, and worker contact details.",
    fieldKeys: ["worker_name", "worker_location", "worker_contact"],
  },
  {
    id: "employment",
    title: "Employment Details",
    description: "Contractor or employer, role, worksite, and dates of work.",
    fieldKeys: [
      "employer_contractor",
      "contractor_contact",
      "job_type",
      "workplace",
      "work_start_date",
      "work_end_date",
    ],
  },
  {
    id: "wages",
    title: "Wages & Payments",
    description: "Promised wage terms, payments received, and unpaid balance.",
    fieldKeys: [
      "promised_wage",
      "wage_frequency",
      "amount_received",
      "amount_owed",
      "last_payment_date",
    ],
  },
  {
    id: "complaint_evidence",
    title: "Complaint & Evidence",
    description: "Summary of complaint, supporting proof, and requested help.",
    fieldKeys: [
      "complaint_description",
      "evidence_available",
      "requested_assistance",
      "witnesses",
      "timeline_events",
    ],
  },
];
