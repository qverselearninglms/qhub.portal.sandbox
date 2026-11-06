import { dayYearWat } from "@/lib/datetime"

import { envelopeMessage, noConnection } from "@/lib/api-error"
import { naira } from "@/modules/institutions/drawer/feeContractMoney"
import { missingPermission } from "@/modules/platform-shared/MissingPermissionBanner"

import { SAY_A_WAY_TO_PAY } from "./schemas"
import {
  WAYS_TO_PAY,
  type AccessWay,
  type CollectionMode,
  type FeeCollectionBank,
  type FeeCollectionUpdate,
  type WayToPay,
} from "./types"

/**
 * WHAT THE FEE-COLLECTION SCREEN SAYS — every sentence lifted out of
 * `qhub_handoff/b137/Fee Collection.dc.html`, and none of it authored here.
 *
 * ===================================================================
 * WHY THE COPY IS IN A .ts AND NOT IN THE COMPONENT
 * ===================================================================
 * Three of these are COMPOSED — the mode line, the four effects and the pill
 * all read the stored state and the school's short name — so they are rules
 * with words in them, not layout. The canvas composes them in `renderVals`
 * (:142-153), which is the same separation: the view model computes the
 * sentence, the markup only places it.
 *
 * That also makes them assertable without rendering anything, which is what
 * lets the suite pin them character for character. A string pinned inside JSX
 * is pinned against whatever the lift happened to type.
 *
 * ===================================================================
 * THE MONEY IS KOBO IN AND DRAWN NAIRA OUT
 * ===================================================================
 * `accessRateMinor` is minor units on the wire; the canvas's own state holds
 * naira and prints it through `N()` (`toLocaleString("en-NG")`, which the
 * console's date sweep forbids outright and which would group a contract
 * figure differently for an operator in Berlin). So the conversion runs
 * through `naira()` — the one kobo-to-naira formatter this console has, shared
 * rather than copied, written for exactly this and grouped by hand.
 */

/* ------------------------------------------------------------------ the pill */

export interface DrawnPill {
  text: string
  color: string
  background: string
}

/**
 * `modePill` (:143), all three states.
 *
 * The middle dots are U+00B7, as drawn. Keyed by the union rather than by
 * `string`, so a fourth mode reddens the typecheck here instead of drawing an
 * empty pill in production.
 */
export const MODE_PILLS = {
  qverse: {
    text: "QVERSE COLLECTS ONLINE",
    color: "var(--accent)",
    background: "var(--accent-soft)",
  },
  manual: {
    text: "SCHOOL COLLECTS · MANUAL",
    color: "var(--warn)",
    background: "var(--warn-bg)",
  },
  api: {
    text: "SCHOOL COLLECTS · API",
    color: "var(--warn)",
    background: "var(--warn-bg)",
  },
} as const satisfies Record<CollectionMode, DrawnPill>

/* ------------------------------------------------------------- the mode line */

/**
 * `modeLine` (:145) — what this mode means, in the canvas's words.
 *
 * A SWITCH OVER THE WHOLE UNION, with no default. The canvas asks `isApi`,
 * then `man`, then falls through to the Qverse sentence — so a fourth mode
 * would silently take the sentence that says Qverse collects every fee, which
 * is the one claim about a school's money that must never be made by default.
 * Exhausted here instead: a mode the server grows stops the build.
 */
export function modeLine(mode: CollectionMode, short: string): string {
  switch (mode) {
    case "api":
      return `Students pay ${short} directly. ${short}'s payment system reports who has paid through an API, and Qverse marks those invoices paid. The LMS lock and held results still apply until then.`
    case "manual":
      return `Students pay ${short} directly. ${short} sends Qverse a list of students who have paid, and those invoices are marked paid. The bursary can also record or confirm single payments. The LMS lock and held results still apply until then.`
    case "qverse":
      return `Qverse collects every fee online through the gateway and remits ${short}'s share monthly in Settlements.`
  }
}

/* ---------------------------------------------------------------- the effects */

export interface DrawnEffect {
  title: string
  said: string
}

/**
 * `effects` (:153) — the four cards under the form, drawn only while the school
 * collects its own fees.
 *
 * Two of the four change with the ACCESS setting and one with the MODE, which
 * is why this takes the state and not just the short name: "No remittance
 * statements" names the invoiced rate on `invoice` and says Qverse keeps the
 * access fee on `online`, and "Gates still apply" says "the list or API" on
 * `api` where it says "the list" on `manual`.
 */
