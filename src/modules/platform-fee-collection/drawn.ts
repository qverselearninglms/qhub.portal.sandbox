import { naira } from "@/modules/institutions/drawer/feeContractMoney"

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
