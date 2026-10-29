/**
 * THE CONSOLE'S GO-LIVE STRIP — B144 §E1.
 *
 *   "Publish & share strip. Layout: one card at the top of the tab, headed
 *    'Go-live'. Two rows, each '{label} · {mark} · {detail}' with ✓, ✕ or —
 *    (none-ink).
 *    Registration form row: '✓ published v{n}', or '✕ {n} things to fix before
 *    publishing'. This is the same function as the signpost, on purpose.
 *    Admission list row: '✓ {n} students', '✕ not uploaded', or '— · needs
 *    Fees & contracts · view'.
 *    Once live: the card body is replaced by 'Live · managed by {short}'s
 *    registry'."
 *
 * ===================================================================
 * "THE SAME FUNCTION AS THE SIGNPOST" IS LITERAL
 * ===================================================================
 * The unmet half of the registration-form row is `registrationIssueCount`,
 * which B143 §2 extracted for the drawer signpost and which already carries
 * the singular and the plural. Composing a second count here is the drift §2
 * named: "the copy in the pane an operator glances at would be the one to go
 * stale."
 *
 * Its met half is NOT the signpost's chip. The chip says "V{n} LIVE" and §E1
 * says "published v{n}" — lower case, in the strip's detail column. Three
 * slots, three drawn wordings for one state, and each is Design's: the chip,
 * the signpost's "Published {d Mon yyyy}", and this.
 *
 * ===================================================================
 * THE ONE THING §E1 ASKS FOR THAT CANNOT BE BUILT
 * ===================================================================
 * "Once live: the card body is replaced by 'Live · managed by {short}'s
 * registry'." Going live is `tenants.live_at`, from B141 §2 — and it does not
 * exist. Not as a column, not as a payload field, nowhere in either repo. The
 * API says so itself, at the write path that would be gated on it:
 *
 *   "B141 §2's `live_at` is the switch that makes a real gate possible, and it
 *    is not built yet." (`TenantRegistrationFormService.php:653`)
 *
 * So `goLiveStrip` takes `live` as an argument it has no source for, and
 * `GO_LIVE_MANAGED` is exported and composed but nothing can set it true yet.
 * The alternative — deriving "live" from something else, the publish state
 * most obviously — is the exact mistake that write path's docblock exists to
 * prevent: "publishing the form would move the gate that controls the screen
 * that published it."
 *
 * ===================================================================
 * ONE WORD §E1 DOES NOT GIVE
 * ===================================================================
 * "✓ {n} students" has no singular, and an admission list of one would read
 * "1 students". The canvas pluralises every count it draws and gives the pair
 * where the number can be one — `gateway.js:89`'s "1 fee category isn't" /
 * "{n} fee categories aren't" is the nearest example, in the same bundle — so
 * the singular here follows that convention rather than shipping the error.
 * Raised all the same, because it is a word Design did not write.
 */

/** §E1's three marks, and the ink each one is drawn in. */
export const GO_LIVE_MARKS = {
  met: { mark: "✓", tone: "var(--accent)", detailTone: "var(--txt2)" },
  unmet: { mark: "✕", tone: "var(--neg)", detailTone: "var(--txt2)" },
  /*
   * `detailTone` IS THE CANVAS'S `r.dtone`, which it draws as a variable and
   * gives no value for. The unknown row takes the same none-ink as its mark,
   * which is B143 §5's own instruction for the one state both rulings word:
   * "in muted ink, with no ✓ or ✕. It's an unknown, not a pass or a fail."
   */
  unknown: { mark: "—", tone: "var(--txt4)", detailTone: "var(--txt4)" },
} as const

export type GoLiveMark = keyof typeof GO_LIVE_MARKS

export type GoLiveRow = {
  label: string
  state: GoLiveMark
  detail: string
}

/** The card's heading, as the canvas renders it (`Registration Form Builder.dc.html`). */
export const GO_LIVE_HEADING = "GO-LIVE"

/** §E1's two row labels. */
export const GO_LIVE_FORM_LABEL = "Registration form"
export const GO_LIVE_LIST_LABEL = "Admission list"

/** §E1's third admission-list state, which B143 §5 words the same way. */
export const GO_LIVE_LIST_REFUSED = "needs Fees & contracts · view"

/** §E1's replacement body, once the school is live. */
export function goLiveManaged(shortName: string): string | null {
  const short = shortName.trim()

  /*
   * NULL RATHER THAN "Live · managed by 's registry". The sentence names the
   * school, and a card that cannot is better absent — the same rule the
   * portal's refusal composer applies to its own `{short}`.
   */
  return short === "" ? null : `Live · managed by ${short}'s registry`
}

/** The registration-form row: published, or the signpost's own issue count. */
export function goLiveFormRow(read: {
  liveVersion: number
  issueCount: string | null
}): GoLiveRow {
  if (read.liveVersion > 0) {
    return {
      label: GO_LIVE_FORM_LABEL,
      state: "met",
      detail: `published v${read.liveVersion}`,
    }
  }

  return {
    label: GO_LIVE_FORM_LABEL,
    state: "unmet",
    /*
     * THE SIGNPOST'S COUNT, PASSED IN RATHER THAN RECOMPUTED — §E1's "the same
     * function as the signpost, on purpose". Null means nothing is left to
     * fix, which on an unpublished form is the state the Publish button
     * answers for; the row says it is not published and no more than that.
     */
    detail: read.issueCount ?? "not published",
  }
}

/** The admission-list row: a count, or not uploaded, or the grant it needs. */
export function goLiveListRow(read: {
  mayRead: boolean
  students: number | null
}): GoLiveRow {
  if (!read.mayRead) {
    return {
      label: GO_LIVE_LIST_LABEL,
      state: "unknown",
      detail: GO_LIVE_LIST_REFUSED,
    }
  }

  /*
   * NULL IS NOT ZERO, and the mark for it is the unknown one. A read that has
   * not answered yet is not a school with no list — B143 §5 refuses exactly
   * that reading for the tab ("Neither an empty list nor a zero"), and the
   * strip must not make the claim the tab is forbidden to make.
   */
  if (read.students === null) {
    return { label: GO_LIVE_LIST_LABEL, state: "unknown", detail: "" }
  }

  if (read.students <= 0) {
    return { label: GO_LIVE_LIST_LABEL, state: "unmet", detail: "not uploaded" }
  }

  return {
    label: GO_LIVE_LIST_LABEL,
    state: "met",
    detail: read.students === 1 ? "1 student" : `${read.students} students`,
  }
}

/** §E1's card: two rows, or the managed sentence once the school is live. */
export function goLiveStrip(read: {
  live: boolean
  shortName: string
  liveVersion: number
  issueCount: string | null
  mayReadList: boolean
  students: number | null
}): { managed: string | null; rows: GoLiveRow[] } {
  if (read.live) {
    const managed = goLiveManaged(read.shortName)

    if (managed !== null) return { managed, rows: [] }
  }

  return {
    managed: null,
    rows: [
      goLiveFormRow({
        liveVersion: read.liveVersion,
        issueCount: read.issueCount,
      }),
      goLiveListRow({ mayRead: read.mayReadList, students: read.students }),
    ],
  }
}