export function effectsDrawn(
  state: {
    mode: CollectionMode
    accessVia: AccessWay
    accessRateMinor: number
  },
  short: string
): DrawnEffect[] {
  return [
    {
      title: "Students pay the school",
      said: `The app shows ${short}'s account and the bursary. No card payments through Qverse${
        state.accessVia === "online" ? ", except the access fee." : "."
      }`,
    },
    {
      title: "Payments are recorded here",
      said: "Confirmed payments mark the student's invoice paid straight away.",
    },
    {
      title: "Gates still apply",
      said: `The LMS locks and results are held until the list${
        state.mode === "api" ? " or API" : ""
      } marks the fee paid.`,
    },
    {
      title: "No remittance statements",
      said:
        state.accessVia === "invoice"
          ? `Qverse invoices ${short} ${naira(state.accessRateMinor)} per registered student each session.`
          : "Qverse keeps the access fee students pay online; nothing else passes through Qverse.",
    },
  ]
}

/* ------------------------------------------------------------ the bank fields */

/**
 * `bankF` (:148) — the three fields under "Students pay into", in the drawn
 * order, each with the face the canvas gives it and the two keys it answers to.
 *
 * `read` is the field in the GET's `bank` object and `wire` is the key the PUT
 * takes; they differ, and a surface that guessed one from the other would send
 * `name` and be told nothing was updated.
 *
 * THE MONO FACE IS THE PRODUCTION SPELLING of the canvas's `'Geist Mono',
 * monospace` — the variable first, as every other console surface writes it,
 * so a loaded font is used where it is loaded.
 */
export const BANK_FIELDS = [
  { label: "Bank", read: "name", wire: "bankName", mono: false },
  {
    label: "Account number",
    read: "accountNumber",
    wire: "bankAccountNumber",
    mono: true,
  },
  {
    label: "Account name",
    read: "accountName",
    wire: "bankAccountName",
    mono: false,
  },
] as const satisfies ReadonlyArray<{
  label: string
  read: keyof FeeCollectionBank
  wire: "bankName" | "bankAccountNumber" | "bankAccountName"
  mono: boolean
}>

/** The one bank key a field writes, narrowed to the three that are nullable. */
export type BankWireKey = (typeof BANK_FIELDS)[number]["wire"]

/* --------------------------------------------------------- the ways-to-pay set */

/**
 * WHAT A CLICK ON A WAY-TO-PAY CHIP DOES — the canvas's own rule (:150).
 *
 * Unchecking the LAST remaining way is refused, in the sentence the canvas
 * says and the controller holds as `SAY_A_WAY_TO_PAY`, and nothing is sent.
 * The server refuses the same thing, typed, for any client that does not draw
 * this; this is the drawn half, which is why it refuses before a request
 * rather than after one.
 *
 * THE SET IS COMPOSED IN `WAYS_TO_PAY` ORDER, which is the order the server
 * stores whatever arrives (the controller filters its own constant by what was
 * sent, explicitly so that two clients sending one set store one value). The
 * canvas pushes a re-checked way onto the end; a request whose body depended
 * on the order somebody clicked in would differ from the stored row for no
 * reason anybody could see.
 */
export type WaysToPayChange =
  | { ways: WayToPay[]; refusal?: undefined }
  | { refusal: string; ways?: undefined }

export function toggleWaysToPay(
  current: ReadonlyArray<WayToPay>,
  way: WayToPay
): WaysToPayChange {
  const on = current.includes(way)

  if (on && current.length === 1) {
    return { refusal: SAY_A_WAY_TO_PAY }
  }

  const next = on ? current.filter((other) => other !== way) : [...current, way]

  return { ways: WAYS_TO_PAY.filter((candidate) => next.includes(candidate)) }
}

/* ------------------------------------------------------------- the rate field */

/**
 * WHAT AN OPERATOR TYPED IN THE RATE FIELD, IN KOBO.
 *
 * The drawn field is a TEXT field holding a formatted figure — `rateV = N(rate)`
 * — and the canvas reads it back by throwing away everything that is not a
 * digit (`+e.target.value.replace(/\D/g, "") || 0`, :152). That works there
 * because its own state is whole naira. It does not work against a kobo
 * column: `naira(750050)` draws "₦7,500.50", and stripping the non-digits out
 * of that reads 750050 NAIRA — a hundredfold rise in the access fee, written
 * by a field nobody meant to edit.
 *
 * So the decimal point is kept and read as kobo, and everything else is
 * discarded exactly as the canvas discards it. `naira()` is the only thing
 * that writes this field, so this is its exact inverse for every value
 * `naira()` can produce, and a plain "7500" still means ₦7,500.
 *
 * The ceiling and the integer rule are not asked here: they belong to
 * `accessRateMinorSchema`, which the caller parses with before sending.
 */
