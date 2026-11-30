import { z } from "zod";
import { FieldKey, isValidFieldKey } from "@/core/fields";

export const intakeLanguageSchema = z.enum([
  "auto",
  "te-en",
  "hi-en",
  "ta-en",
  "en",
]);

export const segmentLanguageCodeSchema = z.enum([
  "en-IN",
  "hi-IN",
  "te-IN",
  "ta-IN",
]);

export const speakerRoleSchema = z.enum(["caller", "caseworker"]);

export const createCaseSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  caseworkerName: z.string().trim().min(1).max(100).optional(),
  language: intakeLanguageSchema.optional(),
});

export const updateCaseSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    caseworkerName: z.string().trim().min(1).max(100).optional(),
    language: intakeLanguageSchema.optional(),
    consented: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update the case.",
  });

export const addSegmentSchema = z.object({
  speaker: speakerRoleSchema.default("caller"),
  languageCode: segmentLanguageCodeSchema.optional(),
  text: z
    .string()
    .trim()
    .min(1, "Transcript text cannot be empty.")
    .max(10000, "Transcript segment is too long (max 10,000 characters)."),
  originalText: z.string().trim().max(10000).optional(),
  confidence: z.number().min(0).max(1).optional(),
  sourceType: z.enum(["manual", "stt", "seed"]).optional(),
});

export const updateSegmentSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Transcript text cannot be empty.")
    .max(10000, "Transcript segment is too long (max 10,000 characters)."),
});

export const sttModeSchema = z.enum(["transcribe", "codemix"]);

export const sttLanguageHintSchema = z.enum([
  "auto",
  "en-IN",
  "hi-IN",
  "te-IN",
  "ta-IN",
]);

export const transcribeMetadataSchema = z.object({
  speaker: speakerRoleSchema.default("caller"),
  mode: sttModeSchema.default("transcribe"),
  languageCode: sttLanguageHintSchema.default("auto"),
  durationSeconds: z.coerce
    .number()
    .gt(0, "Recording duration must be greater than zero.")
    .max(185, "Recording exceeds the 3-minute limit per segment.")
    .optional(),
  previewOnly: z
    .preprocess((val) => val === "true" || val === true, z.boolean())
    .optional()
    .default(false),
  asyncBatch: z
    .preprocess((val) => val === "true" || val === true, z.boolean())
    .optional()
    .default(false),
});

export const editFactSchema = z.object({
  fieldKey: z
    .string()
    .refine((val): val is FieldKey => isValidFieldKey(val), {
      message: "Invalid fieldKey.",
    })
    .optional(),
  displayValue: z
    .string()
    .trim()
    .min(1, "Fact value cannot be empty.")
    .max(1000, "Fact value is too long."),
});

export const verifyFactSchema = z.object({
  basis: z
    .string()
    .trim()
    .min(3, "Verification basis must be at least 3 characters.")
    .max(500, "Verification basis is too long."),
  verifiedBy: z.string().trim().min(1).max(100).optional(),
});

export const resolveConflictSchema = z.object({
  chosenFactId: z.string().trim().min(1).nullable().optional(),
  resolvedValue: z
    .string()
    .trim()
    .min(1, "Resolved value cannot be empty.")
    .max(1000, "Resolved value is too long."),
  reason: z
    .string()
    .trim()
    .min(3, "Resolution reason must be at least 3 characters.")
    .max(500, "Resolution reason is too long."),
  resolvedBy: z.string().trim().min(1).max(100).optional(),
});

export const approveCaseSchema = z.object({
  approverName: z
    .string()
    .trim()
    .min(2, "Approver name must be at least 2 characters.")
    .max(100, "Approver name is too long."),
  confirmed: z.literal(true, {
    errorMap: () => ({
      message: "Explicit approval confirmation is required.",
    }),
  }),
  overrideReason: z.string().trim().max(500).optional(),
});

export const reopenCaseSchema = z.object({
  reopenedBy: z.string().trim().min(1).max(100).optional(),
  reason: z.string().trim().max(500).optional(),
});

export const exportCaseSchema = z.object({
  format: z.enum(["json", "pdf"]).default("json"),
  exportedBy: z.string().trim().min(1).max(100).optional(),
});
