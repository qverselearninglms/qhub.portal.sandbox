import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  BroadcastLecture,
  LectureNotAvailable,
} from "@/modules/learn/components/BroadcastLecture"
import type { WireStudentSession } from "@/services/liveApi"

/**
 * THE FIVE DRAWN STATES, RENDERED — B86 2a–2e.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX,
 * matching LiveClasses.test.ts. What it checks is that each state draws the
 * sentences `broadcastCopy` pins and NOT the neighbouring state's — the
 * failure that matters here is a screen showing the wrong one of two
 * sentences, both of which exist in the bundle.
 */

const BASE: WireStudentSession = {
  id: "8f14e45f-ea2a-4e1b-9c3d-7b0a1f2e5d6c",
  title: "Lecture 6 — Reported speech",
  courseCode: "GST 101",
  lecturer: { short: "Dr. Adebayo", full: "Dr. T. Adebayo" },
  mode: "BROADCAST",
  enrolled: 24180,
  state: "WAITING",
  startsAt: "2026-10-14T09:00:00.000Z",
  endsAt: "2026-10-14T11:00:00.000Z",
  timezone: "Africa/Lagos",
  hostJoinedAt: null,
  endedAt: null,
  attendance: { neededMinutes: 10, minutes: 0, presentAt: null, verdict: null },
  recording: { state: "PROCESSING", playable: false, rungs: [], pending: [] },
}

const LATER = Date.parse("2026-10-14T11:30:00.000Z")

const render = (over: Partial<WireStudentSession>, now = LATER): string =>
  renderToStaticMarkup(
    createElement(BroadcastLecture, {
      session: { ...BASE, ...over },
      now,
      onBack: () => undefined,
    })
  )

