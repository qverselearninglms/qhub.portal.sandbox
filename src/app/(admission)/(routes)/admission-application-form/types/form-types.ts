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
/**
 * What each field is CALLED, in the words the form itself uses.
 *
 * An applicant was shown "first_sitting_type, first_sitting_year,
 * first_sitting_exam_number, first_sitting_result" and asked to fix it. Those
 * are column names. Nobody outside this repository has ever seen them, and
 * the one place they are already written in English is the step that collects
 * them — ExamSittingStep draws "Exam Type", "Year", "Exam Number" — so these
 * are those labels, not new copy invented for an error message.
 *
 * Every field in STEP_FIELDS has an entry. `labelFor` falls back to a
 * de-underscored version rather than throwing, because a message that reads
 * slightly wrong beats a submit button that explodes; the test below holds the
 * map complete so the fallback stays unreached.
 */
/**
 * The steps THIS applicant walks, given what they have answered so far.
 *
 * ===================================================================
 * AN APPLICANT WHO HAD THEIR RESULT COULD NOT SUBMIT AT ALL
 * ===================================================================
 * `ACTIVE_FORM_STEPS` drops every step marked `isOptional`, which is three of
 * them — Sponsor, Exam Sitting and Qualification Documents — permanently and
 * for everybody. But the server requires the exam-sitting fields whenever the
 * applicant is NOT awaiting a result (`CreateApplicationRequest`'s after-hook:
 * "This field is required unless a result is still awaited", plus the result
 * FILE), and the form's own schema says the same thing at the same condition.
 *
 * So anybody who ticked "I have my result" was asked for four answers the
 * walk gave them no screen to enter, and the submit button could not be made
 * to work by any sequence of actions. That is the defect reported from the
 * field as "submission keeps saying to review all errors".
 *
 * The three screens were never missing: ExamSittingStep,
 * QualificationDocumentsStep and SponsorInfoStep are all built and drawn. Only
 * the walk refused to visit them.
 *
 * ===================================================================
 * WHY THIS IS NOT THE STEP REGISTRY COMING BACK
 * ===================================================================
 * The six-step walk was hard-wired deliberately: /admissions/config/steps was
 * never a route on the API, so the registry service that fetched it failed
 * every time and handed the indicator an empty list. `payment-path.test.ts`
 * pins that lesson as `not.toContain("admissionConfig")` and
 * `not.toContain("getActiveFormSteps")`, and BOTH still hold — this asks no
 * one for anything. Its inputs are two answers already in the form, which the
 * applicant typed and which are collected on a step that is always in force.
 *
 * The conditions are the SERVER'S, copied from the validator rather than
 * chosen here: a sponsor's details when there is a sponsor, and the sitting
 * fields unless a result is awaited.
 *
 * Returned FROZEN, for the reason the pinned test gives: the hook hands this
 * to the page, the step indicator and the review step, and a stray push or
 * sort in any of them would otherwise rewrite the applicant's walk.
 */
export function stepsInForce(answers: {
  hasSponsor?: boolean | null
  awaitingResult?: boolean | null
}): FormStep[] {
  const inForce = (step: FormStep): boolean => {
    switch (step) {
      case FormStep.SPONSOR_INFO:
        return answers.hasSponsor === true

      /*
       * `!== true` and not `=== false`: the checkbox defaults to false but
       * reads `undefined` before the form has loaded its saved values, and an
       * applicant mid-restore must not briefly lose the two steps they are
       * about to need.
       */
      case FormStep.EXAM_SITTING:
      case FormStep.QUALIFICATION_DOCUMENTS:
        return answers.awaitingResult !== true

      default:
        return true
    }
  }

  return Object.freeze([
    ...FORM_STEPS.filter(
      (step) => step.id !== FormStep.REVIEW && inForce(step.id)
    ).map((step) => step.id),
    FormStep.REVIEW,
  ]) as FormStep[]
}