export function minorFromTypedNaira(typed: string): number {
  const cleaned = typed.replace(/[^0-9.]/g, "")
  const dot = cleaned.indexOf(".")

  const whole = (dot === -1 ? cleaned : cleaned.slice(0, dot)).replace(
    /\./g,
    ""
  )
  const kobo =
    dot === -1
      ? ""
      : cleaned
          .slice(dot + 1)
          .replace(/\./g, "")
          .slice(0, 2)

  const major = whole === "" ? 0 : Number(whole)
  const minor = kobo === "" ? 0 : Number(kobo.padEnd(2, "0"))

  return major * 100 + minor
}

/**
 * The partial PUT a single bank field makes.
 *
 * ONE KEY PER FIELD, because every server rule is `sometimes` and the two
 * refusals are asked of the SETTLED state: a body that resent the other two
 * fields would re-offer values nobody touched and could earn a refusal for a
 * stale one.
 */
export function bankFieldBody(
  wire: BankWireKey,
  value: string
): FeeCollectionUpdate {
  /*
   * AN EMPTIED FIELD IS SENT AS NULL, not as "". The columns are nullable and
   * the rules are `nullable`, so null is the clearing value; an empty string
   * would store a bank whose name is nothing, which `bankIsNamed()` would then
   * have to decide about.
   */
  const trimmed = value.trim()
  const next = trimmed === "" ? null : trimmed

  /*
   * SPELLED OUT RATHER THAN COMPUTED. `{ [wire]: next }` types as an index
   * signature, which would satisfy `FeeCollectionUpdate` for any key at all —
   * including a misspelled one. Written this way, a key that is not one of the
   * three stops compiling.
   */
  switch (wire) {
    case "bankName":
      return { bankName: next }
    case "bankAccountNumber":
      return { bankAccountNumber: next }
    case "bankAccountName":
      return { bankAccountName: next }
  }
}

/* ------------------------------------------------ B139 §6a · the open ends */

/**
 * THE SEVEN OPEN ENDS §6a CLOSES, and the three sentences it draws for states
 * the canvas never had.
 *
 * Every string below is B139 §6a's, quoted from the ruling rather than
 * composed here, with one exception noted at `setByLine`.
 */

/**
 * §6a item 1 · the payment-API chip, which cannot be chosen yet.
 *
 * "The chip reads 'School collects · payment API · coming soon' in muted ink.
 * Pressing it changes nothing and toasts… A school already set to `api` keeps
 * it and shows the card, read-only. The API card isn't drawn disabled."
 *
 * COMPOSED FROM `MODE_LABELS.api` rather than retyped, so the two halves of
 * the chip cannot drift: the first is the canvas's label for the stored mode
 * and the suffix is §6a's.
 */
export const API_COMING_SOON_SUFFIX = " · coming soon"

/** §6a item 1's toast, verbatim. */
export const API_COMING_SOON_TOAST =
  "The payment API option opens when Qverse can read a school's system. Use the paid list until then."

/**
 * §6a item 2 · the paid list has no endpoint yet, and the mode may still be
 * chosen.
 *
 * ABOVE THE EFFECTS CARDS, which is where §6a's own wiring section puts it
 * ("the paid-list placeholder note is above the effects cards"). Item 2's
 * prose says "below the effects list"; the two disagree inside one bundle and
 * the wiring section is the one written for the lift, so it is the one
 * followed. Worth a word from Design if the prose was the intended one.
 */
export const PAID_LIST_PLACEHOLDER_NOTE =
  "Uploading the paid list opens in the next Qverse update. Until then, send the list to support@qverselearning.org."

/**
 * §6a item 3 · the access rate's refusal, in the bank card's error slot.
 *
 * "The access fee can't be more than {ceiling}. Nothing was saved." — and
 * §6a says the ceiling is the SERVER's, not the canvas's ₦10,000, which is
 * why this takes it rather than holding one. It arrives as
 * `accessRateCeilingMinor`, kobo, from the same constant that bounds the rule.
 *
 * "Nothing was saved" is the whole point of the sentence: the figure stays in
 * the field, as §6a says it must, so the operator corrects their own value
 * rather than finding the stored one back under a toast.
 */
