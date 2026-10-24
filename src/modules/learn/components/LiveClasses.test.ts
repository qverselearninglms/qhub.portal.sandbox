import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  LiveClasses,
  type LiveClass,
} from "@/modules/learn/components/LiveClasses"

/**
 * Q100 against Q105 on the live classes card.
 *
 * This is the card the survey caught: the Q105 empty sentence was drawn for
 * `classes.length === 0` and nothing else, so a schedule still in flight and
 * a schedule that failed to load both told the student no classes were
 * scheduled — and that sentence goes on to promise the room opens 15 minutes
 * before one starts. Three states, three different things to say.
 *
 * The header, the two rules and the attendance strip stay in all three, which
 * is what Q105 already ruled: what is missing is the schedule, not the page.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX.
 */

const CLASSES: LiveClass[] = [
  {
    title: "Recursion clinic",
    meta: "CSC 201 · today 09:00",
    badge: "UPCOMING",
    join: { label: "Opens 08:45", open: false },
  },
  {
    title: "Cell membranes",
    meta: "BIO 102 · yesterday",
    badge: "PRESENT",
    recording: true,
  },
]

function markup(state: {
  classes?: LiveClass[]
  loading?: boolean
  failed?: boolean
  /** Q99: null is a real value here, so `??` would swallow the case. */
  attendancePercent?: number | null
  attendanceNote?: string
}): string {
  return renderToStaticMarkup(
    createElement(LiveClasses, {
      classes: state.classes ?? [],
      attendancePercent:
        state.attendancePercent === undefined ? 82 : state.attendancePercent,
      attendanceNote:
        state.attendanceNote ??
        "9 of 11 classes · the register feeds this figure",
      onWatchRecording: vi.fn(),
      matric: "UNILAG/2023/41207",
      onLeft: vi.fn(),
      onRoomUnavailable: vi.fn(),
      ...(state.loading === undefined ? {} : { loading: state.loading }),
      ...(state.failed === undefined ? {} : { failed: state.failed }),
      onRetry: vi.fn(),
    })
  )
}

/** A skeleton row is the only thing in the product padded 14px by 4px. */
function skeletonRows(rendered: string): number {
  return rendered.split("padding:14px 4px").length - 1
}

const ERROR = "We couldn&#x27;t load this just now"
const EMPTY = "No classes are scheduled"
const ATTENDANCE = "Your attendance this semester"

