/**
 * How much of an announcement a row shows, and whether opening it is worth
 * anything.
 *
 * Design's rule (Q64): announcements carry one body, not a summary and a
 * remainder. The row shows the first ~140 characters, cut at a word boundary
 * with an ellipsis; opening reveals the whole thing. A body that already fits
 * in the row is not expandable — a control that opens onto exactly what the
 * reader is already looking at is worse than no control.
 *
 * So the split is the component's, not the composer's: there is no second
 * field to write and no way for a sender to get the two halves out of step.
 */

export const EXCERPT_LIMIT = 140

/** The ellipsis the rest of the product uses — the character, not three dots. */
const ELLIPSIS = "…"

export type Excerpt = {
  /** What the row shows. */
  text: string
  /** Whether there is more to reveal. False makes the row inert. */
  expandable: boolean
}

/**
 * A body cut to the row, and whether the row is showing less than the whole.
 *
 * `expandable` is derived by comparing what the row shows against what the
 * modal shows, rather than by asking which branch ran. The two are not the
 * same question: a body of 140 characters followed by a trailing newline is
 * longer than the limit and still has nothing to reveal, and so is one that
 * already ends in an ellipsis exactly where the row would have put one. Both
 * would have been an open onto what the reader was already looking at — the
 * one thing the rule names.
 *
 * The comparison is against the modal's rendering and not the raw body,
 * because the two differ in one direction only. The modal collapses runs of
 * spaces and tabs just as the row does; it keeps line breaks, which the row
 * does not. So a short announcement written as three paragraphs does have
 * more to show and stays expandable, while one containing a double space has
 * nothing more to show and does not.
 *
 * Cases the rule does not name, resolved toward showing less rather than
 * claiming more: a body of only whitespace is empty and inert; a body exactly
 * at the limit fits, the limit being inclusive; and a body with no space
 * before the limit — one long word, a URL — is cut at the limit itself, since
 * a word boundary that does not exist cannot be honoured and showing nothing
 * would be worse.
 */
export function excerpt(body: string): Excerpt {
  const source = body.trim()

  if (source === "") return { text: "", expandable: false }

  // The two renderings, compared against each other rather than against the
  // raw string. The modal is `pre-line`, which keeps line breaks and collapses
  // every other run of whitespace; the row collapses all of it onto one line.
  // Comparing against the raw body instead made a double space or a tab look
  // like something to reveal, and opening such a row showed the reader the
  // same sentence again.
  const shown = source.replace(/[^\S\n]+/g, " ")
  const line = shown.replace(/\s+/g, " ")
  const text = line.length <= EXCERPT_LIMIT ? line : `${clip(line)}${ELLIPSIS}`

  return { text, expandable: text !== shown }
}

/** The first EXCERPT_LIMIT characters, backed off to a word boundary. */
function clip(line: string): string {
  const cut = line.slice(0, EXCERPT_LIMIT)
  const lastSpace = cut.lastIndexOf(" ")
  const kept = lastSpace > 0 ? cut.slice(0, lastSpace) : cut

  // A back-off that lands on nothing is worse than a mid-word cut: the row
  // would carry an ellipsis over none of the announcement.
  return kept === "" ? cut : kept
}