export function accessRateRefusal(ceilingMinor: number): string {
  return `The access fee can't be more than ${naira(ceilingMinor)}. Nothing was saved.`
}

/**
 * §6a item 4 · who chose the mode and when, under the mode selector.
 *
 * THE MIDDLE DOT IS RULED NOW — B144 §B7, which closes the gap this docblock
 * used to record: "The set-by line: 'Set by {name} · {d Mon yyyy} · {HH:MM}'.
 * Middle dots throughout, no comma."
 *
 * §6a had written "{d Mon yyyy, HH:MM}" — a comma — where every other console
 * surface writes "11 Sep 2025 · 10:00" through `dayYearTimeWat`, a form
 * bundles 60 and 63 ruled and a repo-wide sweep holds. The shared formatter
 * was used anyway, on the reasoning that spelling one timestamp differently
 * from every other is the drift the whole date module exists to prevent, and
 * the departure was flagged for Design to confirm. §B7 confirms it and
 * withdraws the comma by name, so this is no longer a departure at all.
 */
export function setByLine(name: string, drawnAt: string): string {
  return `Set by ${name} · ${drawnAt}`
}

/** §6a item 4's other half, for a school nobody has chosen for. */
export const SET_BY_NEVER = "Not set yet · Qverse collects online by default"

/*
 * §6a item 5's purpose line is NOT here. It replaces a constant that
 * already existed — `COLLECTION_PANE_PURPOSE` in `signpost.ts`, read by
 * the drawer's pane AND by the full screen — so it is replaced there
 * rather than added here beside it. Two constants for one line is how the
 * two surfaces end up saying different things.
 */

/* ------------------------------------- §6a · the six loading and refused lines */

/**
 * THE THREE READ STATES, now Design's rather than authored.
 *
 * `FeeCollectionPanel` and the drawer's `FeeCollectionTab` each held two
 * sentences of their own, both recording in their docblocks that they were
 * "the only copy on this surface that Design did not write — so they are the
 * first thing to replace if it ever treats these states". §6a treats them.
 */

/** "Loading…", with no other copy. One character: U+2026, not three dots. */
export const READ_LOADING = "Loading…"

/**
 * The grant labels Design has drawn, keyed by the grant the server refuses
 * with.
 *
 * Keyed by the permission string because that is what the refusal carries; a
 * grant not listed here has no drawn label and must not be given an invented
 * one — `grantRefusal` answers the generic failure instead.
 *
 * §6a drew the first two. B143 §4 adds the last three, "in the same form", for
 * the registration-form surfaces: without them an operator refused the form
 * read was told "This didn't load. Try again." for a 403 that retrying cannot
 * fix, which is the exact reading §6a's ordering was written to prevent.
 *
 * THE TABLE LIVES HERE AND NOT BESIDE EACH SURFACE. It is already read by the
 * fee screen, its drawer pane and the drawer's registration-form pane; a
 * second table would be a second answer to "what is this grant called", and
 * the labels are what an operator repeats to a platform owner.
 */
export const GRANT_LABELS: Record<string, string> = {
  /* §6a */
  "infrastructure.read": "Infrastructure · view",
  "sites.view": "Websites · view",

  /* B143 §4 */
  "regforms.read": "Registration forms · view",
  "regforms.manage": "Registration forms · manage",
  /*
   * NEEDED BY §5, not by the form read: the admission list is gated on
   * `contracts.read` — B93 ruling 9's reasoning, unchanged by B143 — so a
   * refusal there names a grant from a different family than the tab it sits
   * in.
   */
  "contracts.read": "Fees & contracts · view",

  /*
   * B144 §A2 — the console's main WRITE grant, and the first label drawn for
   * one.
   *
   * Every label above guards a READ. This one is what a refused press
   * reports, which is why §A2 pairs it with the composer's write arm: the
   * drawer's own writes (the school's profile, its primary admin, its custom
   * domain) all gate on it, and until now a refusal naming it had no label at
   * all and fell through to the generic failure.
   */
  "institutions.update": "Institutions · edit",
}

