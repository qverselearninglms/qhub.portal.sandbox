/**
 * THE STUDENT ROLL'S STATUS CHIP AND OWED LINE — B174, as corrected by
 * B175 §1 (slice 4b).
 *
 * Lifted from `Institution Portal.dc.html:3947-3950` and `:439`. The canvas's
 * own expressions, which B175 §1 rewrote:
 *
 *   status: s2.extraYearLabel || s2.status
 *   stTone: s2.extraYearN ? "var(--warn)" : …
 *   stBg:   s2.extraYearN ? "var(--warn-bg)" : …
 *   owesOn: !!s2.owes
 *
 * ===================================================================
 * WHY THIS IS A MODULE AND NOT AN INLINE TERNARY IN THE TABLE
 * ===================================================================
 * B174 drew the roll reading `/^EXTRA YEAR/.test(s2.status)` — a regex over
 * the status string. B175 §1 settled it the other way: "The server composes
 * the label … The client draws the label in place of the status pill when
 * it's present, AND NEVER PARSES A STATUS STRING."
 *
 * That is a rule a reviewer has to be able to check, and a rule somebody will
 * be tempted to undo the first time they want the ordinal back out of the
 * label. Holding it here means it has a test of its own that fails when the
 * regex comes back, rather than only a screen somebody has to look at.
 */

import type { StudentStatus } from "@/types/users"

/** The one StatusBadge variant each shipped status already draws with. */
export type StatusVariant =
  | "success"
  | "warning"
  | "destructive"
  | "info"
  | "default"
  | "orange"

/**
 * THE SHIPPED MAPPING, UNCHANGED.
 *
 * Moved here from `StudentList.tsx` so the extra-year branch below sits
 * beside it rather than wrapping it at the call site. Not retoned: ACTIVE is
 * `success` and GRADUATED is `info` here where the canvas gives both one
 * accent, and that difference is this console's own and predates the bundle.
 */
export const STATUS_VARIANT: Record<StudentStatus, StatusVariant> = {
  ACTIVE: "success",
  GRADUATED: "info",
  WITHDRAWN: "destructive",
  SUSPENDED: "warning",
  RUSTICATED: "destructive",
  DEFERRED: "orange",
}

/**
 * The canvas's `var(--warn)` / `var(--warn-bg)` pair, as this console's
 * primitive spells it.
 *
 * NOT A NEW TONE. `SUSPENDED` is `var(--warn)` in the canvas and `warning`
 * in the table above, so the mapping is one the shipped code already makes —
 * which is why it is a composition and not a visual decision.
 */
export const EXTRA_YEAR_VARIANT: StatusVariant = "warning"

export interface StatusChip {
  label: string
  variant: StatusVariant
}

/** The fields the chip reads. A subset, so a caller can pass a whole Student. */
export interface ChipSource {
  status: StudentStatus
  extra_year_n: number | null
  extra_year_label: string | null
}

/**
 * The chip for one row: the extra-year label in warn tone when there is one,
 * and the ordinary status pill otherwise.
 *
 * `extra_year_n` DECIDES THE TONE AND `extra_year_label` SUPPLIES THE WORDS,
 * which is the pair B175 §1 serves and the reason it serves two fields. The
 * fallback to `status` is the canvas's own `||`: an ordinal with no label is a
 * server that has not been deployed yet, and drawing an empty pill would be
 * worse than drawing the true status.
 */
export function studentStatusChip(student: ChipSource): StatusChip {
  if (student.extra_year_n !== null && student.extra_year_n > 0) {
    return {
      label: student.extra_year_label ?? student.status,
      variant: EXTRA_YEAR_VARIANT,
    }
  }

  return { label: student.status, variant: STATUS_VARIANT[student.status] }
}

/**
 * The owed line, or null when there is nothing to draw — the canvas's
 * `owesOn: !!s2.owes`.
 *
 * COMPOSED BY THE SERVER, read here as it arrives. `owedCoursesLabel` is
 * "Owes CSC 402, GST 302"; `owedCourseCodes` rides beside it for anything
 * that needs the codes themselves, so nothing has to take this sentence apart.
 *
 * A blank string is treated as nothing, not as a line with no text: the API
 * answers null, but an empty label would otherwise draw an empty warn-coloured
 * row under the level and read as a rendering fault.
 */
export function owedLine(label: string | null | undefined): string | null {
  const text = (label ?? "").trim()

  return text === "" ? null : text
}
