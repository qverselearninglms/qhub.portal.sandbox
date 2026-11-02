import type {
  Programme,
  ProgrammeCategory,
  ProgrammeStatus,
} from "@/modules/platform-programmes/types"
import {
  PROGRAMME_CATEGORIES,
  PROGRAMME_STATUSES,
} from "@/modules/platform-programmes/types"

/**
 * The list rail's derivations, as `Programmes.dc.html` draws them — kept out
 * of the component so they can be asserted without a DOM.
 *
 * Markup: the rail is `:38-46`; the view model it reads is `:165-178`.
 */

/**
 * `TONE` (`:166`) — the pill's foreground and background per status.
 *
 * Verbatim, including that DRAFT and CLOSED share `var(--panel)` and differ
 * only in text colour. Two statuses looking alike is the drawn intent: both
 * are "not enrolling", and the pair that matters (APPROVED amber, OPEN
 * accent) is the pair that reads apart at a glance.
 */
export const PROGRAMME_STATUS_TONE: Record<
  ProgrammeStatus,
  { color: string; background: string }
> = {
  DRAFT: { color: "var(--txt3)", background: "var(--panel)" },
  APPROVED: { color: "var(--warn)", background: "var(--warn-bg)" },
  OPEN: { color: "var(--accent)", background: "var(--accent-soft)" },
  CLOSED: { color: "var(--txt4)", background: "var(--panel)" },

  /**
   * ARCHIVED — B107 ruling 11: "quiet grey on a transparent ground".
   *
   * DISTINCT FROM CLOSED, WHICH IT WOULD OTHERWISE BE MISTAKEN FOR. Both are
   * "not enrolling", and CLOSED already uses the quietest text token on
   * `--panel`. The ground is what separates them: transparent means the pill
   * carries no fill at all, so an archived programme reads as withdrawn from
   * the set rather than as another state within it.
   */
  ARCHIVED: { color: "var(--txt4)", background: "transparent" },
}

/**
 * The four programme types, labelled.
 *
 * THESE ARE THE SERVER'S OWN LABELS (`Program::CATEGORY_LABELS`) and the
 * canvas's (`programmes.js:6`), which agree exactly. The server publishes the
 * KEY and not the label — "codes, not sentences" is the estate's convention,
 * and the surface draws the words — so the surface has to hold this map.
 *
 * IT IS DELIBERATELY NOT `CATEGORY_PROFILES` (program-setup), whose labels
 * disagree on two of four: "Degree (Undergraduate)" for DEGREE and "Secondary
 * School" for SECONDARY_SCHOOL. That map belongs to the onboarding wizard,
 * whose copy is its own; this list's sub-line is drawn with these.
 */
export const PROGRAMME_CATEGORY_LABELS: Record<string, string> = {
  DEGREE: "Degree",
  POSTGRADUATE: "Postgraduate",
  CERTIFICATE: "Certificate",
  // "Diploma", NOT §6's "Diploma (ND / HND)". That longer string is
  // `CategoryProfile.label`, the onboarding wizard's card title; this map is
  // the server's own `Program::CATEGORY_LABELS`, which the canvas's TYPES
  // list agrees with exactly ("Diploma", fourth, at b160/programmes.js:6).
  // The same split the docblock above already describes for the other two.
  DIPLOMA: "Diploma",
  SECONDARY_SCHOOL: "Secondary school",
}

/** The label, or the key itself when it is not one of the four. */
export function programmeCategoryLabel(category: string): string {
  return PROGRAMME_CATEGORY_LABELS[category] ?? category
}

/**
 * The Type select's options, in the drawn order (`:56`, over `typeOpts`).
 *
 * BUILT FROM THE ORDERED LIST, not from the label map's keys — so order comes
 * from one place and a label added without a key, or the reverse, is a type
 * error rather than a missing option.
 */
export function programmeCategoryOptions(): {
  value: ProgrammeCategory
  label: string
}[] {
  return PROGRAMME_CATEGORIES.map((value) => ({
    value,
    label: programmeCategoryLabel(value),
  }))
}

/**
 * `p.sub` (`:178`) — "Degree · Science · 4 yrs".
 *
 * EMPTY SEGMENTS ARE DROPPED RATHER THAN DRAWN. `facultyName` is null for
 * every programme the institution's own wizard created — it renders no
 * department control, so `department_id`, and with it the derived faculty, is
 * null — which is a recorded defect, not a shape to design around. Joining
 * blindly would print "Degree ·  · 4 yrs" with a doubled separator.
 *
 * This is the same filter `heldPayer` already applies to the same kind of
 * `·`-joined line, so it is this codebase's convention rather than a new
 * reading of the canvas.
 */