/**
 * B144 §A2 — WHAT THE OPERATOR IS TOLD, FOR A READ AND FOR A WRITE.
 *
 * ===================================================================
 * TWO VERBS, BECAUSE "see" IS WRONG ABOUT A REFUSED PRESS
 * ===================================================================
 * §6a drew the read arm only, and it is the one that shipped. A write refused
 * for want of a grant was reaching the same sentence — "Your role can't see
 * this" — about a control the operator could see perfectly well and had just
 * pressed. §A2 draws the pair.
 *
 * ===================================================================
 * AND A SENTENCE FOR A GRANT WITH NO LABEL, WHICH §A2 CALLS "a bug"
 * ===================================================================
 * It is a bug because §A2 also rules that "every grant a console route checks
 * gets a label". Until that is true the fallback is reachable, and §A2 words
 * it rather than leaving the operator with nothing: "a bug, but a sentence
 * anyway".
 *
 * THIS REPLACES `null`. The old composer answered null for an unlabelled
 * grant and every caller then fell through to its own generic failure — which
 * for a read meant "This didn't load. Try again." on a 403 that retrying
 * cannot fix, the exact reading §6a's ordering exists to prevent.
 *
 * `grantRefusalOrNull` keeps the old behaviour for the one caller that needs
 * it: `readState` has to tell a labelled refusal from an unlabelled one to
 * decide whether to offer Try again.
 */
export const GRANT_UNLABELLED =
  "Your role can't do this. Ask a platform owner to check your role."

export function grantRefusal(
  grant: string,
  mode: "read" | "write" = "read"
): string {
  const label = GRANT_LABELS[grant]

  if (label === undefined) return GRANT_UNLABELLED

  return mode === "write"
    ? `Your role can't change this. Ask a platform owner for ${label}.`
    : `Your role can't see this. Ask a platform owner for ${label}.`
}

/**
 * The composer's answer, or null when the grant has no drawn label.
 *
 * ONLY `readState` SHOULD WANT THIS. The distinction it carries is not about
 * words but about the Try again button: §6a offers a retry for a read that
 * FAILED and not for one that was REFUSED, and an unlabelled grant used to be
 * indistinguishable from a failure. It still is, pending §A2's 37 missing
 * labels — see the escalation in `grants.labelled.test.ts`.
 */
export function grantRefusalOrNull(
  grant: string,
  mode: "read" | "write" = "read"
): string | null {
  return GRANT_LABELS[grant] === undefined ? null : grantRefusal(grant, mode)
}

/** §6a's sentence for any other read failure, with its button. */
export const READ_FAILED = "This didn't load. Try again."

export const READ_FAILED_BUTTON = "Try again"

/**
 * WHICH OF §6a's THREE READ STATES A QUERY IS IN.
 *
 * Returned as data rather than as markup so both surfaces that need it — the
 * full screen and the drawer's pane — say the same sentence while keeping
 * their own type sizes and colours, and so the choice is assertable without
 * rendering either of them.
 *
 * THE ORDER IS THE POINT. A refusal for want of a grant is a DIFFERENT answer
 * from a read that failed: one tells the operator what to ask a platform owner
 * for, the other offers a retry. Checking the grant first is what keeps
 * "This didn't load. Try again." off a 403 that retrying cannot fix.
 *
 * A grant with no drawn label falls through to the generic failure rather than
 * being given an invented label — §6a names two, and a third is a design gap,
 * not a default.
 */
export function readState(
  error: unknown,
  isError: boolean
): { text: string; retry: boolean } {
  if (!isError) return { text: READ_LOADING, retry: false }

  const grant = missingPermission(error)
  const refused = grant === null ? null : grantRefusalOrNull(grant)

  return refused === null
    ? { text: READ_FAILED, retry: true }
    : { text: refused, retry: false }
}

