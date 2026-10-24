import {
  fmtDay,
  fmtDayYear,
  daysFromToday,
  todayWat,
  watDay,
} from "@/lib/datetime"
import type { Student } from "@/modules/portal/seed"
import type { CurriculumLevel } from "@/types/school"
import type {
  Student as ApiStudent,
  StudentQueryFilters,
  StudentStatus,
} from "@/types/users"

/**
 * The student roll, from the real API onto the shape the lifted table draws.
 *
 * LEVELS. Settled in bundle 28: the canvas writes "100L"…"400L" throughout and
 * "Year N" is gone from it entirely. The chips are the registry's own levels
 * (GET /academic/levels), not the levels of the rows on screen — with the roll
 * paged ten at a time, a set derived from the page would offer whichever one
 * or two levels page 1 happened to hold and hide the rest of the institution.
 * Each chip carries the Level's id, because the server filters on the FK
 * (`currentLevelId`), never on the numeric value the label shows.
 *
 * STATUSES. The backend has six and the canvas tones all six (IP:2950-2951):
 * ACTIVE and GRADUATED accent, SUSPENDED and DEFERRED warn, RUSTICATED neg,
 * everything else muted. The row prints the status the enrolment record holds.
 * Nothing is collapsed onto a neighbour's word any more — a graduate used to
 * read "WITHDRAWN" on the register of record, which is a different claim about
 * a person than the one the registry stored.
 *
 * LAST ACTIVE. `users.last_login_at` is maintained on sign-in, UserSummary-
 * Resource sends it and usersApi maps it. The column reads the canvas's own
 * relative words for the first week — Today / Yesterday / Nd ago — and then
 * the one date format the product has, day-first Lagos "12 Aug" (IP:1979,
 * README bundle 60 DATES), with the year on a sign-in from another year.
 */

/** Rows a page of the roll holds, as the canvas pages it (IP:2050). */
export const ROLL_PAGE_SIZE = 10

/**
 * A roll row. The seed's `Student` types `status` as the three the canvas
 * originally drew; the register of record prints whichever of the six the
 * enrolment holds, so this widens that one field and leaves the rest alone.
 */
export type RollStudent = Omit<Student, "status"> & {
  status: StudentStatus
  /**
   * Whether this row may carry B126 §8's TA chip — the programme's category is
   * POSTGRADUATE.
   *
   * Derived once here rather than compared at each row, so the string
   * "POSTGRADUATE" appears in one place and a renamed category is one edit.
   */
  postgraduate: boolean
  /** B126 §8: whether the registry has marked them. */
  teachingAssistant: boolean
}

/** A level the registry holds, as a chip: what it reads, and what it filters by. */
export type LevelChip = { label: string; id: number }

/**
 * What the roll is currently asking the server for. Everything here is a
 * parameter of the request, not a sweep over rows already fetched: a filter a
 * screen applies is applied by the server before its limit (README bundle 47,
 * standing convention).
 */
export type RollView = {
  /** One-based, as the API counts pages. */
  page: number
  query: string
  /** The chosen level chip, or null for "All". */
  level: LevelChip | null
  /**
   * Narrows the roll to one enrolment status. No control for it is drawn on
   * this surface — the console's roll has the segment, the portal's does not —
   * so it is null today; the parameter travels the moment one is.
   */
  status: StudentStatus | null
}

/** An unfiltered first page — where the roll opens, and where a new filter lands. */
export const ROLL_START: RollView = {
  page: 1,
  query: "",
  level: null,
  status: null,
}

/** The tones the canvas gives each status (IP:2950-2951): [text, background]. */
const STATUS_TONE: Record<StudentStatus, [string, string]> = {
  ACTIVE: ["var(--accent)", "var(--accent-soft)"],
  GRADUATED: ["var(--accent)", "var(--accent-soft)"],
  SUSPENDED: ["var(--warn)", "var(--warn-bg)"],
  DEFERRED: ["var(--warn)", "var(--warn-bg)"],
  RUSTICATED: ["var(--neg)", "var(--neg-bg)"],
  WITHDRAWN: ["var(--txt4)", "var(--panel)"],
}

/**
 * The pill's [text, background] for a status. A status this build has never
 * heard of takes the canvas's own else-branch rather than rendering untoned.
 */
export function statusTone(status: string): [string, string] {
  return STATUS_TONE[status as StudentStatus] ?? ["var(--txt4)", "var(--panel)"]
}

