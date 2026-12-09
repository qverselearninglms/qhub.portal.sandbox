import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The applicant's path through process-admission, now that the admission step
 * registry is gone.
 *
 * /admissions/config/steps was never a route on the API, so every call the
 * registry service made failed: the step indicator was handed an empty list
 * and drew nothing, and the application form always fell back to its
 * non-optional steps. The steps are hard-wired now, and this suite holds the
 * money path that runs through them — the applicant still reaches the
 * acceptance and tuition steps, each initiate still names the chosen amount,
 * and the gateway still returns the payer to a verify page that ships.
 *
 * Assertions on a page's own wiring read its source rather than render it:
 * this suite runs in the node environment vitest.config.ts pins, and no React
 * plugin can install against this dependency tree (see the comment there).
 * That is also why the file is .test.ts — the config's include is
 * src/**\/*.test.ts, so a .tsx sibling would never run at all.
 */

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import { DEFAULT_ADMISSION_STEPS, sortByOrder } from "@/lib/admissionConfig"
import { ADMISSION_CALLBACK_PATH } from "@/lib/payment-callback"
import { admissionService } from "../../services/admissionService"
import { useAdmissionStore } from "../../store/admissionStore"
import { AdmissionStep } from "../../types/admission"
import type { AdmissionStudent } from "../../types/admission"
import {
  ACTIVE_FORM_STEPS,
  stepsInForce,
  FormStep,
} from "../admission-application-form/types/form-types"

const SRC = path.resolve(process.cwd(), "src")
const ADMISSION = path.join(SRC, "app", "(admission)")
const read = (...segments: string[]) =>
  readFileSync(path.join(...segments), "utf8")

const page = read(ADMISSION, "(routes)", "process-admission", "page.tsx")
const formHook = read(
  ADMISSION,
  "(routes)",
  "admission-application-form",
  "hooks",
  "useAdmissionForm.ts"
)

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sources(full)
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")
      ? [full]
      : []
  })
}

/* ------------------------------------------------------------------ */