/**
 * B144 §A1 — THE CONSOLE'S FAILURE VOICE: ONE SENTENCE EACH.
 *
 *   "A write the server failed (5xx or an unmapped code): 'Something went
 *    wrong on our side — nothing changed. Try again.' A read that failed:
 *    'This didn't load. Try again.' No connection: 'Couldn't reach Qverse.
 *    Check your connection and try again.' Typed refusals keep their own
 *    drawn sentences. Only the unexpected falls to these three."
 *
 * ===================================================================
 * THE READ ARM ALREADY SHIPPED; NEITHER OF THE OTHER TWO DID
 * ===================================================================
 * `READ_FAILED` above is §A1's read sentence, drawn by §6a and wired through
 * `readState`. §A1 marks the write sentence ✓ existing too, and it is — in
 * `src/lib/auth/recovery.ts` and one portal screen. Measured across the
 * console: of 92 `toast.error` sites, NOT ONE used it. Forty-eight distinct
 * per-verb strings stood in its place ("Could not change that plan", "Could
 * not raise that invoice", "Provisioning failed", …), with a further set
 * living as `envelopeMessage` fallbacks.
 *
 * ===================================================================
 * WHY THE SERVER'S OWN SENTENCE IS STILL PREFERRED
 * ===================================================================
 * §A1's last line is the operative one: "Typed refusals keep their own drawn
 * sentences." In the console those sentences ARE the server's, by a decision
 * this repo records in two places — `use-fee-collection-mutations.ts` ("THE
 * REFUSAL COPY IS THE SERVER'S") and `api-error.ts` ("The backend has spent a
 * lot of care on refusals that say exactly what went wrong and what to do
 * next, and none of it was reaching anybody"). So the composer asks for those
 * words first and falls to §A1's sentence only when the refusal carried none.
 *
 * This is NOT §A5(b), which forbids server English reaching a REGISTRAR. The
 * console's audience is the platform team.
 *
 * ===================================================================
 * THE ORDER, WHICH IS THE WHOLE DESIGN
 * ===================================================================
 *  1. never reached the server      → NO_CONNECTION  (retrying is the fix,
 *                                     but not until the connection is back)
 *  2. refused for want of a grant   → §A2's write arm, which names the grant
 *  3. the refusal carried words     → those words, verbatim
 *  4. anything else                 → WRITE_FAILED
 *
 * 1 BEFORE 4 because "Something went wrong on our side" is a lie about a
 * dropped connection, and 2 BEFORE 3 because a 403's body says "This action
 * is unauthorized" where §A2 says which grant to ask for.
 */
export const WRITE_FAILED =
  "Something went wrong on our side — nothing changed. Try again."

export const NO_CONNECTION =
  "Couldn't reach Qverse. Check your connection and try again."

/**
 * What a console write says when it fails — §A1's four arms, in order.
 *
 * `drawn` IS FOR A SURFACE WHOSE CANVAS WORDED ITS OWN LAST RESORT, and there
 * is one: the fee screen's `act()` drew "That change didn't save." for exactly
 * this moment, and §B7 re-words it rather than withdrawing it. §A1's sentence
 * is the default for the console's other 90-odd writes, which had no drawn
 * fallback at all — only an engineer's.
 *
 * It is NOT a way to keep a per-verb string: §A1 deleted those. A caller
 * passing something here is asserting that Design drew it for this surface,
 * and the citation belongs beside the call.
 */
export function writeFailure(error: unknown, drawn: string = WRITE_FAILED) {
  if (noConnection(error)) return NO_CONNECTION

  const grant = missingPermission(error)

  if (grant !== null) return grantRefusal(grant, "write")

  return envelopeMessage(error, drawn)
}

/**
 * The fee screen's own last resort — `Fee Collection.dc.html`'s `act()` at
 * :137, re-worded by B144 §B7 ("the estate uses contractions"; B110's "did
 * not" is withdrawn).
 */
export const CHANGE_NOT_SAVED = "That change didn't save."

/* ═════════ the payment-API card and the couldn't-match card — :71-101 ═════ */

/**
 * THE SECOND AND THIRD OF THE SCREEN'S FIVE CARDS, drawn at last.
 *
 * ===================================================================
 * WHAT WAS ACTUALLY MISSING, AND WHAT WAS NOT
 * ===================================================================
 * `FeeCollectionPanel`'s docblock said four of the five cards "read and write
 * state that endpoint does not carry (`st.lists`, `st.api`, `st.claims`, all
 * of it the canvas's own `localStorage`)". Two thirds of that was right when
 * it was written and is not now:
 *
 *   - `st.api` IS carried. `show()` ends with `'api' =>
 *     SchoolApiConnection::card()`, which serves the endpoint, whether a key
 *     is set, the unit and its options, the schedule and its labels, the
 *     field map and its defaults, the status, the last sync, the runs, the
 *     blocking sentence and the refused rows. The console's `FeeCollection`
 *     interface simply did not model the key.
 *   - `st.claims` IS NOT CARRIED, and an earlier version of this note said
 *     it was — that it arrived "inside that same `api.refused`". It does not,
 *     and the two are not the same thing. `api.refused` is the canvas's
 *     `A.unmatched`: rows the importer could not settle. `st.claims` is the
 *     PAYMENTS LEDGER (`collection.js:29-35`) — a matched row becomes a
 *     confirmed claim, a student can submit a pending one, and the bursary
 *     confirms, rejects with a reason or records a counter payment. No model,
 *     no table and no route for that state machine exists in either repo; the
 *     only "pending claim" in the API is accommodation's, which is unrelated.
 *     It is recorded in `DEFERRED_BACKLOG.md` rather than inferred from here.
 *   - the refused rows are also served separately at
 *     `GET …/fee-collection/refusals`.
 *   - `st.lists` IS NOT, in this console, and must not be: the user's ruling
 *     of 2026-10-26 (`DEFERRED_BACKLOG.md` §0 of the ingestion
 *     prerequisites) corrects `RULINGS_B133.md` §1 and puts the upload, the
 *     template download and the "couldn't match" ACTIONS in the SCHOOL'S
 *     portal behind `payments.manage`. Drawing them here would ship against
 *     a ruling.
 *
 * ===================================================================
 * THREE DRAWN CONTROLS ARE WITHHELD, FOR THE ROUTE TABLE'S REASON
 * ===================================================================
 * `Test connection` (:73), `Sync now` (:73) and `Dismiss` (:99) exist only on
 * the SCHOOL's host — `routes/api/fee.php` has `POST …/api/test`,
 * `POST …/api/sync` and `POST …/refusals/{row}/dismiss`; the platform route
 * table has none of the three. The console CONFIGURES the connection and the
 * school OPERATES it, which is the same split `updateApi`'s own refusal
 * states: once a school is live, "its payments API is its own to change in
 * its portal".
 *
 * A button whose press 404s is worse than an absent one, and the same
 * judgement was made on the Websites pane's editable custom-domain field. The
 * three are enumerated below so the gap is a list rather than a silence.
 */

