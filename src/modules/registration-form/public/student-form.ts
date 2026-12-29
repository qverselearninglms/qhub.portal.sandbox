import { fmtDayYear } from "@/lib/datetime"

import {
  type Answer,
  type RenderableField,
  visibleFields,
} from "../components/field-renderer"
import {
  isFirstChoiceProgramme,
  isSecondChoiceProgramme,
} from "../components/programme-control"
import {
  type AnswerRefusal,
  type CheckContext,
  checkAnswer,
} from "./answer-check"
import type { PublicStep } from "./types"

/**
 * THE STUDENT'S WAY THROUGH THE FORM — S9B.3, canvas
 * `Registration Form.dc.html:245-265`.
 *
 * ===================================================================
 * PURE, FOR THE REASON THE NOTICE MODULE IS
 * ===================================================================
 * The strip, the headings, the gate and the review listing are all decidable
 * from the payload and the answers, so they are decided here and the component
 * around them stays thin — the user has said this page moves to the site each
 * school gets at sign-up.
 *
 * ===================================================================
 * THE REVIEW STEP IS THE LAST STEP, NOT A SEPARATE PHASE
 * ===================================================================
 * The canvas appends "Review & submit" to the step labels and indexes it at
 * `R` (`:248`, `step === R`), so a form with three steps has four. That is
 * worth following rather than tidying: the strip, the step number line and the
 * back button all count it, and a separate phase would need each of them to
 * know about both.
 *
 * WHAT IS NOT HERE: the fee quote, the discount code and the payment, which
 * the canvas draws on the same review step (`:255-257`, `qNow`, `codeV`,
 * `codeGo`). They are the submit slice — this one gets the student to the
 * review with their answers checked.
 */

/** The review step's own two strings, which no step row supplies. */
export const REVIEW_TITLE = "Review & submit"

export const REVIEW_DESCRIPTION =
  "Check everything, then submit. You can't change your answers afterwards without contacting the registry."

/** Drawn when answers were found on the device (`:69`). */
export const RESUMED_SAID =
  "Welcome back — we kept what you'd entered on this device."

export const START_OVER_LABEL = "Start over"

/** One row of the progress strip (`:56-66`). */
export type ProgressRow = {
  label: string
  /** The bar's colour — the brand up to and including the current step. */
  bar: string
  color: string
  weight: number
  /**
   * Whether this step can be jumped to.
   *
   * ONLY AS FAR AS THE STUDENT HAS BEEN, which is the canvas's `i <= reached`
   * where `reached` is the furthest step they have opened (`:247`). Forward is
   * not navigation — it would skip the gate that the Continue button is.
   */
  reachable: boolean
}

/** The labels across the strip: every step, then the review (`:248`). */
export function stepLabels(steps: PublicStep[]): string[] {
  return steps.map((step) => step.title).concat([REVIEW_TITLE])
}

/**
 * The strip, as the canvas colours it.
 *
 * THE CURRENT AND THE COMPLETED BARS ARE THE SAME COLOUR — `i < step ? brand
 * : i === step ? brand : line` (`:249`), which is two arms with one answer.
 * Written as the one condition it is, with the drawn form recorded here so the
 * next reader does not take it for a simplification.
 */
export function progressStrip(
  labels: string[],
  step: number,
  reached: number,
  brand: string
): ProgressRow[] {
  return labels.map((label, index) => ({
    label,
    bar: index <= step ? brand : "var(--line-strong)",
    color:
      index === step
        ? "var(--txt)"
        : index < step
          ? "var(--txt2)"
          : "var(--txt4)",
    weight: index === step ? 600 : 500,
    reachable: index <= Math.max(step, reached),
  }))
}

/** "STEP 2 OF 4" — the review step counted among them (`:252`). */
export function stepNumberSaid(step: number, steps: number): string {
  const total = steps + 1

  return `STEP ${Math.min(step + 1, total)} OF ${total}`
}

/** The heading above the questions, or the review step's own (`:253`). */
export function stepHeading(
  steps: PublicStep[],
  step: number
): { title: string; description: string | null } {
  if (step >= steps.length) {
    return { title: REVIEW_TITLE, description: REVIEW_DESCRIPTION }
  }

  const current = steps[step]

  return {
    title: current.title,
    /* An empty description is no description — `stepDescOn: !!steps[step].desc`. */
    description:
      (current.description ?? "") === "" ? null : current.description,
  }
}

