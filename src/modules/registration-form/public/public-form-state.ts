import { fmtDayYear } from "@/lib/datetime"

import type { PublicForm } from "./types"

/**
 * WHAT A STUDENT ARRIVING AT THE FORM IS TOLD — S9B.2, canvas
 * `Registration Form.dc.html:209`, `:212`, `:214`, `:269`.
 *
 * ===================================================================
 * PURE, AND THAT IS THE POINT
 * ===================================================================
 * Payload in, a card or the form out. No React, no Next, no fetch. The user
 * has said this page will move to the website each school gets at sign-up,
 * so everything that can be decided without a DOM is decided here and the
 * page around it stays thin enough to throw away.
 *
 * ===================================================================
 * THE SERVER DECIDES THE STATE; THIS DECIDES THE SENTENCE
 * ===================================================================
 * `PublicRegistrationForm::stateOf()` answers OPEN / NOT_PUBLISHED /
 * BEFORE_OPENING / CLOSED and the client does NOT recompute it. That is
 * deliberate: the window is the server's own `opensOn`/`closesOn`/`lateUntil`
 * read against the server's clock, and a client re-deciding it from the same
 * dates against a DEVICE clock would disagree with the submit endpoint —
 * showing a student the questions and then refusing their answers, or the
 * reverse. The one that matters is the one that accepts the submission.
 *
 * ===================================================================
 * THE CANVAS'S LATE ARITHMETIC IS NOT PORTED, BY RULING
 * ===================================================================
 * The canvas reads the late window out of the fee-adjustments store
 * (`:213`, `adj.late.on && adj.late.until`) and RULINGS_B93 §2 abolished
 * that: the late window "is just how long the form stays open after closing
 * ('Accept late registrations until'), which is a **form setting**, not a fee
 * engine." The server implements the ruling and sends `late` as a fact, so
 * the banner is drawn from that flag and `settings.closesOn` — not from
 * arithmetic this file would have to keep in step with the server's.
 */

/** What the page shows: a notice instead of the form, or the form itself. */
export type StudentFormView =
  | {
      kind: "notice"
      title: string
      body: string
      /**
       * Whether a header can be drawn above the card.
       *
       * A FACT ABOUT THE PAYLOAD, NOT A CONSTANT PER STATE. The canvas draws
       * the branded header over every card, falling back to the DRAFT's
       * branding (`:206`, `L ? L.form : st.draft`), and two things stop that
       * here: the server refuses to serve branding for an unpublished form —
       * "reading a title or a welcome paragraph out of it would put an
       * unpublished edit at a public address" — and `publicBrand()` answers
       * null for any published version whose snapshot has no brand map. In
       * both cases there is nothing to draw a header from.
       *
       * Design owes the unbranded variant; until then the caller draws the
       * card alone.
       */
      branded: boolean
    }
  | {
      kind: "form"
      /** Drawn above the first step when the student is registering late. */
      lateBanner: string | null
    }

/**
 * The closing date a student is told, which is the LATE date where there is
 * one.
 *
 * THE CANVAS TAKES THE LATER OF THE TWO (`:210`, `lateUntil > closes ?
 * lateUntil : closes`) and prints that as the closing date, because that is
 * the day the form stops accepting answers. A student told the earlier date
 * would think they had missed a form that is still open.
 */
function lastDay(closesOn: string | null, lateUntil: string | null): string {
  const closes = fmtDayYear(closesOn ?? "")
  const late = fmtDayYear(lateUntil ?? "")

  if (late === "" || closesOn === null || lateUntil === null) {
    return closes
  }

  return lateUntil > closesOn ? late : closes
}

/**
 * What to draw for this payload.
 *
 * EVERY SENTENCE IS THE CANVAS'S, and the dates are formatted with the house
 * helper — which produces "1 Oct 2026", byte-identical to the canvas's own
 * `fmt` (`:211`) and, unlike it, immune to the device's zone because it does
 * arithmetic on the ISO string's own parts.
 */
export function studentFormView(form: PublicForm): StudentFormView {
  switch (form.state) {
    case "NOT_PUBLISHED":
      return {
        kind: "notice",
        title: "Registration isn't open yet",
        body: "This form hasn't been published. Check back soon, or contact the registry.",
        branded: false,
      }

    case "BEFORE_OPENING": {
      const opens = fmtDayYear(form.settings.opensOn ?? "")
      const closes = lastDay(form.settings.closesOn, form.settings.lateUntil)

      return {
        kind: "notice",
        title: `Registration opens ${opens}`,
        body: `Come back from ${opens}. It closes ${closes}.`,
        branded: form.brand !== null,
      }
    }

    case "CLOSED": {
      /*
       * THE CLOSING DATE HERE IS `closesOn`, NOT THE LATE DAY, and the
       * difference from the two sentences above is the canvas's: it prints
       * `fmt(closes)` where `closes` is the later of the pair (`:214`), so
       * the day named is the day the form actually stopped. Reusing
       * `lastDay` keeps that single reading in one place.
       *
       * AND THE HELP ADDRESS IS ON THE WIRE, as `brand.helpEmail` — which an
       * earlier version of this file asserted it was not, having taken the
       * brand keys off the canvas (`B.contact`) instead of off `publicBrand()`.
       * The clause the canvas draws is restored.
       *
       * THE CLAUSE STILL DROPS WHEN THERE IS NO ADDRESS, which is a state the
       * canvas does not draw: a school that never filled the field in, or a
       * version with no brand map at all. The alternative is a sentence ending
       * "contact ." — a hole where an address belongs. REPORTED to Design as
       * the variant this arm has no drawn copy for.
       */
      const closes = lastDay(form.settings.closesOn, form.settings.lateUntil)
      const help = form.brand?.helpEmail ?? null

      return {
        kind: "notice",
        title: `Registration closed on ${closes}`,
        body:
          help === null
            ? "Late registration goes through the registry."
            : `Late registration goes through the registry — contact ${help}.`,
        branded: form.brand !== null,
      }
    }

    case "OPEN":
      return {
        kind: "form",
        lateBanner: form.late
          ? `Late registration — the official window closed ${fmtDayYear(
              form.settings.closesOn ?? ""
            )}. Any late fee shows on your invoice at Review & submit.`
          : null,
      }
  }
}
