import { isoDay } from "@/lib/datetime"
import {
  type CalDay,
  calDays,
  clockWat,
  dayWat,
  endOfDayWat,
  instantWat,
  todayWat,
} from "@/modules/portal/data/calendar"
import type {
  NewQuestion,
  WireAuthorableCourse,
  WireAuthoredAssessment,
} from "@/services/assessmentAuthoringApi"
import type { Assessment } from "@/modules/portal/seed"
import type { BuilderQuestion } from "@/modules/portal/seed"

/**
 * Translating what the builder collects into what the server takes.
 *
 * The builder speaks the canvas's words — "Multiple choice", "1h",
 * "Exam week" — because those are the words a lecturer reads. The
 * server speaks its own. Neither should learn the other's, so the translation
 * lives here on its own and is tested rather than trusted.
 */

/** The canvas's question types, in the server's terms. */
const KIND: Record<string, NewQuestion["kind"]> = {
  "Multiple choice": "MCQ",
  "Multi-select": "MULTI",
  "Short answer": "SHORT",
  Essay: "ESSAY",
}

/**
 * The canvas's timer chips, in seconds. "None" is untimed, which is null.
 *
 * "20m" and "45m" are the chips the builder offers (IP:2595). "30 min" and
 * "3h" are not offered any more but stay readable: a paper saved with one is
 * still out there, and `timerLabel` names a stored duration by this map before
 * it falls back to counting minutes. A chip the map does not know would be
 * read as untimed — a two-hour exam saved with no limit on it.
 */
const TIMER: Record<string, number | null> = {
  "": null,
  None: null,
  "20m": 1200,
  "45m": 2700,
  "30 min": 1800,
  "1h": 3600,
  "2h": 7200,
  "3h": 10800,
}

export function questionKind(label: string): NewQuestion["kind"] {
  const kind = KIND[label]

  if (kind === undefined) {
    // Every label the builder can produce is in the map above. Reaching here
    // means the canvas grew a type nobody mapped, and an essay is the only
    // safe guess: it is marked by a person, so nothing auto-marks it wrongly.
    return "ESSAY"
  }

  return kind
}

export function timerSeconds(label: string): number | null {
  return TIMER[label] ?? null
}

/**
 * The timer a paper carries, in the label the builder would have set it with.
 *
 * The inverse of TIMER, and derived from it rather than written out again, so
 * a limit the builder can set is a limit the list can name. A duration with no
 * label — one written straight into the database — is stated in minutes rather
 * than dropped, because "no timer" and "a timer nobody drew a chip for" are
 * different facts and the second one is the lecturer's to see.
 *
 * Empty for an untimed paper. The row appends "· timer" to its window, and an
 * untimed paper has no timer to append — it does NOT have one called "None".
 * That word belongs to the builder's chip, where it is a choice being offered,
 * and putting it on a list row turned a stopwatch into a claim that a two-hour
 * exam had no limit while the untimed take-home beside it did.
 */