/** The three the console cannot press, with the host that owns each. */
export const API_CONTROLS_WITHOUT_A_CONSOLE_ROUTE = [
  { label: "Test connection", route: "POST /api/v1/fee/collection/api/test" },
  { label: "Sync now", route: "POST /api/v1/fee/collection/api/sync" },
  {
    label: "Dismiss",
    route: "POST /api/v1/fee/collection/refusals/{row}/dismiss",
  },
] as const

/**
 * The status pill — `:187`.
 *
 * `ok` / `error` / else in the canvas; `connected` / `failing` / `untested`
 * on the wire. The third is the one that matters: a connection nobody has
 * tested is NOT a failing one, and drawing it in neg would have an operator
 * chasing a fault that has not happened.
 */
export function apiPill(status: string): {
  text: string
  color: string
  background: string
} {
  if (status === "connected") {
    return {
      text: "CONNECTED",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    }
  }

  if (status === "failing") {
    return { text: "FAILING", color: "var(--neg)", background: "var(--neg-bg)" }
  }

  return {
    text: "NOT TESTED",
    color: "var(--txt3)",
    background: "var(--panel)",
  }
}

/** The drawn "never" for a sync that has not happened — `ago()`, `:173`. */
export const NEVER = "never"

/** And the drawn "just now", under a minute. */
export const JUST_NOW = "just now"

/**
 * "Last sync {ago}" — `:188` over `ago()` at `:173`.
 *
 * THE CANVAS'S THREE BRANCHES: nothing recorded is "never", under a minute is
 * "just now", under an hour is "{n} min ago", and anything older falls back
 * to the date.
 *
 * `now` IS INJECTED rather than read, so this is testable and so the Lagos
 * day the fallback prints comes from the one helper every console date goes
 * through. A relative line read off the reader's own clock is the defect
 * `console-dates.test.ts` exists to stop.
 */
export function lastSyncSaid(
  at: string | null,
  now: Date = new Date()
): string {
  return `Last sync ${syncAgo(at, now)}`
}

export function syncAgo(at: string | null, now: Date = new Date()): string {
  if (at === null || at === "") {
    return NEVER
  }

  const then = Date.parse(at)

  if (Number.isNaN(then)) {
    return NEVER
  }

  const minutes = Math.round((now.getTime() - then) / 60_000)

  if (minutes < 1) {
    return JUST_NOW
  }

  if (minutes < 60) {
    return `${minutes} min ago`
  }

  return dayYearWat(at)
}

/**
 * The API key field's placeholder — `:190`.
 *
 * B152 §2's words for a stored secret, which the gateway cards already use:
 * the value has no route that returns it, so the field says that it is set
 * rather than showing anything.
 */
export function apiKeyPlaceholder(keySet: boolean, short: string): string {
  return keySet
    ? "Set · stored encrypted · never shown"
    : `Paste the key ${short} gave you`
}

/** The endpoint field's own label and placeholder — `:76`. */
export const API_ENDPOINT_LABEL =
  "Endpoint (HTTPS, returns paid students as JSON)"

