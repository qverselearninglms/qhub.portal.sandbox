import type { WireMyCycle } from "@/services/myAccommodationApi"

/**
 * The cycle's dates, in the prose forms the Student App canvas prints them in.
 *
 * ONE PLACE, BECAUSE THREE STATES PRINT THE SAME STRINGS. The intro's sub-line,
 * the tracker's subs and the offer card all quote the allocation date and the
 * check-in window, and the canvas composes each of them from the same two
 * helpers — `dIso` (accommodation.js:18) and the range branch inside
 * `deriveDates` (accommodation.js:34). They are lifted here once so the three
 * lifted states cannot drift a separator or a month abbreviation apart.
 *
 * THE API SERVES INSTANTS AND THIS FILE MAKES THE PROSE. `GET /me/cycle` serves
 * five ISO 8601 instants (controller:173-184) and the canvas's store holds the
 * derived strings beside them; the controller says in as many words that the
 * dash and the date format are presentation. So the derivation lives on this
 * side, and nothing here is ever parsed back.
 *
 * NULL IN, NULL OUT — the rule the resident state already ships
 * (`shortDate`, accommodation.ts). The canvas's `dIso` answers `""` for a date
 * its store does not hold, which on a real screen is "Applications close  ·
 * allocation runs" with a hole in it. A date the API did not send produces no
 * string here, and each caller drops the line that would have quoted it.
 */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

/** The parsed instant, or null for absent, empty or unparseable. */
function at(iso: string | null): Date | null {
  if (iso === null || iso === "") return null

  const parsed = new Date(iso)

  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/**
 * "17 Oct 2026" — the canvas's `dIso` (accommodation.js:18).
 *
 * The long form, with the year, which is the form the intro's sub-line and
 * "applications aren't open" both quote. The resident state's `shortDate`
 * ("26 Oct") is the canvas's other formatter, `fd`, and is a different string.
 */
export function longDate(iso: string | null): string | null {
  const on = at(iso)

  if (on === null) return null

  return `${on.getDate()} ${MONTHS[on.getMonth()]} ${on.getFullYear()}`
}

/**
 * "26 Oct – 1 Nov 2026" — the canvas's check-in range (accommodation.js:34).
 *
 * TWO INSTANTS IN, ONE STRING OUT, AND THE YEAR PRINTED ONCE when both ends
 * fall in it; a window that crosses a new year prints both long dates in full.
 * Both branches are the canvas's, and the separator is its en dash with a space
 * on each side.
 *
 * Null unless BOTH ends are served: a half window is not a range, and "26 Oct
 * – " is the hole this module refuses to draw.
 */
export function checkInWindow(
  from: string | null,
  to: string | null
): string | null {
  const start = at(from)
  const end = at(to)

  if (start === null || end === null) return null

  if (start.getFullYear() === end.getFullYear()) {
    return `${start.getDate()} ${MONTHS[start.getMonth()]} – ${end.getDate()} ${
      MONTHS[end.getMonth()]
    } ${end.getFullYear()}`
  }

  return `${longDate(from)} – ${longDate(to)}`
}

/**
 * The session name every drawn student state's header opens with — "2026/2027".
 *
 * Served by `GET /me/cycle` as `cycle.session.name` (controller:166-169), and
 * null for a cycle the registry has not attached a session to. The canvas's
 * store always holds one, so every string that quotes it is composed here only
 * when it is really there.
 *
 * THIS IS THE NAME AND NOT `acCycleLine`. The canvas's header line is "Cycle
 * {session} · {name} · {matric} · women's halls" (accommodation.js:668), and
 * two of its four clauses are not served to a student: `/me/cycle`'s `student`
 * block carries matric, level and gender and no name, and the trailing clause
 * exists in the canvas only in its women's form. That line is a reported gap,
 * not a thing this file builds.
 */
export function sessionName(cycle: WireMyCycle | null): string | null {
  if (cycle === null || cycle.session === null) return null

  return cycle.session.name
}
