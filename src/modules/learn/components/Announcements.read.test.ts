import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Announcements,
  pinnedFirst,
  readOnOpen,
  type Announcement,
} from "@/modules/learn/components/Announcements"

/**
 * README ruling E on the student's announcements feed.
 *
 * Four things, and they are one thing: what this screen does about an
 * announcement without asking the reader to do anything. Reading one IS
 * opening it, so the open posts the receipt — once. CRITICAL notices pin
 * above the feed. An incident carries the negative tone instead of
 * collapsing into the same blue as a feature note. A platform notice gets a
 * quiet ✕, and no confirm.
 *
 * Rendered to a string on the server; the suite is node-only and holds no
 * JSX, so a row is opened by naming what opening it decides rather than by
 * clicking it.
 */

const REGISTRY: Announcement = {
  readId: 41,
  kind: "GENERAL",
  title: "Registration closes Friday",
  when: "21/09/2026",
  from: "Registry · University of Lagos · to 100L",
  body: "Course registration for the first semester closes at 17:00 on Friday.",
}

const INCIDENT: Announcement = {
  dismissId: 7,
  pinned: true,
  kind: "INCIDENT",
  title: "Sign-in is failing for some institutions",
  when: "21/09/2026",
  from: "Qverse platform",
  body: "We are working on it.",
}

const MAINTENANCE: Announcement = {
  dismissId: 8,
  kind: "MAINTENANCE",
  title: "Planned maintenance on Sunday",
  when: "19/09/2026",
  from: "Qverse platform",
  body: "The portal will be unavailable between 02:00 and 04:00.",
}

/**
 * Long enough to be worth opening, so its row is a button in its own right
 * and the ✕ has a button to sit beside. The body is the canvas's own
 * maintenance notice (SA:1802).
 */
const LONG_NOTICE: Announcement = {
  dismissId: 9,
  kind: "MAINTENANCE",
  title: "Planned maintenance — Sunday 02:00–04:00 WAT",
  when: "28 Aug",
  from: "Qverse platform",
  body: "The platform pauses for up to two hours. Nothing is lost — quiz attempts in progress resume where they stopped, and no deadline falls inside the window.",
}

function markup(state: {
  items: Announcement[]
  onDismiss?: (id: number) => void
}): string {
  return renderToStaticMarkup(
    createElement(Announcements, {
      items: state.items,
      onRetry: vi.fn(),
      onOpen: vi.fn(),
      ...(state.onDismiss === undefined ? {} : { onDismiss: state.onDismiss }),
    })
  )
}

describe("readOnOpen — the open fires the read once", () => {
  it("reports the announcement the first time it is opened", () => {
    expect(readOnOpen(REGISTRY, [])).toBe(41)
  })

  it("reports nothing the second time, so re-reading is not a second read", () => {
    // The endpoint answers with how many notification rows it moved, so a
    // client that posted on every open would be describing a badge that had
    // already been cleared.
    const reported = [readOnOpen(REGISTRY, [])!]

    expect(readOnOpen(REGISTRY, reported)).toBeNull()
  })

  it("reports nothing for a platform notice, which has no read to post", () => {
    // Its ✕ is what a reader does with it, and that is a different endpoint
    // against a different id.
    expect(readOnOpen(INCIDENT, [])).toBeNull()
    expect(readOnOpen(MAINTENANCE, [])).toBeNull()
  })

  it("keeps one announcement's receipt clear of another's", () => {
    expect(readOnOpen({ ...REGISTRY, readId: 42 }, [41])).toBe(42)
  })
})

describe("pinnedFirst — CRITICAL notices pin above the feed", () => {
  it("lifts a pinned notice over everything sent before it", () => {
    expect(
      pinnedFirst([MAINTENANCE, REGISTRY, INCIDENT]).map((a) => a.title)
    ).toEqual([INCIDENT.title, MAINTENANCE.title, REGISTRY.title])
  })

  it("leaves the rest in the order the two listings arrived in", () => {
    expect(pinnedFirst([MAINTENANCE, REGISTRY]).map((a) => a.title)).toEqual([
      MAINTENANCE.title,
      REGISTRY.title,
    ])
  })

  it("does not reorder the caller's own list", () => {
    const feed = [MAINTENANCE, INCIDENT]
    pinnedFirst(feed)

    expect(feed.map((a) => a.title)).toEqual([
      MAINTENANCE.title,
      INCIDENT.title,
    ])
  })

  it("draws the pinned one above the feed and not merely first in the data", () => {
    const rendered = markup({ items: [REGISTRY, INCIDENT] })

    expect(rendered.indexOf(INCIDENT.title)).toBeLessThan(
      rendered.indexOf(REGISTRY.title)
    )
  })
})

