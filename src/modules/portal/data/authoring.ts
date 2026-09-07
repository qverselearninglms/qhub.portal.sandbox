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
 * "Draft — no window yet" — because those are the words a lecturer reads. The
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

/** The canvas's timer chips, in seconds. "None" is untimed, which is null. */
const TIMER: Record<string, number | null> = {
  "": null,
  None: null,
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

/** Does this window label mean "not going out yet"? */
export function isDraftWindow(window: string | null): boolean {
  return window === null || window.startsWith("Draft")
}

/**
 * The availability window the label actually carries.
 *
 * Only one of the three drawn labels names a duration. "Scheduled · exam week"
 * names an intention with no dates behind it, so it produces no window rather
 * than a made-up one — a paper published without a window is open from now,
 * which is at least true. Raised with Design; a real date control is the fix.
 */
export function windowFor(
  label: string | null,
  now: Date = new Date()
): { opensAt: string | null; closesAt: string | null } {
  if (label === "Now · 30 min") {
    return {
      opensAt: now.toISOString(),
      closesAt: new Date(now.getTime() + 30 * 60_000).toISOString(),
    }
  }

  return { opensAt: null, closesAt: null }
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

  if (!isChoice) {
    return { kind, prompt: q.prompt, points: q.pts }
  }

  return {
    kind,
    prompt: q.prompt,
    points: q.pts,
    options: q.opts
      .map((body, index) => ({ body, isCorrect: q.correct[index] === true }))
      .filter((o) => o.body.trim() !== ""),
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

/**
 * The window column, in the form the canvas draws it: "Sep 3 · 10:00 · 30 min".
 *
 * An em dash where there is no window. That is this product's settled mark for
 * a value nobody has set, and it is the honest one here — a published paper
 * with no window really is open with no stated end, and inventing prose for it
 * would be inventing a promise about when it closes.
 */
export function windowLabel(a: WireAuthoredAssessment): string {
  const parts: string[] = []

  if (a.opensAt !== null) {
    const at = new Date(a.opensAt)

    if (!Number.isNaN(at.getTime())) {
      parts.push(`${MONTHS[at.getMonth()]} ${at.getDate()}`)
      parts.push(
        `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`
      )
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
    timer: a.timeLimitSeconds === null ? "None" : "",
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
