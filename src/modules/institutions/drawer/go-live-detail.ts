/**
 * B207 asks 9 and 10 — THE LINE UNDER A GO-LIVE ROW.
 *
 * One rule, replacing three: print the detail when there is one.
 *
 * ===================================================================
 * THE SERVER OWNS THE REASON
 * ===================================================================
 * B206 §5 wanted a fixed sentence on a row the server could not evaluate.
 * Ask 9 narrows that to a FALLBACK — used only when the server sent no reason
 * at all — because everywhere else on this card the line is the API's own
 * words, and replacing a reason the server gave with a generic one costs the
 * operator the only thing on the row that says what to do.
 *
 * Row 13's old carve-out ("show the detail even when met, because the recorded
 * reference appears nowhere else") is no longer written down anywhere: it
 * falls out of this rule, since its met detail is non-empty. Ask 10 confirms
 * the exception survives, and this is how it survives without being special.
 */

export type ClauseLike = {
  state: "done" | "todo" | "unavailable"
  detail: string | null
}

/**
 * B206 §5's sentence, for an unevaluatable row with nothing else to say.
 */
export const UNEVALUATABLE = "This can't be checked right now."

/** The line to draw under a row, or null for no line. */
export function detailLine(item: ClauseLike): string | null {
  const detail = item.detail ?? ""

  if (detail.trim() !== "") return detail

  return item.state === "unavailable" ? UNEVALUATABLE : null
}