/** Markup escapes apostrophes, so compare on the escaped form. */
const esc = (s: string) => s.replace(/'/g, "&#x27;")

describe("2a · waiting", () => {
  const html = render({ state: "WAITING", hostJoinedAt: null, endedAt: null })

  it("draws the headline and the start time in the session's own zone", () => {
    expect(html).toContain(esc("Dr. Adebayo hasn&#x27;t started yet."))
    expect(html).toContain("STARTS 10:00 WAT")
  })

  it("draws the byline with the FULL rendering and the enrolment", () => {
    expect(html).toContain(
      "Dr. T. Adebayo · Broadcast lecture · 24,180 students"
    )
  })

  it("draws both standing promises and the attendance threshold", () => {
    expect(html).toContain("You&#x27;ll watch and listen")
    expect(html).toContain("Ask in writing")
    expect(html).toContain(
      "Watch at least 10 minutes live to be marked present."
    )
  })

  it("draws no attendance card, because there is nothing to report yet", () => {
    expect(html).not.toContain("Marked present")
    expect(html).not.toContain("Working out your attendance")
  })

  it("reads the zone off the session rather than assuming Lagos", () => {
    // The discriminating case: a session scheduled in Accra must not render
    // WAT. Nothing else in the fixture changes.
    const accra = render({ timezone: "Africa/Accra" })

    expect(accra).toContain("STARTS 09:00 GMT")
    expect(accra).not.toContain("WAT")
  })
})

describe("2c · ended", () => {
  const html = render({
    state: "ENDED",
    endedAt: "2026-10-14T10:58:00.000Z",
    attendance: {
      neededMinutes: 10,
      minutes: 41,
      presentAt: "2026-10-14T09:14:00.000Z",
      verdict: "PRESENT",
    },
  })

  it("promises a notification and names the ended clock", () => {
    expect(html).toContain("LECTURE ENDED · 11:58")
    expect(html).toContain("Thanks for watching")
    expect(html).toContain("We&#x27;ll notify you when it&#x27;s ready.")
  })

  it("draws the attendance card with the course it counts toward", () => {
    expect(html).toContain("Marked present")
    expect(html).toContain("It&#x27;s on your attendance for GST 101.")
  })

  it("does not draw the missed headline", () => {
    expect(html).not.toContain("You missed this lecture live")
  })
})

describe("2d · missed", () => {
  const html = render({
    state: "ENDED",
    endedAt: "2026-10-14T10:58:00.000Z",
    attendance: {
      neededMinutes: 10,
      minutes: 6,
      presentAt: null,
      verdict: "ABSENT",
    },
    recording: { state: "READY", playable: true, rungs: ["360p"], pending: [] },
  })

  it("draws the missed headline and heads the screen as a recording", () => {
    expect(html).toContain("You missed this lecture live")
    expect(html).toContain("Lecture recording")
  })

  it("says the recording does not count, without accusing the student", () => {
    expect(html).toContain("doesn&#x27;t count toward attendance")
  })
})

describe("2e · the recording that never arrives", () => {
  const ended = render({
    state: "ENDED",
    endedAt: "2026-10-14T10:58:00.000Z",
    attendance: {
      neededMinutes: 10,
      minutes: 41,
      presentAt: "2026-10-14T09:14:00.000Z",
      verdict: "PRESENT",
    },
    recording: { state: "FAILED", playable: false, rungs: [], pending: [] },
  })

  const missed = render({
    state: "ENDED",
    endedAt: "2026-10-14T10:58:00.000Z",
    attendance: {
      neededMinutes: 10,
      minutes: 6,
      presentAt: null,
      verdict: "ABSENT",
    },
    recording: { state: "FAILED", playable: false, rungs: [], pending: [] },
  })

  it("draws the same title and body on BOTH endings", () => {
    for (const html of [ended, missed]) {
      expect(html).toContain("The recording isn&#x27;t available")
      expect(html).toContain("Dr. Adebayo has been told.")
      expect(html).toContain("No jump points")
    }
  })

  it("keeps the attendance card and says it is unaffected", () => {
    // B125 §5. The sentence only means something beside a real verdict.
    expect(ended).toContain("Marked present")
    expect(ended).toContain("Your attendance isn&#x27;t affected.")
    expect(ended).not.toContain("on your attendance for GST 101")
  })

  it("asks for a catch-up only on the MISSED ending", () => {
    /*
     * The asymmetry is drawn: the catch-up banner is on 2e's Missed phone
     * (canvas L134) and not its Ended phone (L140-142), because a student who
     * was present does not need catching up.
     */
    expect(missed).toContain("ask Dr. Adebayo about a catch-up")
    expect(ended).not.toContain("about a catch-up")
  })

  it("does not promise the recording is still processing", () => {
    // The whole point of recording.state: both of these have playable:false.
    expect(ended).not.toContain("Thanks for watching")
    expect(ended).not.toContain("We&#x27;ll notify you")
  })
})

describe("the register that took nothing", () => {
  it("draws the line instead of a card, and never implies credit", () => {
    const html = render({
      state: "ENDED",
      endedAt: "2026-10-14T10:58:00.000Z",
      attendance: {
        neededMinutes: 10,
        minutes: 0,
        presentAt: null,
        verdict: null,
      },
    })

    expect(html).toContain("This lecture didn&#x27;t take attendance.")
    expect(html).not.toContain("Marked present")
    expect(html).not.toContain("You missed this lecture live")
  })

  it("says it is still working it out inside B126 §3's window", () => {
    const html = render(
      {
        state: "ENDED",
        endedAt: "2026-10-14T10:58:00.000Z",
        attendance: {
          neededMinutes: 10,
          minutes: 0,
          presentAt: null,
          verdict: null,
        },
      },
      Date.parse("2026-10-14T11:00:00.000Z")
    )

    expect(html).toContain("Working out your attendance")
    expect(html).not.toContain("didn&#x27;t take attendance")
  })
})

describe("the refusal", () => {
  it("is a page with a way back, not a blank screen", () => {
    const html = renderToStaticMarkup(
      createElement(LectureNotAvailable, { onBack: () => undefined })
    )

    expect(html).toContain("This lecture isn&#x27;t available to you")
    expect(html).toContain("It may have been cancelled")
    expect(html).toContain("Back to Learn")
  })
})
