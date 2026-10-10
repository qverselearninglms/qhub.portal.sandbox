import { nairaFromMinor, shortDate, type Badge } from "./accommodation"
import { checkInWindow, longDate } from "./accommodationCycle"

import type {
  WireMyApplication,
  WireMyApplicationCycle,
  WireMyCharge,
} from "@/services/myAccommodationApi"

/**
 * The tracker card, the five-dot rail, and the badge vocabulary all three of
 * this bucket's states wear — `acTrackOn`/`acTrack`/`acBadge` (SA:1342-1358,
 * js:731-764) and `acStepsOn`/`acSteps` (SA:1234-1246, js:668, js:737-739).
 *
 * EVERY STRING BELOW IS THE CANVAS'S. Nothing here is composed, shortened or
 * improved, and a value the API does not serve is WITHHELD rather than stood in
 * for — the same rule the resident state was lifted under, and the reason the
 * previous round shipped one state instead of seven. Each withholding is
 * commented with the canvas symbol, its line, and the field that would close
 * it, so the gap is readable where the hole is rather than only in a report.
 *
 * WHY THE TONE MAP IS DECLARED AGAIN HERE. `accommodation.ts` holds the same
 * five pairs module-private, for its repair badges. Re-declaring is one copy
 * inside this bucket's own files rather than an edit to a file two sibling
 * agents are also working beside; the values are `TONE`'s (js:45-48) in both
 * places and the test below pins them to the canvas's literals.
 */

/*
 * THE TWO CYCLE-DATE FORMATTERS LIVE IN `accommodationCycle.ts`, and are
 * re-exported here.
 *
 * This file carried its own copy of `dIso` (js:18) and the check-in range
 * (js:34), as `accommodationForm.ts` did, because the three states that print
 * those strings were lifted in parallel and each wanted them before the others
 * existed. All three copies were byte-identical in behaviour — same strings,
 * same null-in-null-out rule, same same-year branch, same en dash with a space
 * either side — so the integration pass collapsed them onto the cycle's own
 * module, which is where a cycle's dates belong.
 *
 * THE RE-EXPORT IS NOT A SECOND HOME. `accommodationSlip.ts` imports
 * `checkInWindow` from this file and so does this bucket's own suite; naming
 * them here keeps those imports pointing at one implementation instead of
 * rewriting four call sites to prove a point.
 */
export { checkInWindow, longDate }

type Tone = "good" | "warn" | "neg" | "info" | "mute"

/** `TONE` (js:45-48): [text colour, background]. */
const TONES: Record<Tone, { color: string; bg: string }> = {
  good: { color: "var(--accent)", bg: "var(--good-bg)" },
  warn: { color: "var(--warn)", bg: "var(--warn-bg)" },
  neg: { color: "var(--neg)", bg: "var(--neg-bg)" },
  info: { color: "var(--series2)", bg: "var(--accent-soft)" },
  mute: { color: "var(--txt3)", bg: "var(--panel)" },
}

/**
 * `ST` (js:289-293) — the application badge vocabulary, all twelve, verbatim.
 *
 * ALL TWELVE AND NOT THE EIGHT THIS CARD DRAWS. `acBadge` is computed for any
 * application the canvas holds (js:740, inside `if (a)`) and the tracker
 * template is where eight of them reach a pill; the other four are the badge
 * the same student wears in the offer, paid, resident and withdrawn states.
 * Lifting the map whole is lifting the canvas's own function rather than a
 * slice of it, and the API pins the status count at twelve (tracker test:978),
 * so a thirteenth fails there before it reaches a screen.
 */
