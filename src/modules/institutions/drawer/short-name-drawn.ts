/**
 * THE IDENTITY CARD'S DRAWN COPY — B208 ask 6.
 *
 * Here rather than inline in `ShortNameCard` for one reason: every sentence
 * below agrees with a count, and agreement is the thing the card got wrong.
 * The lock chip shipped as a fixed "{n} statements use it", so a school with
 * one statement read "1 statements use it"; Q5 rules that it pluralises. A
 * conditional buried in JSX is a conditional nobody asserts, and there are now
 * four of them.
 *
 * WHY THE VERB MOVES TOO. A previous reading of this card declined to
 * pluralise, on the grounds that "1 statement use it" would be worse grammar
 * than the drawing — which was right about the half-measure and wrong about
 * the conclusion. Q5 gives both forms: "🔒 Locked — 1 statement uses it" and
 * "🔒 Locked — 3 statements use it". The verb agrees as well as the noun, so
 * the whole clause switches, not a trailing "s".
 */

/** MI:2515's chip, pluralised per B208 ask 6 Q5. */
export function lockedChip(statements: number): string {
  return statements === 1
    ? "🔒 Locked — 1 statement uses it"
    : `🔒 Locked — ${statements} statements use it`
}

/**
 * The rescue row's chip, which REPLACES the lock line rather than joining it.
 *
 * B208 Q1: a lock line beside this would contradict it — the whole point of
 * the row is that there is a way out, and "Locked" says there is not.
 */
export const RESCUE_CHIP = "In use · not confirmed"

/**
 * The rescue row's line — B208 ask 6 Q1, verbatim, with its own plural.
 *
 * It names what pressing the button does NOT do, which is the reason the press
 * needs no confirmation: nothing already sent changes, because the value being
 * confirmed is the one those documents already carry.
 */
export function rescueLine(
  statements: number,
  inUse: string,
  school: string
): string {
  const carries =
    statements === 1
      ? `1 statement already carries ${inUse}`
      : `${statements} statements already carry ${inUse}`

  return `${carries}. Using it changes nothing already sent, and lets ${school} issue Student IDs and finish go-live.`
}

/**
 * The stood-down row's line — B208 ask 6, "The stood-down state", verbatim.
 *
 * ONE SENTENCE FOR TWO CAUSES, which is Design's drawing and not an oversight
 * here: the lock stands down either because the segment is not a valid short
 * name OR because another school holds it, and the ruling draws only the
 * first. The API does not tell the card which applies
 * (`lockApplies` is one boolean), so a second sentence would have to be
 * invented along with the fact it reports. Raised rather than improvised.
 */
export function stoodDownLine(statements: number, inUse: string): string {
  const already =
    statements === 1
      ? "the 1 statement already sent stays as it is"
      : `the ${statements} statements already sent stay as they are`

  return `Statements went out as RS-${inUse}-…, which isn't a valid short name, so it can't be kept. Choose the name future statements will carry; ${already}.`
}

/** The typed confirmation's title — B208 ask 6 Q6. */
export function divergeTitle(next: string, school: string): string {
  return `Use ${next} on ${school}'s statements from now on?`
}

/**
 * The typed confirmation's body — B208 ask 6 Q6, verbatim.
 *
 * The example references are the ruling's own (`RS-{inUse}-202610` then
 * `RS-{new}-202611`): one month apart, so the pair reads as a before and an
 * after rather than two unrelated samples.
 */
export function divergeBody(
  statements: number,
  inUse: string,
  next: string
): string {
  const kept =
    statements === 1
      ? "The 1 statement already sent keeps its reference as issued"
      : `The ${statements} statements already sent keep their references as issued`

  return `${kept} (RS-${inUse}-202610). From the next statement, references read RS-${next}-202611. Nothing already sent is changed or reissued. Type ${next} to confirm.`
}

/**
 * Whether what the operator typed releases the affirmative.
 *
 * CASE-INSENSITIVELY, as Q6 says. The field itself upper-cases as you type, so
 * this is belt and braces — but it is the enforcement point `affirmativeReady`
 * calls, and a comparison that only worked because of a sibling control is the
 * kind that stops working when the sibling moves.
 */
export function divergeReady(typed: string, next: string): boolean {
  return typed.trim().toUpperCase() === next.trim().toUpperCase()
}
