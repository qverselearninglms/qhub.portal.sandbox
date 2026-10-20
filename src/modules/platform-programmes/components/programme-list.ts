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

export type ProgrammeStatusFilter = ProgrammeStatus | "ALL"

export type ProgrammeChip = {
  key: ProgrammeStatusFilter
  label: string
  active: boolean
}

/**
 * `stChips` (`:177`) — "All · 7", then one per status: "Draft · 3".
 *
 * THE LABEL'S CASE IS THE CANVAS'S OWN RECIPE, first character upper and the
 * rest lower, which is why CLOSED reads "Closed" and not "CLOSED" beside a
 * pill that does shout. Both are drawn, in the same card, on purpose.
 *
 * ALL FIVE ARE ALWAYS DRAWN, including the zeroes — the server sends every
 * count for exactly this reason. A chip row that hid empty statuses would
 * move the other chips every time a programme changed status.
 */
export function programmeStatusChips(
  byStatus: Record<ProgrammeStatus, number>,
  total: number,
  active: ProgrammeStatusFilter
): ProgrammeChip[] {
  const label = (status: ProgrammeStatus) =>
    status.charAt(0) + status.slice(1).toLowerCase()

  return [
    { key: "ALL" as const, label: `All · ${total}`, active: active === "ALL" },
    ...PROGRAMME_STATUSES.map((status) => ({
      key: status,
      label: `${label(status)} · ${byStatus[status] ?? 0}`,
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