const STATUS_BADGES: Record<string, { text: string; tone: Tone }> = {
  SUBMITTED: { text: "SUBMITTED", tone: "info" },
  WAITLISTED: { text: "WAITLISTED", tone: "warn" },
  OFFERED: { text: "OFFER OUT", tone: "warn" },
  PAID: { text: "PAID · AWAITING CHECK-IN", tone: "good" },
  CHECKED_IN: { text: "CHECKED IN", tone: "good" },
  CHECKED_OUT: { text: "CHECKED OUT", tone: "mute" },
  LAPSED: { text: "LAPSED", tone: "neg" },
  DECLINED: { text: "DECLINED", tone: "mute" },
  WITHDRAWN: { text: "WITHDRAWN", tone: "mute" },
  REVOKED: { text: "REVOKED", tone: "neg" },
  NOT_OFFERED: { text: "NOT OFFERED", tone: "mute" },
  SURRENDERED: { text: "SURRENDERED", tone: "mute" },
}

/**
 * `stBadge(s)` (js:294), including its fallback.
 *
 * The canvas falls back to `[s, "mute"]` — the raw status in the mute tone —
 * for a status the map does not carry, and that is lifted rather than replaced
 * by null: the pill is the only thing on the card that says what state the
 * student is in, and an unknown status is better read raw than not at all.
 */
export function applicationBadge(status: string): Badge {
  const entry = STATUS_BADGES[status]

  if (entry === undefined) return { text: status, ...TONES.mute }

  return { text: entry.text, ...TONES[entry.tone] }
}

// --- the five-dot rail ------------------------------------------------------

export type ApplicationStep = {
  label: string
  /** The 11px line under the label, or null when its instant is not served. */
  sub: string | null
  /** The 12px dot. */
  dot: string
  /** The label's colour. */
  color: string
  /** The 2px rule to the right of the dot. */
  line: string
  /** False on the last step, which has no rule after it. */
  lineOn: boolean
}

/**
 * How far along the rail this status is (js:737).
 *
 * WITHDRAWN IS ABSENT FROM THE CANVAS'S MAP and falls to its `|| 0`, which is
 * the rail with nothing done on it. That is not an oversight to correct: a
 * withdrawn student is the one case where the rail co-exists with a
 * no-application state, because `acStepsOn` is `!formOn && !!a` (js:668) and a
 * withdrawn application is still an application.
 */
const DONE_INDEX: Record<string, number> = {
  SUBMITTED: 1,
  WAITLISTED: 2,
  OFFERED: 2,
  LAPSED: 2,
  DECLINED: 2,
  REVOKED: 2,
  NOT_OFFERED: 2,
  PAID: 3,
  SURRENDERED: 3,
  CHECKED_IN: 4,
  CHECKED_OUT: 5,
}

/** The five labels, in the canvas's order (js:738). */
export const STEP_LABELS = [
  "Applied",
  "Allocation",
  "Offer & payment",
  "Check-in",
  "Resident",
] as const

/**
 * The rail (js:738-739).
 *
 * Each sub is its own read and each can be null on its own — the canvas always
 * has all five because its store is seeded, and this API serves every one of
 * them nullable. A missing sub drops that one line and leaves the dot, the
 * label and the rule, because the step itself is still true.
 */
export function applicationSteps(
  application: WireMyApplication
): ApplicationStep[] {
  const done = DONE_INDEX[application.status] ?? 0
  const cycle = application.cycle

  const subs: (string | null)[] = [
    shortDate(application.submittedAt),
    cycle === null ? null : longDate(cycle.allocDate),
    cycle === null ? null : `${cycle.offerHours}h to pay`,
    cycle === null ? null : checkInWindow(cycle.checkinFrom, cycle.checkinTo),
    cycle?.session?.name ?? null,
  ]

  return STEP_LABELS.map((label, index) => ({
    label,
    sub: subs[index] ?? null,
    dot:
      index < done
        ? "var(--accent)"
        : index === done
          ? "var(--series2)"
          : "var(--line-strong)",
    color: index <= done ? "var(--txt)" : "var(--txt4)",
    line: index < done ? "var(--accent)" : "var(--line-strong)",
    lineOn: index < 4,
  }))
}

// --- the charges three tracker branches read --------------------------------

