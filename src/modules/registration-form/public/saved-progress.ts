import type { Answer } from "../components/field-renderer"

/**
 * WHAT THE DEVICE REMEMBERS — S9B.3, canvas `regform.js:6`, `:302`,
 * `Registration Form.dc.html:200`.
 *
 * ===================================================================
 * ON THE DEVICE, AND NOWHERE ELSE
 * ===================================================================
 * The drawn promise is exact: "Saved on this device". Nothing here is sent
 * anywhere — the student's answers reach the server once, when they submit.
 * That is also why the key carries the slug: one browser can hold an
 * unfinished registration for more than one school.
 *
 * ===================================================================
 * EVERYTHING READ BACK IS UNTRUSTED
 * ===================================================================
 * `localStorage` holds whatever anybody put there, under a key anybody can
 * write, and the value may have been written by an older version of this form.
 * So the read validates rather than casts: a value that is not an object, an
 * `ans` that is not a map of field ids, a `step` that is not a number — each
 * reads as nothing saved, which is the same state a first visit is in.
 *
 * ===================================================================
 * AND EVERY ACCESS IS GUARDED
 * ===================================================================
 * Reading or writing `localStorage` THROWS in a Safari private window and
 * wherever site data is blocked — not returns null, throws. A form that fell
 * over on load because a student browses privately would be the most
 * expensive possible way to lose a registration, so every call is wrapped and
 * a failure means "nothing saved" rather than an error.
 */

/** `DKEY` — `"qv-form-progress:" + slug` (`regform.js:6`). */
export function progressKey(slug: string): string {
  return `qv-form-progress:${slug}`
}

/** What was kept, once it has been checked. */
export type SavedProgress = {
  answers: Map<number, Answer>
  step: number
}

/**
 * The part of `Storage` this module uses.
 *
 * TAKEN AS AN ARGUMENT so the four failure modes — absent, throwing, holding
 * rubbish, holding another version's shape — are all testable without a
 * browser. `window.localStorage` is the production argument.
 */
export type ProgressStore = Pick<Storage, "getItem" | "setItem" | "removeItem">

/** The store, or null where there is none to be had. */
export function browserStore(): ProgressStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    /* Blocked site data throws on the property access itself. */
    return null
  }
}

/**
 * Whether a value is one of the answer shapes a field can hold.
 *
 * THE FOUR THE FORM PRODUCES: a string from every text and picker control, a
 * string list from a checkbox group, `true` from a consent box, and null for
 * cleared. Anything else was not written by this form.
 */
function isAnswer(value: unknown): value is Answer {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true
  }

  return Array.isArray(value) && value.every((each) => typeof each === "string")
}

/**
 * What this device kept for this form, or null.
 *
 * A FIELD ID IS A NUMBER, and the keys of a JSON object are strings — so they
 * are read back through `Number()` and anything that is not a positive integer
 * is dropped rather than becoming `NaN`, which would be a map key no field
 * could ever match.
 */
export function readProgress(
  slug: string,
  store: ProgressStore | null
): SavedProgress | null {
  if (store === null) {
    return null
  }

  let parsed: unknown

  try {
    const raw = store.getItem(progressKey(slug))

    if (raw === null) {
      return null
    }

    parsed = JSON.parse(raw)
  } catch {
    /* Unreadable storage and unparseable JSON are the same answer. */
    return null
  }

  if (typeof parsed !== "object" || parsed === null) {
    return null
  }

  const held = parsed as { ans?: unknown; step?: unknown }

  if (typeof held.ans !== "object" || held.ans === null) {
    return null
  }

  const answers = new Map<number, Answer>()

  for (const [key, value] of Object.entries(held.ans)) {
    const id = Number(key)

    if (!Number.isInteger(id) || id <= 0 || !isAnswer(value)) {
      continue
    }

    answers.set(id, value)
  }

  const step = typeof held.step === "number" ? held.step : 0

  return { answers, step }
}

/**
 * Keep these answers on this device.
 *
 * A MAP GOES OUT AS AN OBJECT, because that is what JSON has and what the
 * drawn store wrote. `at` is kept for the same reason the canvas keeps it —
 * so a later slice can say how old a draft is — and is not read back here.
 */
export function writeProgress(
  slug: string,
  progress: SavedProgress,
  store: ProgressStore | null,
  at: number
): void {
  if (store === null) {
    return
  }

  const ans: Record<string, Answer> = {}

  for (const [id, value] of progress.answers) {
    ans[String(id)] = value
  }

  try {
    store.setItem(
      progressKey(slug),
      JSON.stringify({ ans, step: progress.step, at })
    )
  } catch {
    /*
     * A FULL OR BLOCKED STORE IS NOT AN ERROR THE STUDENT SHOULD MEET. They
     * can still finish the form; they have simply lost the safety net, and
     * saying so would need drawn copy nobody has drawn. The "Saved on this
     * device" line is set by the caller on a successful save.
     */
  }
}

/** Forget this form's answers — the drawn "Start over" (`:258`). */
export function clearProgress(slug: string, store: ProgressStore | null): void {
  if (store === null) {
    return
  }

  try {
    store.removeItem(progressKey(slug))
  } catch {
    /* Nothing to do: there is no state here this module owns. */
  }
}

/**
 * Whether to draw the "Welcome back" bar (`resumed`, `:195`).
 *
 * AN EMPTY DRAFT IS NOT A RESUME. The canvas requires at least one answer
 * (`Object.keys(p.ans).length > 0`), and the distinction is the student's: a
 * saved step with nothing typed is a form they opened, not one they started.
 */
export function wasResumed(progress: SavedProgress | null): boolean {
  return progress !== null && progress.answers.size > 0
}