/**
 * Every field on the form, across every step.
 *
 * NEEDED BECAUSE A CONDITION CAN POINT ACROSS STEPS. `visibleFields` resolves
 * `condition.fieldId` against an index it is given, so passing one step's own
 * fields would make a question conditional on an EARLIER step's answer
 * invisible for ever — its source would not be in the index, and an
 * unanswered source shows nothing. The builder's inspector lets a condition
 * name any field on the form, so the index has to be the whole form.
 */
export function allFields(steps: PublicStep[]): RenderableField[] {
  return steps.flatMap((step) => step.fields)
}

/**
 * The fields this step actually asks, conditionals resolved.
 *
 * `visibleFields` IS THE BUILDER'S OWN, reused rather than reimplemented: the
 * preview draws the draft through it and the student's form has to agree with
 * the preview, or a registrar checks a form that behaves differently from the
 * one students meet.
 */
export function fieldsOn(
  steps: PublicStep[],
  step: number,
  answers: Map<number, Answer>
): RenderableField[] {
  if (step >= steps.length) {
    return []
  }

  return visibleFields(allFields(steps), steps[step].fields, answers)
}

/**
 * Every refused answer on one step, by field id.
 *
 * THE CONSENT BOX BELONGS TO THE REVIEW STEP. It sits outside the steps in the
 * payload, and the canvas counts it as the review step's only checkable field
 * (`stepErrs`, `:246` — `i >= R ? (errOf(form.consent) ? 1 : 0) : …`). A
 * student cannot submit without it, so the gate has to be somewhere, and the
 * review step is where the box is drawn.
 */
export function stepRefusals(
  steps: PublicStep[],
  step: number,
  answers: Map<number, Answer>,
  consent: RenderableField | null,
  context: CheckContext
): Map<number, AnswerRefusal> {
  const refusals = new Map<number, AnswerRefusal>()

  const checkable =
    step >= steps.length
      ? consent === null
        ? []
        : [consent]
      : fieldsOn(steps, step, answers)

  for (const field of checkable) {
    const refusal = checkAnswer(field, answers.get(field.id), context)

    if (refusal !== null) {
      refusals.set(field.id, refusal)
    }
  }

  secondChoiceRefusals(steps, checkable, answers, refusals)

  return refusals
}

/**
 * B224 ask 5 — "Refused when it equals the first choice."
 *
 * ⚠ RAISED HERE AND NOT IN `checkAnswer`, which is the one rule in this module
 * that is about two answers rather than one. `checkAnswer` is handed a field
 * and its own value; it has no way to know what the first choice says, and
 * giving it one would mean every per-field rule could silently start depending
 * on every other answer.
 *
 * THE FIRST CHOICE IS SOUGHT ACROSS EVERY STEP, not only this one. The seed
 * puts both programme questions on "Programme choice" together, but a registrar
 * may move either, and a refusal that quietly stopped applying because someone
 * dragged a question to another step is the kind of rule that is worse than
 * none.
 *
 * ⚠ AND ONLY A REFUSAL ON THE SECOND CHOICE, never on the first. Both hold the
 * same name, so "they are equal" is symmetric and the code would fit either —
 * but the ruling's sentence is "Choose a different programme from your first
 * choice", which is an instruction to the person who answered the second one.
 * Refusing the first choice as well would tell an applicant to change the
 * answer the sentence tells them to keep.
 *
 * AN UNANSWERED SECOND CHOICE IS NOT A MATCH. It is optional (B224 ask 5:
 * "type `programme`, optional"), and an empty answer equals an empty first
 * choice trivially — which would refuse every applicant who has answered
 * neither question yet.
 */