/**
 * The hostel fee charge, which is the row the slip's "paid" line and the
 * surrendered body are both read off.
 *
 * `charges` is served newest-first (controller:937), so the first match is the
 * current one.
 */
export function hostelFeeCharge(
  application: WireMyApplication
): WireMyCharge | null {
  return (
    application.charges.find((charge) => charge.kind === "HOSTEL_FEE") ?? null
  )
}

/**
 * The refund the SURRENDERED body names.
 *
 * REFUND_DUE OR REFUNDED, AND THE STATUS IS THE BRANCH. The two readings of
 * that body are "is with the bursary" and "has been paid", and the API's own
 * distinction is exactly that: REFUND_DUE is the bursary's work item and
 * REFUNDED is the money having moved (controller:1046; tracker test:581).
 *
 * SCOPED TO THE HOSTEL FEE, because that is the row the canvas looks up: its
 * own expression is `st.pays.find(x => x.ref === a.payRef)` (js:752), and
 * `payRef` is the hostel payment's reference. The refund is written onto the
 * charge that was paid rather than raised as a second charge (tracker
 * test:575-576), so the kind narrows it to the right row — and a DAMAGES charge
 * that had been refunded would otherwise be read as the surrender refund and
 * print the wrong figure in a sentence about a bed.
 */
export function refundCharge(
  application: WireMyApplication
): WireMyCharge | null {
  return (
    application.charges.find(
      (charge) =>
        charge.kind === "HOSTEL_FEE" &&
        (charge.status === "REFUND_DUE" || charge.status === "REFUNDED")
    ) ?? null
  )
}

/** The damages charge the CHECKED_OUT body itemises (tracker test:641). */
export function damagesCharge(
  application: WireMyApplication
): WireMyCharge | null {
  return application.charges.find((charge) => charge.kind === "DAMAGES") ?? null
}

/** The one the drawn "Pay damages" control is gated on (js:763). */
export function unpaidDamagesCharge(
  application: WireMyApplication
): WireMyCharge | null {
  return (
    application.charges.find(
      (charge) => charge.kind === "DAMAGES" && charge.status === "UNPAID"
    ) ?? null
  )
}

// --- the tracker card -------------------------------------------------------

/** The eight statuses the tracker card is drawn for (js:731). */
export const TRACK_STATUSES = [
  "SUBMITTED",
  "WAITLISTED",
  "LAPSED",
  "DECLINED",
  "REVOKED",
  "NOT_OFFERED",
  "SURRENDERED",
  "CHECKED_OUT",
] as const

/** `acTrackOn` (js:732), minus the form term, which the integration pass owns. */
export function trackerIsDrawn(status: string): boolean {
  return (TRACK_STATUSES as readonly string[]).includes(status)
}

/** The two row labels of the fact grid (SA:1348-1349). */
export const TRACKER_FIELD_LABELS = {
  choices: "Your choices",
  priority: "Priority",
} as const

/** The four control labels (SA:1352-1355). */
export const TRACKER_BUTTONS = {
  edit: "Change my choices",
  rejoin: "Rejoin the waitlist",
  payDamages: "Pay damages",
  withdraw: "Withdraw application",
} as const

/** `PNAME` — the `PRIO` labels (js:65-72), by type. */
export const PRIORITY_NAMES: Record<string, string> = {
  medical: "Medical or disability",
  final: "Final year",
  fresher: "Fresher",
  intl: "International student",
  sports: "University sports team",
  union: "Student union executive",
}

/** The line a student with no claim reads (js:755). */
export const NO_PRIORITY_CLAIM = "No priority claim"