export const FIELD_LABELS: Record<string, string> = {
  // Personal information
  nationality: "Nationality",
  state_of_origin: "State of origin",
  lga: "Local government area",
  religion: "Religion",
  dob: "Date of birth",
  gender: "Gender",
  hometown: "Hometown",
  hometown_address: "Hometown address",
  contact_address: "Contact address",
  has_disability: "Whether you have a disability",
  disability: "Disability details",

  // Sponsor
  has_sponsor: "Whether you have a sponsor",
  sponsor_name: "Sponsor's name",
  sponsor_relationship: "Sponsor's relationship to you",
  sponsor_email: "Sponsor's email address",
  sponsor_contact_address: "Sponsor's address",
  sponsor_phone_number: "Sponsor's phone number",

  // Next of kin
  next_of_kin_name: "Next of kin's name",
  next_of_kin_relationship: "Next of kin's relationship to you",
  next_of_kin_phone_number: "Next of kin's phone number",
  next_of_kin_address: "Next of kin's address",
  next_of_kin_email: "Next of kin's email address",
  is_next_of_kin_primary_contact:
    "Whether your next of kin is your main contact",
  next_of_kin_alternate_phone_number: "Next of kin's other phone number",
  next_of_kin_occupation: "Next of kin's occupation",
  next_of_kin_workplace: "Next of kin's place of work",

  // Documents
  passport: "Passport photograph",
  first_school_leaving: "First school leaving certificate",
  o_level: "O'level certificate",
  other_documents: "Other documents",

  // Qualification
  combined_result: "Whether your result is combined",
  awaiting_result: "Whether you are still awaiting your result",

  // Exam sittings — labels as ExamSittingStep draws them
  first_sitting_type: "Exam type",
  first_sitting_year: "Exam year",
  first_sitting_exam_number: "Exam number",
  second_sitting_type: "Second sitting exam type",
  second_sitting_year: "Second sitting exam year",
  second_sitting_exam_number: "Second sitting exam number",

  // Qualification documents
  first_sitting_result: "Exam result upload",
  second_sitting_result: "Second sitting result upload",

  // Programme
  programId: "Programme",
  entryMode: "Entry mode",
  startTerm: "Start term",
  studyMode: "Study mode",

  // Review
  agreeToTerms: "Agreement to the terms",
}

/** The field's English name, or a readable fallback if it somehow has none. */
export function labelFor(field: string): string {
  return (
    FIELD_LABELS[field] ??
    field.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())
  )
}

/**
 * "Exam type, Exam year and Exam number" — a list a person can read aloud.
 *
 * Joining with commas alone gives "a, b, c", which reads like a database row.
 * The last separator is "and", and two items take no comma at all.
 */
export function sentenceList(items: readonly string[]): string {
  if (items.length === 0) return ""
  if (items.length === 1) return items[0]!

  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1]!
}

/**
 * B219 §25 ask 5c's foot line: "Check the {n} answers marked in red."
 *
 * ONE STEP'S ERRORS, NOT THE FORM'S. The sentence says "marked in red", which
 * is a claim about what the applicant can SEE — and they can only see this
 * step. Counting the whole form would send somebody hunting a red border three
 * steps back that is not on their screen.
 *
 * NULL WHEN THERE IS NOTHING TO CHECK, rather than a zero sentence: the line
 * exists to point at marks, and "Check the 0 answers marked in red" is the
 * classic empty-count bug.
 *
 * THE COUNT IS OF FIELDS, so it agrees with the borders. `errors` can carry
 * nested keys for array fields, and the step's own field list is what decides
 * what belongs to this step — the same list `firstStepWithError` uses, so the
 * two cannot disagree about which step a failure is on.
 */
export function answersMarkedInRed(
  step: FormStep,
  failedFields: ReadonlySet<string>
): string | null {
  const n = (STEP_FIELDS[step] ?? []).filter((field) =>
    failedFields.has(field)
  ).length

  if (n === 0) return null

  return `Check the ${n} ${n === 1 ? "answer" : "answers"} marked in red.`
}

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
  [FormStep.QUALIFICATION_FIELDS]: ["awaiting_result"],
  /*
   * `combined_result` moved here from QUALIFICATION_FIELDS with B204's pass 3,
   * which puts the sittings question at the top of this step. This mapping is
   * what routes a failed field to the step that can fix it, so it has to move
   * with the control or the applicant gets an error on a step that no longer
   * holds the field.
   *
   * Safe because the conditions are exact complements: the schema requires
   * `combined_result` only under `if (!data.awaiting_result)`, and this step
   * renders fields only when `awaiting_result` is false.
   */
  [FormStep.EXAM_SITTING]: [
    "combined_result",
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