describe("LiveClasses table states (Q100 against Q105)", () => {
  it("draws exactly three skeleton rows while the schedule is loading", () => {
    const rendered = markup({ classes: [], loading: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("never says no classes are scheduled while it is still loading", () => {
    const rendered = markup({ classes: [], loading: true })

    expect(rendered).not.toContain(EMPTY)
  })

  it("never says no classes are scheduled when the fetch failed", () => {
    const rendered = markup({ classes: [], failed: true })

    expect(rendered).not.toContain(EMPTY)
    expect(rendered).toContain(ERROR)
    expect(rendered).toContain("try again")
    expect(skeletonRows(rendered)).toBe(0)
  })

  it("keeps the header, the two rules and the attendance strip in all three states", () => {
    for (const rendered of [
      markup({ classes: [], loading: true }),
      markup({ classes: [], failed: true }),
      markup({ classes: [] }),
    ]) {
      expect(rendered).toContain("Live classes")
      expect(rendered).toContain("the room opens 15 minutes before")
      expect(rendered).toContain(ATTENDANCE)
    }
  })

  it("does not render classes it has not received yet", () => {
    const rendered = markup({ classes: CLASSES, loading: true })

    expect(rendered).not.toContain("Recursion clinic")
  })

  it("shows the error rather than classes from a stale fetch", () => {
    const rendered = markup({ classes: CLASSES, failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).not.toContain("Recursion clinic")
  })

  it("loading wins over failed, so neither state is drawn twice", () => {
    const rendered = markup({ classes: [], loading: true, failed: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("says Q105's sentence once the fetch succeeded with nothing in it", () => {
    const rendered = markup({ classes: [] })

    expect(rendered).toContain(
      "No classes are scheduled — when a lecturer schedules one, it appears here and the room opens 15 minutes before it starts."
    )
    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })

  it("draws the classes once they have arrived", () => {
    const rendered = markup({ classes: CLASSES })

    expect(rendered).toContain("Recursion clinic")
    expect(rendered).toContain("Cell membranes")
    expect(rendered).not.toContain(EMPTY)
    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })
})

/** The attendance strip, cut out of the card so --txt4 elsewhere cannot answer for it. */
function strip(rendered: string): string {
  const at = rendered.indexOf(ATTENDANCE)

  return at === -1 ? "" : rendered.slice(Math.max(0, at - 400), at + 400)
}

describe("the attendance strip (Q99)", () => {
  it("draws a figure it has in the accent", () => {
    const shown = strip(markup({ classes: [] }))

    expect(shown).toContain("82%")
    expect(shown).toContain("color:var(--accent)")
  })

  it("draws an em dash, not a nought, when nothing has been measured", () => {
    // "Your attendance this semester 0%" is a claim about a student whose
    // institution has taken no register. Zero is a measurement.
    const shown = strip(
      markup({
        classes: [],
        attendancePercent: null,
        attendanceNote: "no register taken yet",
      })
    )

    expect(shown).toContain("—")
    expect(shown).not.toContain("0%")
    expect(shown).toContain("no register taken yet")
    // In --txt4, so it does not wear the accent a real figure earns.
    expect(shown).toContain("color:var(--txt4)")
    expect(shown).not.toContain("color:var(--accent)")
  })
})

describe("a finished class the register never measured", () => {
  const UNMEASURED: LiveClass[] = [
    {
      title: "Week 5 review",
      meta: "BIO 102 · 19 Aug · no register taken yet",
      badge: "—",
    },
  ]

  it("wears the neutral pill rather than the ABSENT one", () => {
    const rendered = markup({ classes: UNMEASURED })

    expect(rendered).toContain("no register taken yet")
    // The ABSENT pill's pair. A verdict the student never earned.
    expect(rendered).not.toContain("var(--neg-bg)")
    expect(rendered).toContain("var(--panel)")
  })
})

/**
 * OPENING ONE LECTURE — B125 §1, wired at S10.9.
 *
 * "Tapping a lecture navigates to the route, and Back returns to the list."
 */
describe("the tap that opens a lecture", () => {
  const withSession = {
    title: "Lecture 6 — Reported speech",
    meta: "Today · 10:00",
    badge: "UPCOMING" as const,
    sessionId: "8f14e45f-ea2a-4e1b-9c3d-7b0a1f2e5d6c",
  }

  it("makes the title a button when there is an address and a handler", () => {
    const html = renderToStaticMarkup(
      createElement(LiveClasses, {
        classes: [withSession],
        attendancePercent: null,
        attendanceNote: "",
        onWatchRecording: () => undefined,
        onOpenLecture: () => undefined,
        matric: "LA/2026/1",
        onLeft: () => undefined,
        onRoomUnavailable: () => undefined,
      })
    )

    // A real button, so it is keyboard-reachable and announced as an action —
    // a div with an onClick renders identically and is neither.
    expect(html).toContain("<button")
    expect(html).toContain("Lecture 6 — Reported speech")
  })

  it("leaves the title inert on a row with no address", () => {
    /*
     * THE DISCRIMINATING HALF. `endedClass` emits no `sessionId` for a class
     * with no room, and a tap target pointing at `/learn/live/undefined` is a
     * link to the refusal page dressed as a lecture.
     */
    const html = renderToStaticMarkup(
      createElement(LiveClasses, {
        classes: [
          {
            title: "No room here",
            meta: "26 Aug · 10:00",
            badge: "—" as const,
          },
        ],
        attendancePercent: null,
        attendanceNote: "",
        onWatchRecording: () => undefined,
        onOpenLecture: () => undefined,
        matric: "LA/2026/1",
        onLeft: () => undefined,
        onRoomUnavailable: () => undefined,
      })
    )

    expect(html).toContain("No room here")
    expect(html).not.toContain("<button")
  })

  it("leaves the title inert where no handler was given", () => {
    // The list renders anywhere, including where there is no router — and an
    // address with nothing to navigate with is not a tap target.
    const html = renderToStaticMarkup(
      createElement(LiveClasses, {
        classes: [withSession],
        attendancePercent: null,
        attendanceNote: "",
        onWatchRecording: () => undefined,
        matric: "LA/2026/1",
        onLeft: () => undefined,
        onRoomUnavailable: () => undefined,
      })
    )

    expect(html).toContain("Lecture 6 — Reported speech")
    expect(html).not.toContain("<button")
  })
})