export type TrackerCard = {
  badge: Badge
  /** The 18px heading, or null when its one bound value is not served. */
  title: string | null
  /** The 13px body on 1.6, or null for the branches noted in the report. */
  body: string | null
  /** "1. Moremi Hall   2. Fagunwa Hall   · any hall if full". */
  choices: string
  claim: string | null
  claimTone: string
  editOn: boolean
  rejoinOn: boolean
  withdrawOn: boolean
  /**
   * The unpaid damages charge "Pay damages" is gated on, which the pay dialog
   * would be opened over. Null draws no control.
   */
  damages: { amountMinor: number; what: string | null } | null
}

/**
 * `acTrack.title` (js:744-745).
 *
 * SUBMITTED and WAITLISTED each quote one served value and are null without
 * it; the other six are literals.
 */
function trackerTitle(
  application: WireMyApplication,
  cycle: WireMyApplicationCycle | null
): string | null {
  switch (application.status) {
    case "SUBMITTED": {
      const allocates = cycle === null ? null : longDate(cycle.allocDate)

      return allocates === null
        ? null
        : `Application in — allocation runs ${allocates}`
    }

    case "WAITLISTED": {
      // THE POSITION AND NOT THE RANK. `waitlistRank` is the queue's ticket
      // number and is never renumbered, which is how a card came to read "#3
      // of 2" (controller:661-667). Null for a row with no position counted.
      const position = application.waitlistPosition

      return position === null ? null : `You're #${position} on the waitlist`
    }

    case "LAPSED":
      return "Your offer lapsed"
    case "DECLINED":
      return "You declined your offer"
    case "REVOKED":
      return "Your offer was withdrawn"
    case "NOT_OFFERED":
      return "No bed this cycle"
    case "SURRENDERED":
      return "You gave up your bed"
    case "CHECKED_OUT":
      return "You've checked out"
    default:
      return null
  }
}