/**
 * The LAST ACTIVE cell. A student who has never signed in gets an em-dash,
 * which is different from a long-ago one.
 *
 * The first week is the canvas's relative vocabulary; past it the cell reads
 * the ruled date — day-first "12 Aug", and "12 Aug 2025" when the sign-in is
 * not from this year, so a year-long absence can never read as a recent one.
 * The days counted are Lagos calendar days, so "Today" is the institution's
 * day and not the reader's (README bundle 60, DATES).
 */
export function lastActive(iso: string | null, now: Date = new Date()): string {
  if (iso === null || iso === "") return "—"

  const day = watDay(iso)

  if (day === "") return "—"

  const days = -daysFromToday(day, now)

  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  if (days < 7) return `${days}d ago`

  return day.slice(0, 4) === todayWat(now).slice(0, 4)
    ? fmtDay(day)
    : fmtDayYear(day)
}

export function levelLabel(numeric: number): string {
  // The registry's own label. 0 means the record carries no level.
  return numeric > 0 ? `${numeric}L` : "—"
}

export function toRollStudent(s: ApiStudent): RollStudent {
  const name = [s.user.first_name, s.user.last_name]
    .filter((p) => (p ?? "").trim() !== "")
    .join(" ")

  return {
    matric: s.matric_number,
    // Falls back to the matric number, which is never blank — a nameless row
    // is worse than an unfriendly one.
    name: name.trim() !== "" ? name : s.matric_number,
    prog: s.program_name,
    level: levelLabel(s.current_level),
    status: s.status,
    last: lastActive(s.user.last_login_at),
    /*
     * B126 §8's chip is for postgraduates only. Compared against the CLOSED
     * vocabulary (Program::CATEGORIES) rather than the free-text degree type,
     * which the API's own seeders already spell two ways.
     *
     * A row whose programme relation was not loaded reads false — the chip is
     * withheld rather than offered on a guess, and the endpoint refuses a
     * non-postgraduate anyway, so the two agree.
     */
    postgraduate: s.program_category === "POSTGRADUATE",
    /*
     * COERCED, not passed through. The domain type declares this `boolean`,
     * so TypeScript treats it as safe — but a `Student` built by any path that
     * omits it (a fixture, a seed, an older cached payload) yields `undefined`
     * at runtime and the type cannot see it. A test caught exactly that.
     *
     * `=== true` rather than `?? false`, so a truthy non-boolean is also
     * refused: an absent or unrecognised flag is NOT a teaching assistant,
     * which is the direction that fails closed. The endpoint refuses a
     * non-postgraduate anyway, so the surface and the server agree.
     */
    teachingAssistant: s.is_teaching_assistant === true,
  }
}

/**
 * The level chips, from the registry's levels in ascending order. A level with
 * no numeric value has no label the canvas draws, so it is left out rather
 * than offered as "—"; two rows sharing a numeric value collapse to one chip,
 * since they would otherwise read as the same filter twice.
 */
export function levelChips(levels: CurriculumLevel[] | undefined): LevelChip[] {
  const byValue = new Map<number, CurriculumLevel>()

  for (const level of levels ?? []) {
    if (level.numericValue > 0 && !byValue.has(level.numericValue)) {
      byValue.set(level.numericValue, level)
    }
  }

  return [...byValue.values()]
    .sort((a, b) => a.numericValue - b.numericValue)
    .map((l) => ({ label: levelLabel(l.numericValue), id: l.id }))
}

/** Pages the server's count divides into, at the size the roll asks for. */
export function rollPages(total: number): number {
  return Math.max(1, Math.ceil(total / ROLL_PAGE_SIZE))
}

/**
 * The request behind the roll. Every filter is a parameter: search, the
 * Level FK, the enrolment status, and the page — so the count and the rows
 * both come from the whole roll rather than from the hundred rows a first
 * fetch happened to carry.
 *
 * An unset filter is left off the object entirely rather than sent as
 * undefined, so the query key of an unfiltered first page is the same object
 * every time it is built.
 */
export function rollFilters(view: RollView): StudentQueryFilters {
  return {
    page: view.page,
    limit: ROLL_PAGE_SIZE,
    ...(view.query.trim() !== "" ? { search: view.query.trim() } : {}),
    ...(view.level !== null ? { current_level_id: view.level.id } : {}),
    ...(view.status !== null ? { status: view.status } : {}),
  }
}

/**
 * The footer line, verbatim from the canvas (IP:2954) — with the count now
 * the server's total, which is what makes its last clause true.
 */
export function rollFooter(page: number, total: number): string {
  const pages = rollPages(total)
  const at = Math.min(Math.max(1, page), pages)

  return `Page ${at} of ${pages} · ${total.toLocaleString()} students shown · full roll paginates server-side`
}