export function timerLabel(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return ""

  const named = Object.keys(TIMER).find(
    (label) => label !== "" && TIMER[label] === seconds
  )

  if (named !== undefined) return named

  const minutes = Math.round(seconds / 60)

  return minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes} min`
}

/** Does this window label mean "not going out yet"? */
export function isDraftWindow(window: string | null): boolean {
  return window === null || window.startsWith("Draft")
}

/** The builder's availability chips, as the canvas draws them (IP:2594). */
export const AVAILABILITY = ["Open now", "Exam week", "Pick dates"] as const

/** The one chip that opens the paper the moment it is published. */
export const OPEN_NOW = "Open now"

/**
 * What the date control holds for a paper (README Q127, Q24).
 *
 * The opening is the live-class control — an ISO day and a WAT time chip —
 * and the closing is the discussion control's "Closes on" day, which closes at
 * 23:59 WAT. The Q25 engine holds a day as "" until one is picked.
 *
 * "Open now" opens at the moment of saving, so it holds no opening day or
 * time; it carries the closing day like every other chip, because a paper that
 * never closes is a paper students can sit for ever.
 */
export type PickedDates = {
  /** "YYYY-MM-DD", "" until picked. Unused by "Open now". */
  opensDay: string
  /** The WAT time chip, "HH:MM", null until picked. Unused by "Open now". */
  opensTime: string | null
  /** "YYYY-MM-DD", "" until picked. */
  closesDay: string
}

/**
 * What a paper with no closing day is refused with.
 *
 * One sentence for every chip: the closing day is required whichever one was
 * pressed, and a second wording for "Open now" would be new copy for the same
 * missing fact. The builder's Save gate keeps it out of sight; if it ever
 * fires, the caller's refusal box shows it.
 */
const NEEDS_DATES =
  "A scheduled paper needs the day and time it opens and the day it closes — pick them before saving."

/**
 * The availability a composed paper carries: the chip that was pressed and,
 * for a scheduled one, the dates behind it. The dates travel WITH the chip so
 * that nothing between the builder and the request can drop one and keep the
 * other.
 */
export type Availability = {
  label: string
  dates: PickedDates | null
}

/**
 * The picked dates as the two instants the server stores, or null when they
 * do not make a window yet.
 *
 * Null when a part is missing or unreadable, when the opening has already gone
 * by — a scheduled paper that opens in the past is a paper open from now,
 * which is the failure the date control exists to end — and when the paper
 * would close before it opens.
 */
export function pickedWindow(
  dates: PickedDates,
  now: Date = new Date()
): { opensAt: string; closesAt: string } | null {
  if (dates.opensTime === null) return null

  const opensAt = instantWat(dates.opensDay, dates.opensTime)
  const closesAt = endOfDayWat(dates.closesDay)

  if (opensAt === null || closesAt === null) return null

  const opens = new Date(opensAt).getTime()

  if (opens < now.getTime()) return null
  if (new Date(closesAt).getTime() <= opens) return null

  return { opensAt, closesAt }
}

/**
 * The window an "Open now" paper carries: open at the moment of saving, shut
 * at 23:59 WAT on the day picked on the same "Closes on" grid every other chip
 * uses.
 *
 * Null when no closing day has been picked or it has already gone by. "Open
 * now" used to name no end at all, which on an EXAM meant a paper that stayed
 * sittable for ever — nothing closes a published paper afterwards — while the
 * builder's own timer note promised the attempt "stays open until the
 * availability window closes". The deadline is what makes that sentence true.
 */
export function openNowWindow(
  closesDay: string,
  now: Date = new Date()
): { opensAt: string; closesAt: string } | null {
  const closesAt = endOfDayWat(closesDay)

  if (closesAt === null) return null
  // The same rule the picked window keeps: a paper cannot close before it
  // opens, and this one opens now.
  if (new Date(closesAt).getTime() <= now.getTime()) return null

  return { opensAt: now.toISOString(), closesAt }
}

/**
 * The availability window a composed paper actually carries.
 *
 * "Open now" opens at the moment of saving and closes at the end of its picked
 * day. "Exam week" and "Pick dates" carry the dates picked on the date control
 * (README Q127: a scheduled paper carries real dates) — and nothing else.
 * Without them this throws rather than returning an empty window: a paper
 * published with no window is open from now, so an empty window for a
 * scheduled paper would put it in front of students the moment it was saved.
 * The builder will not compose one; this is the guard behind that gate.
 *
 * No chip at all, or a draft label, carries no window: nothing is going out.
 */
export function windowFor(
  window: Availability | string | null,
  now: Date = new Date()
): { opensAt: string | null; closesAt: string | null } {
  const label = typeof window === "string" ? window : (window?.label ?? null)

  if (isDraftWindow(label)) return { opensAt: null, closesAt: null }

  const dates = typeof window === "string" ? null : (window?.dates ?? null)

  if (label === OPEN_NOW) {
    const opened = openNowWindow(dates?.closesDay ?? "", now)

    if (opened === null) throw new Error(NEEDS_DATES)

    return opened
  }

  const picked = dates === null ? null : pickedWindow(dates, now)

  if (picked === null) throw new Error(NEEDS_DATES)

  return picked
}

/**
 * The "Closes on" grid's cells (the discussion control, IP:1671-1684).
 *
 * The Q25 grid as drawn, except that a day before the picked opening day takes
 * the past-day treatment — muted, default cursor, a press that does nothing —
 * because a paper cannot close before it opens. The opening day itself stays
 * pickable: the paper closes at 23:59 WAT, after every time chip.
 *
 * An "Open now" paper passes no opening day: it opens today, so the grid is
 * the plain one, in which the past is already muted.
 */
export function closeDays(
  monOff: number,
  closesDay: string,
  opensDay: string,
  pick: (iso: string) => void,
  now: Date = new Date()
): CalDay[] {
  const today = todayWat(now).split("-")
  const base = new Date(Date.UTC(+today[0]!, +today[1]! - 1 + (monOff || 0), 1))

  return calDays(monOff, closesDay, pick, now).map((d) => {
    if (d.n === "" || opensDay === "") return d

    const iso = isoDay(base.getUTCFullYear(), base.getUTCMonth(), Number(d.n))

    return iso < opensDay
      ? {
          n: d.n,
          weight: 400,
          cursor: "default",
          color: "var(--txt4)",
          bg: "transparent",
          onClick: () => {},
        }
      : d
  })
}

/**
 * One composed question, in the server's shape.
 *
 * `correct` is keyed by the option's index in the ORIGINAL four-slot array,
 * while the options sent are the filled ones — so the key has to be read
 * against the same array it was recorded against, before the blanks are
 * dropped. Reading it afterwards shifts every answer up by the number of empty
 * slots above it, which silently marks the wrong option correct.
 */
export function toNewQuestion(q: BuilderQuestion): NewQuestion {
  const kind = questionKind(q.type)
  const isChoice = kind === "MCQ" || kind === "MULTI"

  // A document import's confidence, where there was one. It has to survive
  // this translation: the server reads its presence as the mark of an import,
  // and an unkeyed choice question is refused outright without it — which is
  // precisely the row an import brings in for a lecturer to key.
  const read =
    q.ocrConfidence === undefined ? {} : { ocrConfidence: q.ocrConfidence }

  if (!isChoice) {
    return { kind, prompt: q.prompt, points: q.pts, ...read }
  }

  return {
    kind,
    prompt: q.prompt,
    points: q.pts,
    options: q.opts
      .map((body, index) => ({ body, isCorrect: q.correct[index] === true }))
      .filter((o) => o.body.trim() !== ""),
    ...read,
  }
}

/** "CSC 201 — Data Structures" back to the offering it names. */
export function offeringFor(
  code: string | null,
  courses: WireAuthorableCourse[]
): number | null {
  if (code === null) return null

  return courses.find((c) => c.code === code)?.offeringId ?? null
}

/**
 * The window column: "3 Sep · 10:00 · 30 min" — the canvas's parts, with the
 * day first and the day and clock read in WAT (README bundle 60).
 *
 * An em dash where there is no window. That is this product's settled mark for
 * a value nobody has set, and it is the honest one here — a published paper
 * with no window really is open with no stated end, and inventing prose for it
 * would be inventing a promise about when it closes.
 */
export function windowLabel(a: WireAuthoredAssessment): string {
  const parts: string[] = []

  if (a.opensAt !== null) {
    const day = dayWat(a.opensAt)

    if (day !== "") {
      parts.push(day)
      parts.push(clockWat(a.opensAt))
    }
  }

  if (a.timeLimitSeconds !== null && a.timeLimitSeconds > 0) {
    const minutes = Math.round(a.timeLimitSeconds / 60)
    parts.push(minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes} min`)
  }

  return parts.length === 0 ? "—" : parts.join(" · ")
}

/**
 * A saved paper, as the staff list draws it.
 *
 * `sub` and `avg` stay em dashes: both count attempts, and nothing sits an
 * assessment yet. A zero there would be a claim that nobody turned up, which
 * is a different statement from nobody being able to.
 */
export function toAssessmentRow(
  a: WireAuthoredAssessment,
  courses: WireAuthorableCourse[]
): Assessment {
  return {
    id: String(a.id),
    kind: a.kind,
    title: a.title,
    course: courses.find((c) => c.offeringId === a.offeringId)?.code ?? "",
    q: a.questionCount,
    pts: a.totalPoints,
    window: windowLabel(a),
    timer: timerLabel(a.timeLimitSeconds),
    // PUBLISHED is the list's SCHEDULED. GRADED and GRADING both mean marks
    // are being worked on, which needs attempts — so CLOSED maps to GRADING as
    // the nearest true statement (the sitting is over, results are not out)
    // and nothing produces GRADED yet.
    status:
      a.status === "DRAFT"
        ? "DRAFT"
        : a.status === "PUBLISHED"
          ? "SCHEDULED"
          : "GRADING",
    sub: "—",
    avg: "—",
  }
}