/** `acTrack.body` (js:746-753). */
function trackerBody(
  application: WireMyApplication,
  cycle: WireMyApplicationCycle | null,
  applicantAppCloseAt: string | null
): string | null {
  switch (application.status) {
    case "SUBMITTED": {
      if (cycle === null) return null

      /*
       * THE OPEN BRANCH READS THE APPLICANT CYCLE'S `appCloseAt`, AND THE TWO
       * CYCLES COINCIDE EXACTLY HERE. This was withheld on the grounds that
       * `appCloseAt` is not a field of `application.cycle` and that the two
       * reads can name different cycles — true in general, and not true in
       * this branch. The branch is reached only when the APPLICATION's own
       * cycle is in phase `open`; `open` is in `APPLICANT_LIVE_PHASES`, that
       * tier is resolved first by `Cycle::applicantCycle()`, and the module
       * refuses a second applicant-live cycle under lock
       * (`CycleService::openApplications()` → CYCLE_ANOTHER_IS_LIVE). So at
       * most one cycle can be `open`, and if the application's is, it is the
       * one `GET /me/cycle` answers.
       *
       * The page already depends on this and is correct to: `savedNotice`
       * quotes the same instant from the same read in "Changes saved — you can
       * edit until {date}". Withholding here while quoting it there was the
       * contradiction, not the composition.
       */
      if (cycle.phase === "open") {
        const until = longDate(applicantAppCloseAt)

        return until === null
          ? null
          : `You can change your choices until ${until}. Nothing is decided until the allocation runs.`
      }

      const allocates = longDate(cycle.allocDate)

      return allocates === null
        ? null
        : `Applications are closed. The allocation runs on ${allocates} — you'll get a notification either way.`
    }

    case "WAITLISTED": {
      if (cycle === null || cycle.waitlistSize === null) return null

      /*
       * "OUT OF N WOMEN WAITING" IS THE ONLY NOUN THE CANVAS DRAWS FOR THIS
       * COHORT, and it drew it under `ME.gender === "F"`. The API serves
       * `application.gender` as "F" | "M", so a men's hall applicant reaches
       * this branch and there is no drawn sentence for them: "men" is a string
       * the canvas does not contain, and "students" is a third one. So the body
       * is drawn for the gender it was drawn under and withheld for the other,
       * and the gap is reported with both ways of closing it.
       */
      if (application.gender !== "F") return null

      return `Out of ${cycle.waitlistSize} women waiting. When a bed in one of your halls frees up, it's offered to the next person in line automatically — you'll have ${cycle.offerHours} hours to pay.`
    }

    case "LAPSED": {
      if (cycle === null) return null

      return `It wasn't paid within ${cycle.offerHours} hours, so the bed went to the next student. ${
        application.rejoined
          ? "You've already rejoined once this cycle."
          : "You can rejoin the waitlist once."
      }`
    }

    case "DECLINED":
      return "The bed went to the next student on the waitlist. You can't apply again this cycle."

    case "REVOKED": {
      // The newest line naming the revocation. History is served newest-first
      // (controller:943-946), which is the order the canvas's reverse().find()
      // wants, so the first match is the one.
      const line = application.history.find(
        (event) => event.body.indexOf("revoked") >= 0
      )

      /*
       * NO LINE, NO BODY. The canvas falls back to `{ text: "" }` (js:750) and
       * would print "The registry withdrew it: . Contact Student Affairs if
       * this is wrong." — a sentence with its subject missing. This repo's
       * settled rule for that is the resident card's: a part the API did not
       * send drops the whole line rather than leaving the punctuation around a
       * hole. Noted in the report as the one place this branch departs from a
       * literal read of the canvas's own fallback.
       */
      if (line === undefined) return null

      const reason = line.body.replace("Offer revoked — ", "")

      return `The registry withdrew it: ${reason}. Contact Student Affairs if this is wrong.`
    }

    case "NOT_OFFERED":
      return "Your level isn't eligible this cycle. Late requests go to the Student Affairs hall office."

    case "SURRENDERED": {
      const refund = refundCharge(application)

      // The canvas's own `p ? … : ""` (js:752) — no refund row, no body. The
      // sentence names a figure and there is no version of it that does not.
      if (refund === null || refund.refundMinor === null) return null

      const amount = nairaFromMinor(refund.refundMinor)

      return refund.status === "REFUNDED"
        ? `Your refund of ${amount} has been paid.`
        : `Your refund of ${amount} is with the bursary — you'll be told when it's paid.`
    }

    case "CHECKED_OUT": {
      const damages = damagesCharge(application)

      if (damages === null || damages.amountMinor === 0) {
        return "Inspection found no damages. Thank you."
      }

      return `Damages of ${nairaFromMinor(damages.amountMinor)} were billed at inspection (${damages.items.join(
        ", "
      )}).`
    }

    default:
      return null
  }
}

/** `acTrack.choices` (js:754). Three spaces between the ranks, as drawn. */
function trackerChoices(application: WireMyApplication): string {
  const ranked = application.preferenceNames
    .map((name, index) => `${index + 1}. ${name}`)
    .join("   ")

  return application.anyHall ? `${ranked}   · any hall if full` : ranked
}

/**
 * `acTrack.claim` (js:755).
 *
 * Null for a claim whose type the canvas's own `PNAME` has no label for: the
 * canvas would print "undefined — under review", and the else branch ("No
 * priority claim") would be a lie about a claim that exists. Reported.
 */
function trackerClaim(application: WireMyApplication): string | null {
  const claim = application.claim

  if (claim === null || claim.type === "" || claim.type === "none") {
    return NO_PRIORITY_CLAIM
  }

  const name = PRIORITY_NAMES[claim.type]
  if (name === undefined) return null

  const reading =
    claim.status === "PENDING"
      ? "under review"
      : claim.status === "VERIFIED"
        ? "verified"
        : `not accepted${
            claim.reason === null || claim.reason === ""
              ? ""
              : `: ${claim.reason}`
          }`

  return `${name} — ${reading}`
}

