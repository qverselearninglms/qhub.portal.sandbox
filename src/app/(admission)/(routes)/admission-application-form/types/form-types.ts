import type { z } from "zod"
import {
  User,
  Heart,
  Users,
  FileText,
  GraduationCap,
  BookOpen,
  FolderOpen,
  Settings,
  CheckCircle,
} from "lucide-react"
import type { ElementType } from "react"
import type {
  personalInfoSchema,
  sponsorInfoSchema,
  nextOfKinSchema,
  documentsSchema,
  qualificationFieldsSchema,
  examSittingSchema,
  qualificationDocumentsSchema,
  programSelectionSchema,
} from "../schema/admission-schema"

// ─── Step Enum ───────────────────────────────────────────────────────────────
export enum FormStep {
  PERSONAL_INFO = 0,
  SPONSOR_INFO = 1,
  NEXT_OF_KIN = 2,
  DOCUMENTS = 3,
  QUALIFICATION_FIELDS = 4,
  EXAM_SITTING = 5,
  QUALIFICATION_DOCUMENTS = 6,
  PROGRAM_SELECTION = 7,
  REVIEW = 8,
}

// ─── Step Configuration ──────────────────────────────────────────────────────
export interface StepConfig {
  id: FormStep
  title: string
  description: string
  icon: ElementType
  isOptional?: boolean
}

export const FORM_STEPS: StepConfig[] = [
  {
    id: FormStep.PERSONAL_INFO,
    title: "Personal Information",
    description: "Basic details about yourself",
    icon: User,
  },
  {
    id: FormStep.SPONSOR_INFO,
    title: "Sponsor Information",
    description: "Details about your sponsor (if applicable)",
    icon: Heart,
    isOptional: true,
  },
  {
    id: FormStep.NEXT_OF_KIN,
    title: "Next of Kin",
    description: "Emergency contact details",
    icon: Users,
  },
  {
    id: FormStep.DOCUMENTS,
    title: "Documents",
    description: "Upload required documents",
    icon: FileText,
  },
  {
    id: FormStep.QUALIFICATION_FIELDS,
    title: "Qualification Information",
    description: "Your academic qualification details",
    icon: GraduationCap,
  },
  {
    id: FormStep.EXAM_SITTING,
    title: "Exam Sitting",
    description: "O-Level examination details",
    icon: BookOpen,
    isOptional: true,
  },
  {
    id: FormStep.QUALIFICATION_DOCUMENTS,
    title: "Qualification Documents",
    description: "Upload your academic qualification documents",
    icon: FolderOpen,
    isOptional: true,
  },
  {
    id: FormStep.PROGRAM_SELECTION,
    title: "Program Selection",
    description: "Choose your desired program",
    icon: Settings,
  },
  {
    id: FormStep.REVIEW,
    title: "Review & Submit",
    description: "Review your application before submitting",
    icon: CheckCircle,
  },
]

export const TOTAL_STEPS = FORM_STEPS.length

// ─── Steps in force ──────────────────────────────────────────────────────────
/**
 * The ordered list of form steps the applicant actually walks — hard-wired.
 *
 * A step registry used to decide this (GET /admissions/config/steps), but the
 * API has no such route: every call failed and this list was always the
 * fallback computed from it — every step that is not optional by design, in
 * the order FORM_STEPS declares them, with REVIEW last as the terminal step.
 * The registry and its admin editor are gone and that fallback is the source.
 *
 * Frozen: this is one shared array handed by identity to the form hook, the
 * step indicator and the review step, so a stray sort/push in any consumer
 * would rewrite the applicant's walk for the rest of the session. The cast
 * keeps the published type FormStep[] for those consumers' props; the freeze
 * is what is enforced, and a mutation throws in strict mode.
 */
export const ACTIVE_FORM_STEPS: FormStep[] = Object.freeze([
  ...FORM_STEPS.filter(
    (step) => step.id !== FormStep.REVIEW && !step.isOptional
  ).map((step) => step.id),
  FormStep.REVIEW,
]) as FormStep[]

// ─── Storage Key ─────────────────────────────────────────────────────────────
export const FORM_STORAGE_KEY = "odl_admission_form"
export const STEP_STORAGE_KEY = "odl_admission_step"

// ─── Default Form Values ─────────────────────────────────────────────────────
export const DEFAULT_FORM_VALUES: FormDefaultValues = {
  nationality: "Nigerian",
  state_of_origin: "",
  lga: "",
  religion: "",
  dob: "",
  gender: "" as "Male" | "Female" | "",
  hometown: "",
  hometown_address: "",
  contact_address: "",
  has_disability: false,
  disability: "None",

  has_sponsor: false,
  sponsor_name: "",
  sponsor_relationship: "",
  sponsor_email: "",
  sponsor_contact_address: "",
  sponsor_phone_number: "",

  next_of_kin_name: "",
  next_of_kin_relationship: "",
  next_of_kin_phone_number: "",
  next_of_kin_address: "",
  next_of_kin_email: "",
  is_next_of_kin_primary_contact: false,
  next_of_kin_alternate_phone_number: "",
  next_of_kin_occupation: "",
  next_of_kin_workplace: "",

  passport: undefined,
  first_school_leaving: undefined,
  o_level: undefined,
  other_documents: undefined,

  combined_result: "",
  awaiting_result: false,

  first_sitting_type: "",
  first_sitting_year: "",
  first_sitting_exam_number: "",
  second_sitting_type: "",
  second_sitting_year: "",
  second_sitting_exam_number: "",

  first_sitting_result: undefined,
  second_sitting_result: undefined,

  programId: 0,
  entryMode: "" as "UTME" | "DIRECT_ENTRY" | "TRANSFER" | "",
  startTerm: "2026/2027 - 100 level - 1st Semester",
  studyMode: "online",

  agreeToTerms: false,
}