describe("the INCIDENT tone", () => {
  it("draws an incident in the negative tone, not the general one", () => {
    const rendered = markup({ items: [INCIDENT] })

    expect(rendered).toContain("color:var(--neg);background:var(--neg-bg)")
    expect(rendered).toContain(">INCIDENT<")
  })

  it("leaves the other three tones where they were", () => {
    const rendered = markup({ items: [REGISTRY, MAINTENANCE] })

    expect(rendered).toContain(
      "color:var(--accent);background:var(--accent-soft)"
    )
    expect(rendered).toContain("color:var(--warn);background:var(--warn-bg)")
    expect(rendered).not.toContain("var(--neg)")
  })
})

describe("the platform notice's quiet ✕", () => {
  it("draws a dismiss on a platform notice, named and unconfirmed", () => {
    const rendered = markup({ items: [MAINTENANCE], onDismiss: vi.fn() })

    expect(rendered).toContain('aria-label="Dismiss"')
    expect(rendered).toContain("✕")
    // No confirm: nothing on this screen asks a second time.
    expect(rendered).not.toContain("Are you sure")
  })

  it("draws none on the institution's own announcement", () => {
    // A student does not wave away what their own registry told them.
    const rendered = markup({ items: [REGISTRY], onDismiss: vi.fn() })

    expect(rendered).not.toContain('aria-label="Dismiss"')
  })

  it("draws none when the screen has nowhere to send it", () => {
    const rendered = markup({ items: [MAINTENANCE] })

    expect(rendered).not.toContain('aria-label="Dismiss"')
  })

  it("keeps the ✕ out of the row's own button, which no browser would draw", () => {
    const rendered = markup({ items: [LONG_NOTICE], onDismiss: vi.fn() })
    const dismissAt = rendered.lastIndexOf(
      "<button",
      rendered.indexOf('aria-label="Dismiss"')
    )
    const row = rendered.slice(0, dismissAt)

    // This notice is worth opening, so its row IS a button — and it has
    // closed before the ✕ opens. One <button> per control, both real.
    expect(row).toContain("<button")
    expect(row.split("<button").length - 1).toBe(
      row.split("</button>").length - 1
    )
  })
})

describe("a row that can be reported as read is a control", () => {
  it("opens an announcement whose body already fits in the row", () => {
    // The pre-existing rule — a row with nothing further to show is not a
    // control — turned on the open showing the reader what they were already
    // looking at. It now also posts the receipt that clears the badge, so a
    // short announcement that was inert could never be read at all.
    const rendered = markup({ items: [REGISTRY] })

    expect(rendered).toContain("<button")
    expect(rendered).toContain("cursor:pointer")
  })

  it("leaves a short platform notice inert, because its open records nothing", () => {
    const rendered = markup({ items: [MAINTENANCE] })

    expect(rendered).not.toContain("<button")
    expect(rendered).toContain("cursor:default")
  })
})

/**
 * The page that hands those decisions their endpoints. The component decides
 * WHAT an open means; only the page can post it, and only the page knows the
 * badge it changes.
 */
const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the learn page's announcements feed", () => {
  const page = code("app/(learn)/learn/page.tsx")

  it("posts the read on open and asks the badge again", () => {
    expect(page).toContain("announcementsApi.read(id)")
    expect(page).toContain(
      "onOpen={(readId) => readAnnouncement.mutate(readId)}"
    )

    const mutation = page.slice(
      page.indexOf("const readAnnouncement = useMutation("),
      page.indexOf("const dismissNotice = useMutation(")
    )
    expect(mutation).toContain(
      "onSuccess: () => void notificationsQuery.refetch()"
    )
  })

  it("records a dismissal rather than only hiding the row", () => {
    expect(page).toContain("announcementsApi.dismissNotice(id)")
    expect(page).toContain(
      "onDismiss={(dismissId) => dismissNotice.mutate(dismissId)}"
    )
  })

  it("leaves the row standing until the server has confirmed it is gone", () => {
    // A local list of dismissed ids would suppress a notice for the rest of
    // the session on a request that never landed — and a CRITICAL notice is
    // exactly the one ruling E pins so it cannot be missed.
    const mutation = page.slice(
      page.indexOf("const dismissNotice = useMutation("),
      page.indexOf("onSettled: () => void noticesQuery.refetch()")
    )
    expect(mutation).toContain('"That notice could not be dismissed."')
    expect(page).not.toContain("setDismissedNotices")
  })

  it("drops a dismissed notice out of the student's feed", () => {
    expect(page).toContain(".filter((n) => !n.dismissed)")
  })
})
