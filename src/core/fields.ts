import { FieldKey, FieldSpec } from "./types";

export const FIELD_SPECS: FieldSpec[] = [
  // Required — weight 3 (7 fields)
  {
    key: "worker_name",
    label: "Worker name",
    tier: "required",
    weight: 3,
    group: "worker",
    placeholder: "e.g., Ramesh Naik",
    missingChipLabel: "Worker name missing",
  },
  {
    key: "worker_location",
    label: "Worker location",
    tier: "required",
    weight: 3,
    group: "worker",
    placeholder: "e.g., Madhapur, Hyderabad",
    missingChipLabel: "Worker location missing",
  },
  {
    key: "employer_contractor",
    label: "Employer / contractor",
    tier: "required",
    weight: 3,
    group: "contractor_work",
    placeholder: "e.g., Venkat Rao (Mesthri)",
    conflictSensitive: true,
    missingChipLabel: "Contractor name missing",
  },
  {
    key: "job_type",
    label: "Job type",
    tier: "required",
    weight: 3,
    group: "contractor_work",
    placeholder: "e.g., Construction mason / helper",
    missingChipLabel: "Job type missing",
  },
  {
    key: "work_start_date",
    label: "Work start date",
    tier: "required",
    weight: 3,
    group: "contractor_work",
    placeholder: "e.g., 15 Aug 2026 (or approx. 3 months ago)",
    conflictSensitive: true,
    missingChipLabel: "Work start date unclear",
  },
  {
    key: "promised_wage",
    label: "Promised wage",
    tier: "required",
    weight: 3,
    group: "wages",
    placeholder: "e.g., ₹15,000 / month",
    conflictSensitive: true,
    missingChipLabel: "Promised wage missing",
  },
  {
    key: "complaint_description",
    label: "Complaint description",
    tier: "required",
    weight: 3,
    group: "evidence_next",
    placeholder: "Short summary of wage/contractor dispute",
    missingChipLabel: "Complaint summary missing",
  },

  // Important — weight 2 (9 fields)
  {
    key: "worker_contact",
    label: "Worker contact",
    tier: "important",
    weight: 2,
    group: "worker",
    placeholder: "10-digit mobile number",
    missingChipLabel: "Worker phone missing",
  },
  {
    key: "contractor_contact",
    label: "Contractor contact",
    tier: "important",
    weight: 2,
    group: "contractor_work",
    placeholder: "Contractor mobile number",
    missingChipLabel: "Contractor phone missing",
  },
  {
    key: "workplace",
    label: "Workplace / site",
    tier: "important",
    weight: 2,
    group: "contractor_work",
    placeholder: "Site, factory, or household address",
    missingChipLabel: "Workplace missing",
  },
  {
    key: "work_end_date",
    label: "Work end date",
    tier: "important",
    weight: 2,
    group: "contractor_work",
    placeholder: "Last day worked or ongoing",
    conflictSensitive: true,
    missingChipLabel: "Work end date missing",
  },
  {
    key: "amount_received",
    label: "Amount received",
    tier: "important",
    weight: 2,
    group: "wages",
    placeholder: "e.g., ₹5,000",
    conflictSensitive: true,
    missingChipLabel: "Amount received missing",
  },
  {
    key: "amount_owed",
    label: "Amount owed",
    tier: "important",
    weight: 2,
    group: "wages",
    placeholder: "e.g., ₹40,000",
    conflictSensitive: true,
    missingChipLabel: "Amount owed missing",
  },
  {
    key: "last_payment_date",
    label: "Last payment date",
    tier: "important",
    weight: 2,
    group: "wages",
    placeholder: "e.g., 10 Oct 2026",
    conflictSensitive: true,
    missingChipLabel: "Last payment date missing",
  },
  {
    key: "evidence_available",
    label: "Evidence available",
    tier: "important",
    weight: 2,
    group: "evidence_next",
    placeholder: "WhatsApp chats, UPI receipts, muster roll",
    missingChipLabel: "Evidence / proof missing",
  },
  {
    key: "requested_assistance",
    label: "Requested assistance",
    tier: "important",
    weight: 2,
    group: "evidence_next",
    placeholder: "e.g., Wage recovery mediation / labour notice",
    missingChipLabel: "Requested assistance missing",
  },

  // Optional — weight 1 (2 fields)
  {
    key: "witnesses",
    label: "Witnesses",
    tier: "optional",
    weight: 1,
    group: "evidence_next",
    placeholder: "Co-workers or site supervisor names",
    missingChipLabel: "Witnesses not noted",
  },
  {
    key: "timeline_events",
    label: "Timeline events",
    tier: "optional",
    weight: 1,
    group: "evidence_next",
    placeholder: "Chronological dates & milestones",
    missingChipLabel: "Timeline not noted",
  },
];

export const FIELD_SPEC_MAP: Record<FieldKey, FieldSpec> = FIELD_SPECS.reduce(
  (acc, spec) => {
    acc[spec.key] = spec;
    return acc;
  },
  {} as Record<FieldKey, FieldSpec>
);

export const FIELD_GROUPS: Array<{
  id: FieldSpec["group"];
  title: string;
}> = [
  { id: "worker", title: "Worker Details" },
  { id: "contractor_work", title: "Contractor & Work Period" },
  { id: "wages", title: "Wages & Payments" },
  { id: "evidence_next", title: "Complaint, Evidence & Timeline" },
];
