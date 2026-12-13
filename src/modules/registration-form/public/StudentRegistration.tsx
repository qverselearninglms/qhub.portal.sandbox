"use client"

import { useState } from "react"

import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"
import type { Answer } from "@/modules/registration-form/components/field-renderer"

import { ReviewFees } from "./ReviewFees"
import { PayPanel } from "./PayPanel"
import { chromeFor } from "./StudentFormShell"
import { StudentDone } from "./StudentDone"
import { StudentForm } from "./StudentForm"
import type { AnswerRefusal } from "./answer-check"
import type { SubmissionReceipt } from "./after-submit"
import { clearProgress, browserStore } from "./saved-progress"
import type { QuoteOutcome } from "./quote-client"
import { fetchQuote } from "./quote-client"
import { submitRegistration } from "./submit-client"
import type { PublicFormOpen } from "./types"

/**
 * THE FORM AND THE SCREEN AFTER IT — S9B.3 and S9B.9.
 *
 * ===================================================================
 * WHICH OF THE TWO IS SHOWING IS THE ONLY STATE HERE
 * ===================================================================
 * Everything else belongs to one of the two: the answers and the step are the
 * form's, the receipt is the done screen's. This owns the submit, because it
 * is the thing that turns one into the other.
 *
 * ===================================================================
 * THE DEVICE IS CLEARED ON SUCCESS, AND ONLY ON SUCCESS
 * ===================================================================
 * A registration that went through is not a draft any more, and leaving it
 * would welcome the student back to a form they have already submitted — which
 * the endpoint would then refuse with ALREADY_REGISTERED. A refusal leaves it
 * exactly where it is: it is the only copy of their answers.
 */