function secondChoiceRefusals(
  steps: PublicStep[],
  checkable: RenderableField[],
  answers: Map<number, Answer>,
  refusals: Map<number, AnswerRefusal>
): void {
  const first = steps
    .flatMap((each) => each.fields)
    .find(isFirstChoiceProgramme)

  if (first === undefined) {
    return
  }

  const held = answers.get(first.id)
  const chosen = typeof held === "string" ? held.trim() : ""

  if (chosen === "") {
    return
  }

  for (const field of checkable) {
    if (!isSecondChoiceProgramme(field)) {
      continue
    }

    const second = answers.get(field.id)
    const value = typeof second === "string" ? second.trim() : ""

    /*
     * THE FIELD'S OWN REFUSAL WINS. An unanswered required picker is REQUIRED
     * before it is anything else, and overwriting that with this sentence
     * would tell the applicant to change an answer they have not given.
     */
    if (value === "" || refusals.has(field.id)) {
      continue
    }

    if (value === chosen) {
      refusals.set(field.id, { code: "SECOND_CHOICE_SAME_AS_FIRST" })
    }
  }
}

/**
 * The banner above a step whose answers are not ready (`:254`).
 *
 * SINGULAR AND PLURAL ARE BOTH DRAWN, and the count is the number of refused
 * fields rather than of refusals — one field can only be refused once.
 */
export function errorBannerSaid(refused: number): string | null {
  if (refused <= 0) {
    return null
  }

  return refused === 1
    ? "One answer needs fixing before you continue."
    : `${refused} answers need fixing before you continue.`
}

/**
 * One answer as the review step lists it (`fmtV`, `:250`).
 *
 * AN UNANSWERED OPTIONAL FIELD READS "—" rather than being left out, because
 * the review is a list of what was asked as well as of what was answered: a
 * student checking their form should see the question they skipped.
 */
export function answerShown(field: RenderableField, value: Answer): string {
  if (field.type === "consent") {
    return value === true ? "Agreed" : "Not agreed"
  }

  if (Array.isArray(value)) {
    return value.length === 0 ? "—" : value.join(", ")
  }

  if (value === undefined || value === null || String(value).trim() === "") {
    return "—"
  }

  const text = String(value)

  /*
   * A DATE IS SHOWN AS A DAY, through the house formatter — which reads the
   * ISO string's own parts, so the day a student picked is the day they are
   * shown. The canvas parses `v + "T12:00"` to dodge the same zone problem;
   * doing no arithmetic at all dodges it outright.
   */
  return field.type === "date" ? fmtDayYear(text) : text
}

/** One step's worth of the review listing (`:256`). */
export type ReviewSection = {
  /** The step this section came from, so its Edit link can go back to it. */
  step: number
  title: string
  rows: Array<{ label: string; value: string }>
}

/**
 * The review listing — every step, every visible answered question.
 *
 * TEXT BLOCKS ARE LEFT OUT (`f.type !== "note"`): they ask nothing, so there
 * is nothing of the student's to check against them.
 */
export function reviewSections(
  steps: PublicStep[],
  answers: Map<number, Answer>
): ReviewSection[] {
  return steps.map((step, index) => ({
    step: index,
    title: step.title,
    rows: visibleFields(allFields(steps), step.fields, answers)
      .filter((field) => field.type !== "note")
      .map((field) => ({
        label: field.label,
        value: answerShown(field, answers.get(field.id)),
      })),
  }))
}

/**
 * Where Continue goes, and whether it may go there.
 *
 * THE GATE IS THE BUTTON, NOT THE STRIP. B94 §15 settled the shape for the
 * programme picker and it generalises: "Continue is NOT disabled — pressing it
 * gives the refusal". So this answers whether the step is clear, and a caller
 * that is not clear marks the step tried and draws the banner rather than
 * greying the control out.
 */
export function stepAfter(step: number, steps: number): number {
  return Math.min(step + 1, steps)
}

export function stepBefore(step: number): number {
  return Math.max(step - 1, 0)
}

/** A step index that exists, whatever was restored from the device. */
export function clampStep(step: number, steps: number): number {
  if (!Number.isFinite(step)) {
    return 0
  }

  return Math.min(Math.max(Math.trunc(step), 0), steps)
}

/**
 * "Saved on this device · 14:05" (`persist`, `:200`).
 *
 * TWO DIGITS EACH, which is the drawn `padStart(2, "0")` — and the local
 * clock, deliberately: it is a statement about this device, so the time it
 * names is the one on the device.
 */
export function savedAtSaid(at: Date): string {
  const hours = String(at.getHours()).padStart(2, "0")
  const minutes = String(at.getMinutes()).padStart(2, "0")

  return `Saved on this device · ${hours}:${minutes}`
}