export const API_ENDPOINT_PLACEHOLDER =
  "https://portal.kasu.edu.ng/api/payments"

export const API_KEY_LABEL = "API key"

export const API_KEY_SAVE = "Save key"

/** The schedule chips' heading — `:79`. */
export const API_SCHEDULE_LABEL = "Check for new payments"

/** The unit chips' heading — `:83`. */
export const API_UNIT_LABEL = "Their amounts are in"

/** The two mapping headings — `:86` and `:88`. */
export const API_FIELD_MAP_LABEL = "Their field → our field"

export const API_FEE_MAP_LABEL = "Their fee code → our fee"

/**
 * What each unit means, in money — `unitNote`, `:195`.
 *
 * ===================================================================
 * THE SECOND SENTENCE IS WITHHELD, AND IT IS NOT A TRIM FOR BREVITY
 * ===================================================================
 * The drawn note ends "Test connection shows the first rows converted, so you
 * can check them." The console has no Test connection — the verb is the
 * school's (see `API_CONTROLS_WITHOUT_A_CONSOLE_ROUTE`) — so that clause would
 * point an operator at a control that is not on their screen.
 *
 * The first sentence is the one that does the work, and it does it alone: it
 * says what the stored choice MEANS, which is the whole reason the field is
 * not defaulted. Raised with Design rather than re-worded here.
 *
 * THE THIRD BRANCH IS THE IMPORTANT ONE. `api_unit` is nullable and there is
 * no default, deliberately: "a wrong unit multiplies or divides every payment
 * by 100". That sentence ships whole, because it names a consequence and not
 * a control.
 */
export function unitNote(unit: string | null): string {
  if (unit === "naira") {
    return "1500.00 is read as ₦1,500.00."
  }

  if (unit === "kobo") {
    return "150000 is read as ₦1,500.00."
  }

  return (
    "Required. There's no default: a wrong unit multiplies or divides " +
    "every payment by 100."
  )
}

/** What each unit chip is called. The wire's words are not the drawn ones. */
export const UNIT_LABELS: Record<string, string> = {
  kobo: "Kobo",
  naira: "Naira",
}

export function unitLabel(unit: string): string {
  return UNIT_LABELS[unit] ?? unit
}

/**
 * The five field-map rows, in the drawn order with the drawn labels —
 * `maps`, `:200`.
 *
 * KEYED BY THE SERVER'S FIELD NAMES, not the canvas's. The canvas writes
 * `matric / fee / amount / ref / paidAt`; `SchoolApiFields` names them
 * `matric_no / fee_code / amount_minor / reference / paid_at`, and those are
 * the keys the wire's map uses and the PUT validates. The LABELS are the
 * canvas's, verbatim.
 *
 * ORDER IS THE CANVAS'S and not the defaults map's, because the drawn order
 * is the order a bursary's own sheet reads: who, what, how much, which
 * payment, when.
 */
export const API_FIELD_ROWS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "matric_no", label: "Matric number" },
  { key: "fee_code", label: "Fee code" },
  { key: "amount_minor", label: "Amount" },
  { key: "reference", label: "Reference" },
  { key: "paid_at", label: "Paid on" },
]

/**
 * One sync run's line — `syncs`, `:202`.
 *
 * "{n} matched" with " · {m} couldn't match" appended only when there were
 * any, and "No new payments" for a run that read nothing. The canvas asks
 * `s.got`; the wire carries the counts, so this asks whether the run read any
 * rows at all.
 */
export function syncRunLine(counts: {
  rows: number
  matched: number
  unreadable: number
}): string {
  if (counts.rows === 0) {
    return "No new payments"
  }

  const unmatched = counts.rows - counts.matched

  return unmatched > 0
    ? `${counts.matched} matched · ${unmatched} couldn't match`
    : `${counts.matched} matched`
}

/**
 * Where a refused row came from — `uns`, `:204`.
 *
 * "Line {n}" for an upload, counting the header as line 1, and "From the API"
 * for a pull. The SOURCE decides, which is why the wire carries `where`: a
 * client inferring it from the number would call line 0 an API row.
 */
export function refusedWhere(row: { where: string; line: number }): string {
  return row.where === "api" ? "From the API" : `Line ${row.line}`
}

/** The couldn't-match card's heading and its one sentence — `:98`. */
export function couldNotMatchHeading(count: number): string {
  return `Couldn't match · ${count}`
}

export const COULD_NOT_MATCH_NOTE =
  "These invoices stay unpaid until fixed at source and sent again."
