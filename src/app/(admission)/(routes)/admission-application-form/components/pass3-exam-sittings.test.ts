import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { acceptLine } from "./FormFields"
import { FormStep, STEP_FIELDS } from "../types/form-types"

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8")
const STEPS =
  "src/app/(admission)/(routes)/admission-application-form/components/steps"

describe("what a file field says it accepts", () => {
  /*
   * The passport upload narrowed `accept` to three image types while its hint
   * still read "Max 5MB • Images, PDF, DOC" — it advertised formats the input
   * rejected. B204 ruled the line is always built from the field's own accept
   * and max size, so these cases pin the construction, not the old sentence.
   */
  it("reads the passport's three image types, and not PDF or DOC", () => {
    const line = acceptLine("image/jpeg,image/png,image/webp", 5)

    expect(line).toBe("JPG, PNG, WEBP · up to 5 MB")
    expect(line).not.toMatch(/PDF|DOC/)
  })

  it("uses the drawn format — comma list, middle dot, 'up to n MB'", () => {
    // field-renderer.ts:206-215 — `${accept.join(", ")} · up to ${maxMB} MB`
    expect(acceptLine("image/*,.pdf,.doc,.docx", 5)).toBe(
      "Images, PDF, DOC, DOCX · up to 5 MB"
    )
  })

  it("collapses duplicates rather than repeating a label", () => {
    expect(acceptLine("image/jpeg,image/jpg", 5)).toBe("JPG · up to 5 MB")
  })

  it("degrades an unmapped type to its own subtype instead of dropping it", () => {
    // Under-promising is as wrong as over-promising: a dropped type reads as
    // "not accepted" to someone holding that file.
    expect(acceptLine("image/heic", 5)).toBe("HEIC · up to 5 MB")
    expect(acceptLine(".rtf", 2)).toBe("RTF · up to 2 MB")
  })

  it("carries the field's own size, not a hardcoded 5", () => {
    expect(acceptLine("application/pdf", 12)).toBe("PDF · up to 12 MB")
  })
})

describe("the sittings question moved with its step mapping", () => {
  /*
   * B204 pass 3 moved "How many sittings?" to the exam step. STEP_FIELDS is
   * what routes a failed field to a step the applicant can fix it on, so if
   * the mapping and the control ever part company the applicant is sent to a
   * step that does not hold the field — the B203 defect, re-made.
   */
  it("routes combined_result to the exam step", () => {
    expect(STEP_FIELDS[FormStep.EXAM_SITTING]).toContain("combined_result")
  })

  it("no longer routes it to the qualification step", () => {
    expect(STEP_FIELDS[FormStep.QUALIFICATION_FIELDS]).not.toContain(
      "combined_result"
    )
    // Control: that step still owns the question it does ask.
    expect(STEP_FIELDS[FormStep.QUALIFICATION_FIELDS]).toContain(
      "awaiting_result"
    )
  })

  it("renders the control in the step its mapping names", () => {
    const exam = read(`${STEPS}/ExamSittingStep.tsx`)
    const qualification = read(`${STEPS}/QualificationFieldsStep.tsx`)

    expect(exam).toMatch(/name="combined_result"/)
    expect(qualification).not.toMatch(/name="combined_result"/)
  })

  it("asks it as the drawn radio pair, with the ruled labels", () => {
    const exam = read(`${STEPS}/ExamSittingStep.tsx`)

    expect(exam).toContain("<FormRadioPair")
    expect(exam).toContain("How many sittings?")
    expect(exam).toContain("One sitting")
    expect(exam).toContain("Two sittings (combined)")
  })
})

describe("the exam step's ruled details", () => {
  const exam = read(`${STEPS}/ExamSittingStep.tsx`)

  it("keeps the year newest-first", () => {
    // Already true before pass 3: the generator counts DOWN from the end year.
    expect(exam).toMatch(/for \(let y = endYear; y >= startYear; y--\)/)
  })

  it("lays the sitting out three across from 640px, stacked below", () => {
    // `sm:` is 640px, so this IS the ruled breakpoint.
    expect(exam.match(/grid gap-4 sm:grid-cols-3/g)?.length).toBe(2)
  })

  it("honours prefers-reduced-motion on the revealed second sitting", () => {
    expect(exam).toContain("useReducedMotion")
    expect(exam).toMatch(/initial=\{reduceMotion \? false :/)
  })

  it("carries the ruled copy for both states", () => {
    expect(exam).toContain("Your application isn&apos;t complete until you do.")
    expect(exam).toContain("Your results are combined from the two.")
  })
})