export function StudentRegistration({
  form,
  slug,
}: {
  form: PublicFormOpen
  slug: string
}) {
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  const [refusals, setRefusals] = useState<Map<number, AnswerRefusal>>()
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /** The code the student typed at Review, and what it cost. */
  const [code, setCode] = useState<string | null>(null)
  const [quote, setQuote] = useState<QuoteOutcome | null>(null)
  const [quoting, setQuoting] = useState(false)

  /*
   * WHAT THIS REGISTRATION WILL COST, ASKED WHEN THE STUDENT REACHES REVIEW
   * AND WHEN A CODE GOES ON OR COMES OFF — and at no other time.
   *
   * THE ENDPOINT SHARES THE DISCOUNT CODE CHECK'S RATE BUDGET: thirty tries
   * per ten minutes per tenant-and-IP, because it reports whether a code was
   * usable and would otherwise be a second way to enumerate codes. Re-asking
   * on every keystroke would lock a student out of their own form.
   *
   * THE ANSWERS ARE PASSED IN rather than read from state, because the form
   * owns them and hands them over at the moment it says the student arrived.
   */
  const askTheCost = async (
    answers: Map<number, Answer>,
    applying: string | null
  ) => {
    setQuoting(true)

    const outcome = await fetchQuote(resolveApiBaseUrl(), slug, {
      answers,
      code: applying,
    })

    setQuoting(false)
    setQuote(outcome)
  }

  /** The answers as the form last handed them over, for a re-quote. */
  const [answered, setAnswered] = useState<Map<number, Answer>>(new Map())

  const submit = async (
    answers: Map<number, Answer>,
    files: Map<number, File>
  ) => {
    setBusy(true)
    setBanner(null)
    setRefusals(undefined)

    /*
     * `resolveApiBaseUrl()` WITH NO ARGUMENT, which is the browser's own
     * same-origin form and not a detail.
     *
     * PASSING A HOST FORCES AN ABSOLUTE URL. The resolver returns the
     * relative `/api/v1` only on the `isBrowser && !host` branch —
     * "Same-origin: relative, so the browser sends the tenant's own Host
     * header" — and hands back `protocol//hostname/api/v1` for anything else.
     *
     * AND `window.location.host` IS NOT A HOSTNAME. It carries the port, so a
     * first draft of this line posted to `kasu.qhub.localhost:3030/api/v1/…`
     * — the Next app itself, which answered 404 with an HTML page. The
     * student saw "we couldn't reach the registry" with the API running and
     * answering. `branding.server.ts` strips the port for exactly this reason;
     * here the right fix is to pass nothing at all.
     *
     * A BROWSER PASS IS WHAT CAUGHT IT. Every test hands the base URL in, the
     * types are satisfied either way, and the build has no opinion.
     */
    const outcome = await submitRegistration(
      resolveApiBaseUrl(),
      slug,
      { version: form.version, answers, files, code },
      { helpEmail: form.brand?.helpEmail ?? null }
    )

    setBusy(false)

    if (outcome.ok) {
      clearProgress(slug, browserStore())
      /*
       * THE ADDRESS IS TAKEN FROM THE ANSWERS, not from the response — which
       * carries no email at all. Captured here, where the submitted answers
       * are in hand, because the form unmounts the moment the done screen
       * replaces it.
       */
      setEmail(emailAnswered(form, answers))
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

    /*
     * UNREACHABLE IS NOT A REFUSAL, and this is the sentence for it. The
     * canvas has none — its own submit cannot fail this way — so it says the
     * one thing that is certainly true and the one thing a student needs to
     * know: nothing was lost. REPORTED to Design.
     */
    setBanner(
      "We couldn't reach the registry just now. Your answers are saved on this device — try again in a moment."
    )
  }

  if (receipt !== null) {
    return (
      <StudentDone
        receipt={receipt}
        session={form.settings.session}
        short={form.short}
        email={email}
        afterSubmitMessage={form.settings.afterSubmitMessage}
        code={code}
        helpEmail={form.brand?.helpEmail ?? null}
        /*
         * THE PAYMENT CARDS — S9B.10. Passed in rather than built inside the
         * done screen, which has no state by design; `PayPanel` holds the
         * modal's.
         *
         * THE BASE URL IS RESOLVED HERE, ONCE, with no argument — the same
         * call this screen already makes for the quote and the submit, and
         * for the same reason: passing `resolveApiBaseUrl` a host forces its
         * absolute branch and composes an origin that carries the port twice.
         *
         * THE BRAND COLOUR IS THE HEADER'S OWN, through `chromeFor`'s
         * fallback, so the Pay button and the header cannot end up different
         * blues on a school that has set neither.
         */
        pay={
          <PayPanel
            slug={slug}
            baseUrl={resolveApiBaseUrl()}
            receipt={receipt}
            short={form.short}
            brand={
              chromeFor(form.brand, form.school, form.short)?.color ?? "#1D5FBF"
            }
          />
        }
      />
    )
  }

  return (
    <StudentForm
      form={form}
      slug={slug}
      onSubmit={(answers, files) => void submit(answers, files)}
      serverRefusals={refusals}
      banner={banner}
      busy={busy}
      onReachReview={(answers) => {
        setAnswered(answers)
        void askTheCost(answers, code)
      }}
      fees={
        <ReviewFees
          outcome={quote}
          short={form.short}
          code={code ?? ""}
          busy={quoting}
          onCode={(applying) => {
            setCode(applying)
            void askTheCost(answered, applying)
          }}
        />
      }
    />
  )
}

/**
 * The student's email address, for the done screen's promises.
 *
 * READ FROM THE ANSWERS THEY JUST POSTED, because the submit response carries
 * no email. The field is the one whose `locked` key is "email" — the eleven
 * locked keys are how this form names its own well-known fields, and the only
 * thing that identifies which of a registrar's questions is the address.
 *
 * NULL WHERE THERE IS NO SUCH FIELD, which a registrar can arrange by
 * removing it, and null where it was left blank, which they can arrange by
 * making it optional. The done screen's sentences drop their address clause
 * rather than trailing off.
 *
 * ACROSS EVERY STEP, because the email field is wherever the registrar put it.
 */
export function emailAnswered(
  form: PublicFormOpen,
  answers: Map<number, Answer>
): string | null {
  for (const step of form.steps) {
    for (const field of step.fields) {
      if (field.locked !== "email") {
        continue
      }

      const given = answers.get(field.id)
      const text = typeof given === "string" ? given.trim() : ""

      return text === "" ? null : text
    }
  }

  return null
}