export function programmeSubLine(programme: Programme): string {
  return [
    programmeCategoryLabel(programme.programCategory),
    programme.facultyName ?? "",
    `${programme.durationYears} yr${programme.durationYears > 1 ? "s" : ""}`,
  ]
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * Every status at zero.
 *
 * NAMED RATHER THAN SPELLED OUT AT EACH CALL SITE. The literal
 * `{ DRAFT: 0, APPROVED: 0, OPEN: 0, CLOSED: 0 }` appeared in the component and
 * in two tests, so adding ARCHIVED to the union broke all three in the same
 * way — which is a type error here but would be a silent `undefined` the moment
 * any of them were a cast. Derived from the const so the NEXT status cannot be
 * forgotten — ARCHIVED is the fifth, not the sixth.
 */
export const NO_PROGRAMMES_BY_STATUS: Record<ProgrammeStatus, number> =
  Object.fromEntries(PROGRAMME_STATUSES.map((status) => [status, 0])) as Record<
    ProgrammeStatus,
    number
  >

export type ProgrammeStatusFilter = ProgrammeStatus | "ALL"

export type ProgrammeChip = {
  key: ProgrammeStatusFilter
  label: string
  active: boolean
}

/**
 * The statuses the CHIP ROW draws — B144 §G9's six: "Filter chips: All ·
 * Draft · Pending · Open · Closed · Archived."
 *
 * ===================================================================
 * THE SIXTH CHIP IS THE RULING THIS DOCBLOCK WAS WAITING FOR
 * ===================================================================
 * It used to say the opposite, and said why: B107 ruling 11 added ARCHIVED to
 * the lifecycle and said nothing about the chips, so widening the list would
 * have put an "Archived · 0" chip on screen "as a side effect of a type
 * change — a visible change to a drawn row that no ruling asked for". The row
 * kept four chips, an archived programme was reachable only through "All",
 * and the note ended "when Design rules on the sixth chip this list grows".
 *
 * §G9 rules it. It grows.
 *
 * ===================================================================
 * AND "Pending" IS NOT THE ENUM, WHICH IS WHY THE LABELS ARE EXPLICIT NOW
 * ===================================================================
 * The label used to be derived — first character upper, rest lower — which
 * gives "Draft", "Open", "Closed" and "Archived" correctly and gives
 * `APPROVED` the wrong word. §G9 calls that chip **Pending**, so the map is
 * declared rather than computed: a recipe that is right four times out of six
 * is the kind that gets re-derived by somebody tidying up.
 */
export const PROGRAMME_CHIP_STATUSES = [
  "DRAFT",
  "APPROVED",
  "OPEN",
  "CLOSED",
  "ARCHIVED",
] as const satisfies readonly ProgrammeStatus[]

/**
 * §G9's own word for each chip.
 *
 * `APPROVED` → "Pending" is the one that does not follow from the enum, and
 * it is the one the row most needs: a programme that has been approved is
 * waiting to be opened, which is what a registrar is scanning the row for.
 *
 * THE STATUS PILL STILL PRINTS THE RAW ENUM (`ProgrammesTab.tsx`), so an
 * APPROVED row will carry a "Pending" chip and an "APPROVED" pill. §G9 words
 * only the chips, so the pill is left alone and the mismatch is raised rather
 * than quietly harmonised.
 */
export const PROGRAMME_CHIP_LABELS: Record<ProgrammeStatus, string> = {
  DRAFT: "Draft",
  APPROVED: "Pending",
  OPEN: "Open",
  CLOSED: "Closed",
  ARCHIVED: "Archived",
}

/**
 * `stChips` (`:177`) — "All · 7", then one per DRAWN status: "Draft · 3".
 *
 * THE LABEL'S CASE IS THE CANVAS'S OWN, which is why CLOSED reads "Closed"
 * and not "CLOSED" beside a pill that does shout. Both are drawn, in the same
 * card, on purpose.
 *
 * IT IS A MAP AND NO LONGER A RECIPE. `PROGRAMME_CHIP_LABELS` holds §G9's six
 * words, because the recipe that computed them gave `APPROVED` the wrong one
 * — §G9 calls that chip "Pending".
 *
 * EVERY DRAWN CHIP IS ALWAYS THERE, including the zeroes — the server sends
 * every count for exactly this reason. A chip row that hid empty statuses
 * would move the other chips every time a programme changed status.
 *
 * "Drawn" IS NOW EVERY STATUS. B144 §G9 added the sixth chip, so the
 * narrowing this note used to describe — an archived programme reachable only
 * through "All" — is gone.
 */
export function programmeStatusChips(
  byStatus: Record<ProgrammeStatus, number>,
  total: number,
  active: ProgrammeStatusFilter
): ProgrammeChip[] {
  return [
    { key: "ALL" as const, label: `All · ${total}`, active: active === "ALL" },
    ...PROGRAMME_CHIP_STATUSES.map((status) => ({
      key: status,
      label: `${PROGRAMME_CHIP_LABELS[status]} · ${byStatus[status] ?? 0}`,
      active: active === status,
    })),
  ]
}

/**
 * `list` (`:172`) — the chip and the search box, together.
 *
 * THE HAYSTACK IS NAME, DEPARTMENT AND FACULTY, which is what the canvas
 * searches. The code is NOT in it, though the rows do not print it either —
 * adding it would be a wider search than the one specified, and an operator
 * who types "CSC" and gets a hit they cannot see explained is worse served
 * than one who gets none. Recorded rather than quietly widened.
 */
export function filterProgrammes(
  programmes: Programme[],
  query: string,
  status: ProgrammeStatusFilter
): Programme[] {
  const needle = query.trim().toLowerCase()

  return programmes.filter((programme) => {
    if (status !== "ALL" && programme.status !== status) {
      return false
    }

    if (needle === "") {
      return true
    }

    return [
      programme.name,
      programme.departmentName ?? "",
      programme.facultyName ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle)
  })
}
