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
 * `expandable` is derived by comparing the two renderings rather than by
 * asking which branch ran, because the two are not the same question. A body
 * of 140 characters followed by a trailing newline is longer than the limit
 * and still has nothing to reveal; so is one that already ends in an ellipsis
 * of its own. Both would have been an open onto exactly what the reader was
 * already looking at — the one thing the rule names.
 *
 * The row and the modal also render whitespace differently: the row collapses
 * runs of it, and the modal honours line breaks. A short announcement written
 * as three paragraphs therefore does have more to show, even though nothing
 * was cut, and it stays expandable on the same test.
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

  // What the row actually puts on screen: one line, whitespace collapsed.
  const line = source.replace(/\s+/g, " ")
  const text = line.length <= EXCERPT_LIMIT ? line : `${clip(line)}${ELLIPSIS}`

  return { text, expandable: text !== source }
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