// ─── Step Field Mappings ─────────────────────────────────────────────────────
/**
 * The first step a person should be taken to, given the answers that failed.
 *
 * WHY THIS IS A FUNCTION AND NOT THREE LINES IN THE HOOK. Submit validates
 * the WHOLE form from the Review step, so every error it raises belongs to a
 * step that is not on screen. Deciding where to send somebody is the part
 * that can be wrong — an inactive step, a field on no step at all — and the
 * hook it lives in cannot be rendered by this suite (node environment, no
 * React plugin), so a scan of its source is all a test could otherwise hold.
 *
 * Returns undefined when no ACTIVE step owns any of the failing fields, which
 * is the case navigation cannot help with and the caller has to name instead.
 *
 * `activeSteps` is passed in rather than read from `ACTIVE_FORM_STEPS`
 * because which steps are active depends on the applicant: a candidate with
 * no sponsor never sees the sponsor step, and sending them to one they
 * skipped would be worse than saying nothing.
 */
export function firstStepWithError(
  failedFields: ReadonlySet<string>,
  activeSteps: readonly FormStep[]
): FormStep | undefined {
  return activeSteps.find((step) =>
    (STEP_FIELDS[step] ?? []).some((field) => failedFields.has(field))
  )
}

export const STEP_FIELDS: Record<FormStep, string[]> = {
  [FormStep.PERSONAL_INFO]: [
    "nationality",
    "state_of_origin",
    "lga",
    "religion",
    "dob",
    "gender",
    "hometown",
    "hometown_address",
    "contact_address",
    "has_disability",
    "disability",
  ],
  [FormStep.SPONSOR_INFO]: [
    "has_sponsor",
    "sponsor_name",
    "sponsor_relationship",
    "sponsor_email",
    "sponsor_contact_address",
    "sponsor_phone_number",
  ],
  [FormStep.NEXT_OF_KIN]: [
    "next_of_kin_name",
    "next_of_kin_relationship",
    "next_of_kin_phone_number",
    "next_of_kin_address",
    "next_of_kin_email",
    "is_next_of_kin_primary_contact",
    "next_of_kin_alternate_phone_number",
    "next_of_kin_occupation",
    "next_of_kin_workplace",
  ],
  [FormStep.DOCUMENTS]: [
    "passport",
    "first_school_leaving",
    "o_level",
    "other_documents",
  ],
  [FormStep.QUALIFICATION_FIELDS]: ["combined_result", "awaiting_result"],
  [FormStep.EXAM_SITTING]: [
    "first_sitting_type",
    "first_sitting_year",
    "first_sitting_exam_number",
    "second_sitting_type",
    "second_sitting_year",
    "second_sitting_exam_number",
  ],
  [FormStep.QUALIFICATION_DOCUMENTS]: [
    "first_sitting_result",
    "second_sitting_result",
  ],
  [FormStep.PROGRAM_SELECTION]: [
    "programId",
    "entryMode",
    "startTerm",
    "studyMode",
  ],
  [FormStep.REVIEW]: ["agreeToTerms"],
}

// ─── Per-Step Schema Types ───────────────────────────────────────────────────
export type StepSchemaMap = {
  [FormStep.PERSONAL_INFO]: typeof personalInfoSchema
  [FormStep.SPONSOR_INFO]: typeof sponsorInfoSchema
  [FormStep.NEXT_OF_KIN]: typeof nextOfKinSchema
  [FormStep.DOCUMENTS]: typeof documentsSchema
  [FormStep.QUALIFICATION_FIELDS]: typeof qualificationFieldsSchema
  [FormStep.EXAM_SITTING]: typeof examSittingSchema
  [FormStep.QUALIFICATION_DOCUMENTS]: typeof qualificationDocumentsSchema
  [FormStep.PROGRAM_SELECTION]: typeof programSelectionSchema
  [FormStep.REVIEW]: z.ZodObject<{ agreeToTerms: z.ZodBoolean }>
}

// ─── Form Default Values Type ────────────────────────────────────────────────
export interface FormDefaultValues {
  nationality: string
  state_of_origin: string
  lga: string
  religion: string
  dob: string
  gender: "Male" | "Female" | ""
  hometown: string
  hometown_address: string
  contact_address: string
  has_disability: boolean
  disability: string

  has_sponsor: boolean
  sponsor_name: string
  sponsor_relationship: string
  sponsor_email: string
  sponsor_contact_address: string
  sponsor_phone_number: string

  next_of_kin_name: string
  next_of_kin_relationship: string
  next_of_kin_phone_number: string
  next_of_kin_address: string
  next_of_kin_email: string
  is_next_of_kin_primary_contact: boolean
  next_of_kin_alternate_phone_number: string
  next_of_kin_occupation: string
  next_of_kin_workplace: string

  passport: File | undefined
  first_school_leaving: File | undefined
  o_level: File | undefined
  other_documents: File[] | undefined

  combined_result: "" | "single_result" | "combined_result"
  awaiting_result: boolean

  first_sitting_type: string
  first_sitting_year: string
  first_sitting_exam_number: string
  second_sitting_type: string
  second_sitting_year: string
  second_sitting_exam_number: string

  first_sitting_result: File | undefined
  second_sitting_result: File | undefined

  programId: number
  entryMode: "UTME" | "DIRECT_ENTRY" | "TRANSFER" | ""
  startTerm: string
  studyMode: "online" | "offline"

  agreeToTerms: boolean
}

// ─── Step Component Props ────────────────────────────────────────────────────
export interface StepComponentProps {
  onNext: () => void
  onPrev: () => void
  isFirst: boolean
  isLast: boolean
}