/**
 * The tracker card, whole (js:740-764).
 *
 * THE TWO GATES THAT HAVE A SERVED ANSWER USE IT. `isEditable` and
 * `canRejoinWaitlist` are the server's own and were verified identical to the
 * canvas's predicates (Application.php:315-326), so the served bit is preferred
 * — a client recomputing a gate the server also enforces is a 422 waiting for a
 * phase boundary. `withdrawOn` has no served gate and is lifted from js:759;
 * the field that would close it is in the report.
 */
export function trackerCard(
  application: WireMyApplication,
  /**
   * `GET /me/cycle`'s own `appCloseAt`, for the one sentence that needs it.
   * Null is a date this caller does not have, and the sentence is withheld
   * rather than drawn with a hole — see `trackerBody`'s open branch for why
   * this read and the application's cycle are the same row there.
   */
  applicantAppCloseAt: string | null = null
): TrackerCard {
  const cycle = application.cycle
  const unpaid = unpaidDamagesCharge(application)
  const claimStatus = application.claim?.status ?? null

  return {
    badge: applicationBadge(application.status),
    title: trackerTitle(application, cycle),
    body: trackerBody(application, cycle, applicantAppCloseAt),
    choices: trackerChoices(application),
    claim: trackerClaim(application),
    claimTone:
      claimStatus === "REJECTED"
        ? "var(--neg)"
        : claimStatus === "VERIFIED"
          ? "var(--accent)"
          : "var(--txt3)",
    editOn: application.isEditable,
    rejoinOn: application.canRejoinWaitlist,
    withdrawOn:
      application.status === "SUBMITTED" || application.status === "WAITLISTED",
    damages:
      application.status === "CHECKED_OUT" && unpaid !== null
        ? {
            amountMinor: unpaid.amountMinor,
            // "Damages · Moremi Hall A104" — the pay dialog's `what` (js:764).
            what: unpaid.place === null ? null : `Damages · ${unpaid.place}`,
          }
        : null,
  }
}

// --- the withdraw dialog ----------------------------------------------------

export const WITHDRAW_DIALOG_TITLE = "Withdraw your application?"
export const WITHDRAW_DIALOG_GO_LABEL = "Withdraw"

/**
 * `acM` for `k === "withdraw"` (js:847-848) — its three sub branches.
 *
 * TWO OF THE THREE ARE DRAWN. The waitlisted reading and the closed reading are
 * literals and are lifted whole; the OPEN reading is "You can apply again until
 * {appClose}." and `appCloseAt` is not on `application.cycle` (controller:
 * 710-780), so it is withheld for the same reason the SUBMITTED tracker body's
 * open branch is — and composing it from `GET /me/cycle` would be reading a
 * different cycle's date (controller:745-757). The dialog still opens, still
 * names the act and still carries the primary; it is the sub that is missing,
 * which is exactly the shape of the gap.
 */
export function withdrawDialogSub(
  status: string,
  phase: WireMyApplicationCycle["phase"] | null,
  /** As `trackerCard`'s: the applicant cycle's close instant, same argument. */
  applicantAppCloseAt: string | null = null
): string | null {
  if (status === "WAITLISTED") {
    return "You leave the waitlist and lose your place in it."
  }

  if (phase === "open") {
    const until = longDate(applicantAppCloseAt)

    return until === null ? null : `You can apply again until ${until}.`
  }

  return "Applications are closed — you won't be able to apply again this cycle."
}

// --- what the bell is told --------------------------------------------------

/**
 * The canvas's `notify(...)` strings for this bucket's acts, as the resident
 * state's `NOTICES` holds its own. There is no toast on these surfaces, so each
 * goes to the bell with `when: "Just now"`.
 */
export const TRACKER_NOTICES = {
  rejoinedWaitlist: "You're back on the waitlist — at the end of the line",
  applicationWithdrawn: "Application withdrawn",
  offerDeclined: "Offer declined",
  slipDownloaded: "Allocation slip downloaded",
  bedGivenUp: (refund: string) =>
    `Bed given up — refund of ${refund} requested`,
} as const
