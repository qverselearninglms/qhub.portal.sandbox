"use client"

import { useState } from "react"

import apiClient from "@/lib/clients/apiClient"
import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"
import type { Answer } from "@/modules/registration-form/components/field-renderer"

import { StudentDone } from "./StudentDone"
import { StudentForm } from "./StudentForm"
import type { SubmissionReceipt } from "./after-submit"
import type { AnswerRefusal } from "./answer-check"
import { browserStore, clearProgress } from "./saved-progress"
import { submitApplication } from "./submit-client"
import type { PublicFormOpen } from "./types"

/**
 * THE SCHOOL'S ADMISSION APPLICATION, FOR A SIGNED-IN APPLICANT.
 *
 * B209 §5 stage 4. The sibling of `StudentRegistration`, and deliberately a
 * sibling rather than a branch inside it.
 *
 * ===================================================================
 * ⚠ WHAT IT DROPS, AND WHY EACH ONE IS A DROP AND NOT AN OVERSIGHT
 * ===================================================================
 * **The fee quote.** `StudentRegistration` asks what the registration will
 * cost the moment the student reaches Review, and again whenever a discount
 * code goes on or comes off. An application raises no fees, so there is
 * nothing to price — and the endpoint shares the discount-code check's rate
 * budget (thirty tries per ten minutes per tenant-and-IP), so asking anyway
 * would spend an applicant's whole allowance on an answer of zero.
 *
 * ⚠ So this passes NO `onReachReview` at all. `StudentForm` already draws no
 * fee box on `kind === "apply"`, but a quote would still have been REQUESTED
 * behind the empty space — the gate is on what is drawn, not on what is asked.
 *
 * **The discount code**, for the same reason: no price, no code.
 *
 * **The pay panel.** The done screen's payment cards are S9B.10's, and they
 * price a registration. An application's confirmation is the message the
 * registrar wrote, which `StudentDone` already draws from
 * `afterSubmitMessage`.
 *
 * ===================================================================
 * WHAT IT KEEPS
 * ===================================================================
 * Every refusal path, through the submit the two share: the per-field lines,
 * the form-wide banner, and the unreachable sentence. Worded once, so an
 * applicant and a student are told the same thing about the same failure.
 */
export function StudentApplication({ form }: { form: PublicFormOpen }) {
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null)
  const [refusals, setRefusals] = useState<Map<number, AnswerRefusal>>()
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /*
   * THE SAVED-PROGRESS KEY.
   *
   * A LITERAL, NOT THE SCHOOL'S SLUG, and not `form.short` either — which is
   * nullable, so a school that has set no short name would key every draft
   * under the same empty string.
   *
   * ⚠ THE ORIGIN ALREADY SCOPES IT. `localStorage` is per-origin and every
   * school is its own host, so two schools' drafts cannot meet however this is
   * keyed; the public form passes a slug because it HAS one in hand, not
   * because the key needs it. What the key must do is separate the
   * application's draft from the registration form's on one school, which a
   * distinct word does.
   */
  const progressKey = "admission-application"

  const submit = async (
    answers: Map<number, Answer>,
    files: Map<number, File>
  ) => {
    setBusy(true)
    setBanner(null)
    setRefusals(undefined)

    /*
     * ⚠ THE TOKEN IS READ AT SUBMIT, NOT AT MOUNT. A long application is
     * filled in over many minutes; a token read when the page opened could
     * have been replaced by a refresh in the meantime, and posting the stale
     * one would answer 401 on a form the applicant had just finished.
     *
     * NO TOKEN IS NOT A REFUSAL TO REPORT AS ONE. The page sits behind the
     * portal's role guard, so this cannot normally happen — and if it does,
     * the honest thing is the same sentence an unreachable server gets rather
     * than a per-field line about an answer that is fine.
     */
    const token = apiClient.authToken()

    const outcome =
      token === null
        ? ({ ok: false, kind: "unreachable" } as const)
        : await submitApplication(
            resolveApiBaseUrl(),
            token,
            { version: form.version, answers, files },
            { helpEmail: form.brand?.helpEmail ?? null }
          )

    setBusy(false)

    if (outcome.ok) {
      clearProgress(progressKey, browserStore())
      setReceipt(outcome.receipt)

      return
    }

    if (outcome.kind === "fields") {
      setRefusals(outcome.refusals)

      return
    }

    if (outcome.kind === "form") {
      setBanner(outcome.said)

      return
    }

    setBanner(
      "We couldn't reach the admissions office just now. Your answers are saved on this device — try again in a moment."
    )
  }

  if (receipt !== null) {
    return (
      <StudentDone
        receipt={receipt}
        session={form.settings.session}
        short={form.short}
        /*
         * NO EMAIL, AND NO FIELD TO READ ONE FROM THAT MATTERS. The
         * registration form reads the address off the answers so the done
         * screen can promise where the receipt went; an applicant is signed
         * in, so the portal already knows where to write and the screen's
         * address clause would be repeating the account they are looking at.
         */
        email={null}
        afterSubmitMessage={form.settings.afterSubmitMessage}
        code={null}
        helpEmail={form.brand?.helpEmail ?? null}
        kind={form.kind}
        /* No pay panel: an application raises no fees. */
        pay={null}
      />
    )
  }

  return (
    <StudentForm
      form={form}
      slug={progressKey}
      onSubmit={(answers, files) => void submit(answers, files)}
      serverRefusals={refusals}
      banner={banner}
      busy={busy}
      /* No `onReachReview`: see the drops above. No `fees` for the same reason. */
      fees={null}
    />
  )
}
