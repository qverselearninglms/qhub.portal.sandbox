/**
 * "BEFORE PUBLISHING" — the checklist's drawn sentences.
 *
 * THE SERVER SENDS CODES, THE CLIENT WRITES THE SENTENCE. That division is
 * the one the rest of this estate uses, and it is load-bearing here: the
 * sentences name the SCHOOL ("…lands in Unilag's own account"), and a server
 * composing them would be writing a tenant's short name into a platform
 * response for a pane that already knows it.
 *
 * The API answers `{ canPublish, blocks, warns, informs }`, each entry
 * `{ code, context }`. Only BLOCKS stop a publish — warns and informs do not
 * enter into `canPublish`, because a fee priced at nothing is a decision and a
 * fee with no amount set is unfinished.
 *
 * TEN CODES, NOT THE CANVAS'S ELEVEN. The canvas also raises "two active rows
 * cover the same scope" (`idSeen`, `Fee Contract Setup.dc.html:475`); the
 * server does not emit it, and that gap is recorded as deferred rather than
 * guessed at here. An unknown code therefore has to draw SOMETHING rather than
 * vanish — see `composeCheck`.
 */

import { naira } from "@/modules/institutions/drawer/feeContractMoney"

export type CheckSeverity = "block" | "warn" | "inform"

export type WireCheck = {
  code: string
  context: Record<string, unknown>
}

export type WireChecklist = {
  canPublish: boolean
  blocks?: WireCheck[]
  warns?: WireCheck[]
  informs?: WireCheck[]
}

export type DrawnCheck = {
  code: string
  severity: CheckSeverity
  /** ✕ for a block, ! for a warn, i for an inform — the canvas's own marks. */
  mark: "✕" | "!" | "i"
  text: string
}

const MARKS: Record<CheckSeverity, DrawnCheck["mark"]> = {
  block: "✕",
  warn: "!",
  inform: "i",
}

/**
 * Re-exported so a check's sentence and a fee row draw the same figure.
 *
 * One formatter, because "everyone pays ₦25,000" in a warning and "₦25,000" on
 * the row beside it are the same number and must not be able to disagree.
 */
export { naira }

/** The remittance cadence, as the sentence names it. */
function cadenceLabel(cadence: unknown): string {
  const value = String(cadence ?? "").toLowerCase()

  return value === "" ? "remittance" : value
}

const str = (context: Record<string, unknown>, key: string): string =>
  String(context[key] ?? "")

/**
 * One check's sentence.
 *
 * AN UNKNOWN CODE DRAWS ITSELF rather than returning null. The server's
 * vocabulary can grow ahead of this map — the canvas already names a check the
 * server does not emit, so the reverse is a question of when — and a pane that
 * silently dropped an unrecognised BLOCK would show a clean checklist beside a
 * Publish button the API refuses, with nothing on screen saying why. Printing
 * the raw code is ugly and tells the operator there is something to ask about.
 */
export function composeCheck(
  check: WireCheck,
  severity: CheckSeverity,
  school: string
): DrawnCheck {
  const c = check.context ?? {}
  const name = str(c, "name")
  const mark = MARKS[severity]

  const text = ((): string => {
    switch (check.code) {
      case "FEE_HAS_NO_AMOUNT":
        return `${name} has no amount.`

      case "FEE_IS_FREE":
        return (
          `${name} is free (₦0). Students get a ₦0 invoice, marked paid with ` +
          "receipt NO CHARGE, so anything it unlocks unlocks at once."
        )

      case "SPLIT_SHARE_OUT_OF_RANGE":
        return `${name}: Qverse's share must be between 1% and 99%.`

      case "RULES_MODE_WITH_NO_RULES":
        return (
          `${name} varies by student but has no rules — everyone pays ` +
          `${naira(Number(c.amountMinor ?? 0))}.`
        )

      case "NEEDS_THE_SCHOOLS_GATEWAY":
        return (
          `${name} lands in ${school}'s own account — ${school}'s gateway ` +
          "must be live (console → Payments) before students can pay it."
        )

      case "GOES_ON_THE_REMITTANCE_STATEMENT":
        return (
          `${name}: ${school}'s share goes on the ` +
          `${cadenceLabel(c.remitCadence)} remittance statement.`
        )

      case "DUPLICATE_FEE_NAME":
        return "Two fees have the same name — students couldn't tell them apart."

      case "COLLECTS_NOTHING":
        return `Qverse collects nothing for ${school}. That's allowed — students still register.`

      case "NO_ACCESS_FEE":
        return `No access fee — ${school}'s students get LMS access without paying Qverse.`

      case "NO_REGISTRATION_FEE":
        return "No registration fee — submitting the registration form raises no invoice."

      default:
        return check.code
    }
  })()

  return { code: check.code, severity, mark, text }
}

/**
 * The whole checklist, in the canvas's drawn order: blocks, then warns, then
 * informs.
 *
 * ORDER IS NOT COSMETIC. The only items that stop a publish are the blocks,
 * and the operator reading this panel is looking for what to fix — informs
 * first would bury three ✕ under a paragraph about remittance statements.
 */
export function drawChecklist(
  checklist: WireChecklist,
  school: string
): DrawnCheck[] {
  return [
    ...(checklist.blocks ?? []).map((c) => composeCheck(c, "block", school)),
    ...(checklist.warns ?? []).map((c) => composeCheck(c, "warn", school)),
    ...(checklist.informs ?? []).map((c) => composeCheck(c, "inform", school)),
  ]
}

/**
 * Whether the panel draws "✓ Nothing to fix."
 *
 * EMPTY MEANS EMPTY OF EVERYTHING, not empty of blocks. A contract with three
 * warns has things worth reading, and "Nothing to fix" over them is a lie the
 * operator would only discover by publishing.
 */
export function nothingToFix(checklist: WireChecklist): boolean {
  return drawChecklist(checklist, "").length === 0
}
