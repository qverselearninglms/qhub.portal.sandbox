import type {
  AttendanceCard,
  BroadcastScreen,
} from "@/modules/learn/data/broadcastSession"

/**
 * EVERY DRAWN SENTENCE FOR 2a–2e, IN ONE PLACE.
 *
 * Lifted from `qhub_handoff/b126/Broadcast Lectures.dc.html` with the line of
 * each beside it, because a partial lift has to be able to cite the canvas for
 * the states it has not reached yet — and because this copy has been revised
 * three times across B120, B125 and B126, each time in words rather than in
 * structure.
 *
 * SEPARATE FROM THE COMPONENT so the strings can be asserted by equality
 * rather than by substring. This repo already pins drawn copy that way
 * (JoinLiveClass.test.ts:62) for the reason that a `toContain` on half a
 * sentence passes while the other half is wrong.
 *
 * {PLACEHOLDERS} are filled by the caller. The lecturer's name is NEVER
 * composed here: B124 gives two renderings with three branches and a stop
 * convention, the server already applies them, and the payload carries both —
 * so these take the finished string.
 */

/** The byline under the title: "{full} · Broadcast lecture · {n} students". */
export function byline(
  lecturerFull: string | null,
  broadcast: boolean,
  enrolled: number
): string {
  // Canvas L78. The lecturer may be absent — a missing name must not render as
  // " · Broadcast lecture", with a gap where a person should be.
  return [
    lecturerFull,
    broadcast ? "Broadcast lecture" : "Live class",
    `${enrolled.toLocaleString("en-NG")} students`,
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(" · ")
}

/** 2a's headline — canvas L76. */
export function notStartedYet(lecturerShort: string | null): string {
  /*
   * "Dr. Adebayo hasn't started yet. This page goes live by itself — no need
   * to refresh."
   *
   * Without a name the sentence has no subject, and "hasn't started yet" with
   * a gap in front of it reads as a rendering bug. The lecture is the subject
   * instead — which is true, shorter, and never wrong.
   */
  const opener =
    lecturerShort === null
      ? "This lecture hasn't started yet."
      : `${lecturerShort} hasn't started yet.`

  return `${opener} This page goes live by itself — no need to refresh.`
}

/** The three standing promises on 2a's card — canvas L78. */
export const WAITING_CARD = [
  {
    title: "You'll watch and listen",
    body: "Microphones and cameras stay off for students in a class this size.",
  },
  {
    title: "Ask in writing",
    body: "Questions open when the lecture starts. Vote up the ones you want answered.",
  },
] as const

/**
 * The attendance promise — canvas L78, with the threshold served rather than
 * drawn.
 *
 * The canvas says "at least 10 minutes" and the payload carries
 * `neededMinutes`, which is per-session: a class can be set to something other
 * than ten, and three surfaces hardcode the ten in prose today
 * (LiveClasses.tsx:136, JoinLiveClass.tsx:132, LiveRoom.tsx:357).
 */
export function attendancePromise(neededMinutes: number): string {
  return `Watch at least ${neededMinutes} minutes live to be marked present. The recording doesn't count.`
}

/** 2b's attendance strip — canvas L93. */
export function watchedSoFar(minutes: number, needed: number): string {
  return `${minutes} of ${needed} min watched live`
}

/** The header eyebrow on an ended lecture — canvas L107/L140. */
export function endedAtLine(clock: string): string {
  return `LECTURE ENDED · ${clock}`
}

/** 2c's title and body — canvas L107. */
export const ENDED_PROCESSING = {
  title: "Thanks for watching",
  body: "The recording is processing — usually about 20 minutes. We'll notify you when it's ready.",
} as const

/**
 * 2e — canvas L133 and L140, which draw the SAME title and body on the Missed
 * screen and the Ended screen. B125 §5: "Title and body: the same as Missed."
 */
export function recordingUnavailable(lecturerShort: string | null): {
  title: string
  body: string
} {
  const told =
    lecturerShort === null
      ? "Your lecturer has been told."
      : `${lecturerShort} has been told.`

  return {
    title: "The recording isn't available",
    body: `Something went wrong while preparing this lecture's recording. ${told} The answered questions are still listed below.`,
  }
}

/**
 * 2d's headline and the catch-up line — canvas L117 and L134.
 *
 * B126's smaller rulings settle the second sentence in B120 §4's words — "If
 * you need this lecture, ask Dr. {lecturer} about a catch-up" — over an
 * earlier canvas's "If you need it". The canvas at L134 is now corrected to
 * match, so these agree.
 */
export const MISSED_TITLE = "You missed this lecture live"

export function missedBody(whenDrawn: string): string {
  // Canvas L117: "(14 Oct, 10:00). Watching the recording doesn't count
  // toward attendance — but your lecturer can see that you watched it."
  return `(${whenDrawn}). Watching the recording doesn't count toward attendance — but your lecturer can see that you watched it.`
}

export function catchUp(lecturerShort: string | null): string {
  const who = lecturerShort === null ? "your lecturer" : lecturerShort

  return `You missed this lecture live. If you need this lecture, ask ${who} about a catch-up.`
}

/** With no recording to seek through — canvas L135/L142. */
export const NO_JUMP_POINTS =
  "No jump points — there's no recording to jump into."

/**
 * The attendance card, per B126 §2's table.
 *
 * `null` where the screen draws NO card at all, which is itself a ruling:
 * B125 §2 gives a verdict of null "no attendance card at all", because
 * "never show it as missed, and never imply credit was earned" rules out both
 * neighbours.
 */
export function attendanceLine(
  card: AttendanceCard,
  minutes: number,
  needed: number,
  presentClock: string | null,
  courseCode: string | null,
  recordingFailed: boolean
): { title: string; body: string } | null {
  const course = courseCode === null ? "this course" : courseCode
  /*
   * B125 §5 swaps the tail on a failed recording: "then the attendance card,
   * as in 2c, with 'Your attendance isn't affected.'" The point of the swap is
   * that a student seeing a broken recording must not read it as having cost
   * them their attendance.
   */
  const presentTail = recordingFailed
    ? "Your attendance isn't affected."
    : `It's on your attendance for ${course}.`

  switch (card) {
    case "present":
      return {
        title: "Marked present",
        body: `You watched ${minutes} minutes live${presentClock === null ? "" : ` · present from ${presentClock}`}. ${presentTail}`,
      }
    case "late":
      // Canvas 2f: "✓ Marked present · late" / "You joined at 10:21 · 37
      // minutes watched live." Present, NOT missed — B126 §2, agreeing with
      // the list row at live.test.ts:205.
      return {
        title: "Marked present · late",
        body: `${presentClock === null ? "You joined late" : `You joined at ${presentClock}`} · ${minutes} minutes watched live.`,
      }
    case "short":
      return {
        title: "Not marked present",
        body: `You watched ${minutes} of the ${needed} minutes needed live. If something stopped you, tell your lecturer — they can correct the register with a reason.`,
      }
    case "excused":
      return {
        title: "Excused",
        body: "Your lecturer excused you from this lecture.",
      }
    case "pending":
      // Canvas 2f, third phone. B126 §3's 15-minute window decides when this
      // gives way to "didn't take attendance".
      return { title: "Working out your attendance…", body: "" }
    case "none":
      // Canvas 2f, second phone — a line under the title and no card.
      return null
  }
}

/** Canvas 2f, second phone: shown instead of a card when no register was taken. */
export const NO_REGISTER_LINE = "This lecture didn't take attendance."

/** B125 §1's refusal, for a lecture that is not the student's. */
export const NOT_AVAILABLE = {
  title: "This lecture isn't available to you",
  body: "It may have been cancelled, or it's for a course you're not registered on.",
  action: "Back to Learn",
} as const

/** Which header a screen carries — canvas L75/L86/L106/L117/L132. */
export function headerFor(screen: BroadcastScreen): string {
  // "Lecture recording" on the two screens that are ABOUT a recording; "Live
  // lecture" on the three that are about the class.
  return screen === "missed" || screen === "unavailable"
    ? "Lecture recording"
    : "Live lecture"
}