describe("the process steps the page draws", () => {
  const processSteps = sortByOrder(
    DEFAULT_ADMISSION_STEPS.filter((step) => step.group === "PROCESS")
  )

  it("is the hard-wired default list, in the order it is drawn in", () => {
    expect(processSteps.map((step) => step.key)).toEqual([
      "APPLICATION_PAYMENT",
      "APPLICATION_FORM",
      "ADMISSION_STATUS",
      "ACCEPTANCE_FEE",
      "TUITION_PAYMENT",
      "COMPLETED",
    ])
    expect(processSteps.map((step) => step.label)).toEqual([
      "Application Fee",
      "Application Form",
      "Admission Status",
      "Acceptance Fee",
      "Tuition Payment",
      "Completed",
    ])
  })

  it("keeps every step the indicator can show: none is off", () => {
    // AdmissionStepIndicator drops a slot whose row is neither enabled nor
    // required, so a default that is off would silently vanish from the rail.
    for (const step of processSteps) {
      expect(step.enabled || step.required, step.key).toBe(true)
    }
  })

  it("is what the page hands the indicator — never an empty list again", () => {
    expect(page).toMatch(/const PROCESS_STEPS = sortByOrder\(/)
    expect(page).toMatch(
      /DEFAULT_ADMISSION_STEPS\.filter\(\(step\) => step\.group === "PROCESS"\)/
    )
    expect(page).toContain("stepDefinitions={PROCESS_STEPS}")
    expect(page).not.toMatch(/stepDefinitions=\{(\[\]|admissionConfig)/)
  })
})

describe("the admission step registry", () => {
  it("is gone: the service that called the route that never existed", () => {
    expect(existsSync(path.join(SRC, "services", "admissionStepsApi.ts"))).toBe(
      false
    )
  })

  it("has no editor left, and no way to reach one", () => {
    const editor = path.join(
      SRC,
      "app",
      "(dashboard)",
      "admin",
      "(routes)",
      "configurations",
      "admission-config"
    )

    expect(existsSync(editor)).toBe(false)
    expect(read(SRC, "config", "nav.config.ts")).not.toContain(
      "/admin/configurations/admission-config"
    )
  })

  it("is called from nowhere: no dead request is left in the app", () => {
    for (const file of sources(SRC)) {
      const source = readFileSync(file, "utf8")
      expect(source, file).not.toContain("admissionStepsApi")
      // The request path as a string literal — the prose that records why
      // the registry went is allowed to name the route it never had.
      expect(source, file).not.toContain('"/admissions/config/steps')
    }
  })
})

describe("the payment gates on the hard-wired steps", () => {
  const applicant = (
    overrides: Partial<AdmissionStudent> = {}
  ): AdmissionStudent => ({
    id: "APP-2026-0001",
    name: "Ada Okonkwo",
    email: "ada@example.ng",
    department: "Computer Science",
    faculty: "Science",
    application_payment_status: "unpaid",
    application_status: "not_started",
    admission_status: "pending",
    acceptance_payment_status: "unpaid",
    tuition_payment_status: "unpaid",
    tuition_amount_paid: 0,
    tuition_terms: null,
    has_applied: false,
    is_admitted: false,
    session: "2026/2027",
    offer_expiry_date: null,
    ...overrides,
  })

  const stepFor = (student: AdmissionStudent) => {
    useAdmissionStore.getState().setStudent(student)
    return useAdmissionStore.getState().currentStep
  }

  it("holds an applicant at the application fee until it is paid", () => {
    expect(stepFor(applicant())).toBe(AdmissionStep.APPLICATION_PAYMENT)
  })

  it("walks a paid applicant to the form, then to the decision", () => {
    expect(stepFor(applicant({ application_payment_status: "paid" }))).toBe(
      AdmissionStep.APPLICATION_FORM
    )

    expect(
      stepFor(
        applicant({
          application_payment_status: "paid",
          has_applied: true,
          application_status: "submitted",
        })
      )
    ).toBe(AdmissionStep.ADMISSION_STATUS)
  })

  it("stops an offered applicant at the acceptance fee", () => {
    expect(
      stepFor(
        applicant({
          application_payment_status: "paid",
          has_applied: true,
          application_status: "submitted",
          admission_status: "offered",
        })
      )
    ).toBe(AdmissionStep.ACCEPTANCE_FEE)
  })

  it("stops them again at tuition, and only then calls it complete", () => {
    const accepted = {
      application_payment_status: "paid",
      has_applied: true,
      application_status: "submitted",
      admission_status: "accepted",
      acceptance_payment_status: "paid",
      is_admitted: true,
    } as const

    expect(stepFor(applicant(accepted))).toBe(AdmissionStep.TUITION_PAYMENT)
    expect(
      stepFor(applicant({ ...accepted, tuition_payment_status: "partial" }))
    ).toBe(AdmissionStep.TUITION_PAYMENT)
    expect(
      stepFor(applicant({ ...accepted, tuition_payment_status: "paid" }))
    ).toBe(AdmissionStep.COMPLETED)
  })

  /*
   * A FEE THE SCHOOL DOES NOT CHARGE IS NOT A FEE YOU OWE.
   *
   * Reported from outside the team: an applicant at polynek could not get
   * past step 0 and the application form never opened. polynek charges no
   * application fee and no acceptance fee — the fees are not compulsory and
   * nothing in the product can create those rows — so the payer holds no
   * invoice, so `application_payment_status` is 'unpaid', the same string a
   * real debt produces. The gate held them behind a Pay button with no
   * amount, for ever.
   */
  it("walks past a fee the school does not charge", () => {
    expect(stepFor(applicant({ application_fee_charged: false }))).toBe(
      AdmissionStep.APPLICATION_FORM
    )
  })

  it("keeps the gate when the API does not say — an absent key is not a free pass", () => {
    /*
     * The key is optional, so a build pointed at an API that predates it sees
     * `undefined`. Reading that as "not charged" would skip a real payment
     * gate and walk an applicant who genuinely owes money straight to the
     * form. `charges()` only opens on an explicit false.
     */
    const student = applicant()
    expect(student.application_fee_charged).toBeUndefined()
    expect(stepFor(student)).toBe(AdmissionStep.APPLICATION_PAYMENT)
  })

  it("still holds them when the fee IS charged and unpaid", () => {
    /*
     * The other half of the pair. Without this the suite passes on a
     * `charges()` that returns false for everything, which would open every
     * payment gate in the app.
     */
    expect(stepFor(applicant({ application_fee_charged: true }))).toBe(
      AdmissionStep.APPLICATION_PAYMENT
    )
  })

  it("walks an offered applicant past an acceptance fee nobody charges", () => {
    const offered = {
      application_payment_status: "paid",
      has_applied: true,
      application_status: "submitted",
      admission_status: "accepted",
      is_admitted: true,
    } as const

    /* Charged and unpaid: held at the acceptance fee. */
    expect(stepFor(applicant(offered))).toBe(AdmissionStep.ACCEPTANCE_FEE)

    /* Not charged: on to tuition, which this school does charge. */
    expect(
      stepFor(applicant({ ...offered, acceptance_fee_charged: false }))
    ).toBe(AdmissionStep.TUITION_PAYMENT)

    /* Neither charged: complete. */
    expect(
      stepFor(
        applicant({
          ...offered,
          acceptance_fee_charged: false,
          tuition_fee_charged: false,
        })
      )
    ).toBe(AdmissionStep.COMPLETED)
  })

  it("does not drop the step from the indicator — it is satisfied, not absent", () => {
    /*
     * `enabledStepKeys` is what the step indicator draws from, and it has
     * exactly one writer. A skipped fee must not narrow it: the chip stays
     * and renders in its existing done state, because deleting an affordance
     * for one school is a visual change that needs a design treatment and
     * marking it done invents nothing.
     */
    stepFor(applicant({ application_fee_charged: false }))

    expect(
      useAdmissionStore.getState().enabledStepKeys.has("APPLICATION_PAYMENT")
    ).toBe(true)
  })

  it("offers no way to narrow that gate set at runtime", () => {
    // deriveStep treats a key that is absent from enabledStepKeys as already
    // satisfied, so a writer that could hand it a narrower Set could wave an
    // unpaid applicant to COMPLETED. The initializer is the only writer.
    const state = useAdmissionStore.getState() as unknown as Record<
      string,
      unknown
    >

    expect("setStepConfig" in state).toBe(false)
    expect(
      Object.keys(state).filter((key) => typeof state[key] === "function")
    ).toEqual(["setStudent", "setFees", "computeStep", "reset"])
    expect([...useAdmissionStore.getState().enabledStepKeys].sort()).toEqual([
      "ACCEPTANCE_FEE",
      "ADMISSION_STATUS",
      "APPLICATION_FORM",
      "APPLICATION_PAYMENT",
      "COMPLETED",
      "TUITION_PAYMENT",
    ])
  })
})

describe("the payments those steps take", () => {
  const AUTH = { access_token: true }
  const ORIGIN = "https://unilag.qhub.ng"
  const CALLBACK = ORIGIN + ADMISSION_CALLBACK_PATH

  beforeEach(() => {
    post.mockReset()
    post.mockResolvedValue({
      success: true,
      reference: "PAY-2026-000001",
      gateway_url: "https://pay.credodemo.com/abc",
    })
    vi.stubGlobal("window", { location: { origin: ORIGIN } })
  })
  afterEach(() => vi.unstubAllGlobals())

  it("initiates the acceptance fee from the acceptance step", async () => {
    await admissionService.initiateAcceptanceFeePayment()

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/acceptance/initiate",
      { method: "GATEWAY", callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("initiates tuition with the amount the payer chose", async () => {
    await admissionService.initiateTuitionPayment(97500)

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/tuition/initiate",
      { method: "GATEWAY", amount: 97500, callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("sends the payer back to a verify page that ships", async () => {
    await admissionService.initiateTuitionPayment(97500)

    const [, body] = post.mock.calls[0]
    expect(body.callbackUrl).toBe(CALLBACK)
    expect(ADMISSION_CALLBACK_PATH).toBe("/verify-payments")
    expect(
      existsSync(
        path.join(ADMISSION, "(routes)", "verify-payments", "page.tsx")
      )
    ).toBe(true)
  })

  it("verifies that reference on the route the callback page calls", async () => {
    post.mockResolvedValue({
      status: "COMPLETED",
      invoice: { id: 4, amountPaid: 97500, status: "PAID" },
    })

    await expect(
      admissionService.verifyPayment("PAY-2026-000001")
    ).resolves.toMatchObject({ success: true, status: "paid", amount: 97500 })
    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/PAY-2026-000001",
      undefined,
      AUTH
    )
  })
})

describe("the application form's steps in force", () => {
  it("is every step that is not optional, with REVIEW last", () => {
    expect(ACTIVE_FORM_STEPS).toEqual([
      FormStep.PERSONAL_INFO,
      FormStep.NEXT_OF_KIN,
      FormStep.DOCUMENTS,
      FormStep.QUALIFICATION_FIELDS,
      FormStep.PROGRAM_SELECTION,
      FormStep.REVIEW,
    ])
    expect(ACTIVE_FORM_STEPS[ACTIVE_FORM_STEPS.length - 1]).toBe(
      FormStep.REVIEW
    )
  })

  it("is frozen: one shared array, no consumer can rewrite the walk", () => {
    // The hook hands this same object to the page, the step indicator and the
    // review step. A stray push/sort in any of them would otherwise rewrite
    // the applicant's walk for the rest of the session.
    expect(Object.isFrozen(ACTIVE_FORM_STEPS)).toBe(true)
    expect(() => ACTIVE_FORM_STEPS.push(FormStep.SPONSOR_INFO)).toThrow(
      TypeError
    )
    expect(ACTIVE_FORM_STEPS).toHaveLength(6)
  })

  it("is the base the hook walks from, and it still asks no one for it", () => {
    /*
     * THIS USED TO PIN `const activeSteps = ACTIVE_FORM_STEPS`, AND THE
     * LITERAL WAS WRONG WHILE THE LESSON WAS RIGHT.
     *
     * The lesson is that the hook must not FETCH its steps: /admissions/
     * config/steps was never a route, so the registry service failed every
     * call and handed the indicator an empty list. The two `not.toContain`
     * lines below are that lesson, and they still hold.
     *
     * What the literal also froze, accidentally, was that the three optional
     * steps could never be walked by anybody. The server requires the
     * exam-sitting fields unless a result is awaited, so an applicant who had
     * their result was asked for four answers with no screen to enter them
     * and could not submit at all, by any sequence of actions. See
     * `stepsInForce`, which derives the walk from two answers already in the
     * form — no config, no fetch, no registry.
     */
    expect(formHook).toContain("stepsInForce({ hasSponsor, awaitingResult })")
    expect(formHook).not.toContain("admissionConfig")
    expect(formHook).not.toContain("getActiveFormSteps")
  })

  it("adds the sitting steps for an applicant who has their result", () => {
    /*
     * The discriminating pair, and the reason this file changed at all: the
     * same two screens are IN the walk for somebody with a result and OUT for
     * somebody awaiting one. A walk that always included them would pass the
     * first assertion; the hard-wired six passed the second.
     */
    expect(stepsInForce({ awaitingResult: false })).toContain(
      FormStep.EXAM_SITTING
    )
    expect(stepsInForce({ awaitingResult: false })).toContain(
      FormStep.QUALIFICATION_DOCUMENTS
    )

    expect(stepsInForce({ awaitingResult: true })).not.toContain(
      FormStep.EXAM_SITTING
    )
    expect(stepsInForce({ awaitingResult: true })).not.toContain(
      FormStep.QUALIFICATION_DOCUMENTS
    )
  })

  it("adds the sponsor step only for an applicant who has one", () => {
    expect(stepsInForce({ hasSponsor: true })).toContain(FormStep.SPONSOR_INFO)
    expect(stepsInForce({ hasSponsor: false })).not.toContain(
      FormStep.SPONSOR_INFO
    )
  })

  it("keeps REVIEW last whichever steps are in force", () => {
    for (const answers of [
      { hasSponsor: true, awaitingResult: false },
      { hasSponsor: false, awaitingResult: true },
      {},
    ]) {
      const walk = stepsInForce(answers)
      expect(walk[walk.length - 1]).toBe(FormStep.REVIEW)
    }
  })

  it("hands back a frozen walk, for the reason the base list is frozen", () => {
    // The hook gives this same array to the page, the step indicator and the
    // review step; a stray push in any of them would rewrite the walk.
    const walk = stepsInForce({ awaitingResult: false })

    expect(Object.isFrozen(walk)).toBe(true)
    expect(() => walk.push(FormStep.PERSONAL_INFO)).toThrow(TypeError)
  })

  it("matches the six-step base when nothing optional applies", () => {
    // Ties the new function to the list this suite already pins, so the two
    // cannot drift apart silently.
    expect(stepsInForce({ hasSponsor: false, awaitingResult: true })).toEqual([
      ...ACTIVE_FORM_STEPS,
    ])
  })
})
