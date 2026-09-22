import { isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  dismissHostRefusal,
  enterRoom,
  hostRefusalCopy,
  hostRefusalCta,
  HostRefusalCard,
  showHostRefusal,
} from "@/modules/portal/components/HostRefusalPanel"
import { LiveClasses } from "@/modules/portal/components/LiveClasses"

import type { LiveClass } from "@/modules/portal/seed"

/**
 * What a host reads when Enter room does not end in a room (Q19).
 *
 * The three drawn refusals are not three ways of saying "no": each one hands
 * the lecturer a different next thing to do, and getting the status wrong
 * sends them to the wrong one — a lecturer whose institution has no SDK keys
 * told to schedule another class would schedule classes all afternoon and
 * never reach the operator who actually holds the keys. So these pin the
 * mapping, the copy word for word, and which handler each action fires.
 *
 * Node-only, the suite's convention: the card is a pure function, called and
 * walked for its handlers; the panel, the store and the table it sits under
 * are rendered to a string.
 */

const SET_UP_TITLE = "Live classes are not set up for this institution yet."
const ENDED_TITLE = "That class has ended."
const HOST_TITLE = "Only the lecturer holding this class can host it."

const ROWS: LiveClass[] = [
  {
    course: "CSC 201",
    title: "Data Structures",
    when: "Today · 10:00",
    dur: "60m",
    host: "",
    status: "SCHEDULED",
    att: null,
    present: "",
  },
]

function propsOf(el: ReactElement): Record<string, unknown> {
  return el.props as Record<string, unknown>
}

function childrenOf(el: ReactElement): ReactNode[] {
  const children = propsOf(el).children as ReactNode

  return Array.isArray(children) ? children : [children]
}

function text(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return `${node}`
  if (Array.isArray(node)) return node.map(text).join("")
  if (!isValidElement(node)) return ""

  return childrenOf(node).map(text).join("")
}

function all(node: ReactNode, into: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) {
    for (const child of node) all(child, into)

    return into
  }

  if (!isValidElement(node)) return into

  into.push(node)

  for (const child of childrenOf(node)) all(child, into)

  return into
}

/** Every control with this label. */
function controls(tree: ReactElement, label: string): ReactElement[] {
  return all(tree).filter((el) => el.type === "button" && text(el) === label)
}

/** Everything the click queued, before the panel is read back. */
function flush(): Promise<void> {
  return new Promise((done) => {
    setTimeout(done, 0)
  })
}

function press(tree: ReactElement, label: string): void {
  const [control] = controls(tree, label)

  expect(control).toBeDefined()
  ;(propsOf(control as ReactElement).onClick as () => void)()
}

/** The table, with the enter path wired the way the portal page wires it. */
function table(
  over: {
    onEnter?: (index: number) => Promise<{
      status: number | null
      message: string
    } | null>
    onSchedule?: () => void
    onRaiseTicket?: () => void
  } = {}
): ReactElement {
  return LiveClasses({
    classes: ROWS,
    onSchedule: over.onSchedule ?? (() => {}),
    onEnter: over.onEnter ?? (() => Promise.resolve(null)),
    ...(over.onRaiseTicket === undefined
      ? {}
      : { onRaiseTicket: over.onRaiseTicket }),
  })
}

beforeEach(() => {
  // The refusal outlives a render, so it must not outlive a test.
  dismissHostRefusal()
})

describe("which panel a refusal earns (IP:2816-2818)", () => {
  it("answers 503 with the not-set-up panel, word for word", () => {
    expect(
      hostRefusalCopy({
        status: 503,
        message: "Live classes are not set up for this institution yet.",
      })
    ).toEqual({
      title: SET_UP_TITLE,
      body: "The room needs SDK keys your Qverse operator holds — raise a ticket and teaching continues the moment they land. Nothing is wrong with your account or this class.",
      cta: { label: "Raise a ticket", to: "support" },
    })
  })

  it("answers 409 with the ended panel, word for word", () => {
    expect(
      hostRefusalCopy({ status: 409, message: "That class has ended." })
    ).toEqual({
      title: ENDED_TITLE,
      body: "The register is already finalised from everyone's time in the room. Schedule a new class if you need another session — this one can't reopen.",
      cta: { label: "Schedule a class", to: "schedule" },
    })
  })

  it("answers 403 with the not-the-host panel, word for word", () => {
    expect(
      hostRefusalCopy({
        status: 403,
        message: "Only the lecturer holding this class can host it.",
      })
    ).toEqual({
      title: HOST_TITLE,
      body: "You're on the course's teaching team, but this class was scheduled by a colleague — they alone get the host seat. Ask them to enter, or schedule your own session.",
      cta: { label: "Schedule my own", to: "schedule" },
    })
  })

  it("keeps the drawn 403 over the words the backend sends today", () => {
    // A lecturer on the course's teaching team who did not schedule the class
    // currently falls through to the student check and is told "You are not
    // enrolled on that course." — which is both false and unactionable for
    // somebody who teaches it. The drawing is the one that names the rule.
    expect(
      hostRefusalCopy({
        status: 403,
        message: "You are not enrolled on that course.",
      }).title
    ).toBe(HOST_TITLE)
  })

  it("carries the server's own words for a refusal nobody drew", () => {
    // 500s, expired sessions, a network that dropped: real, undrawn, and the
    // panel must not invent an action for one.
    expect(
      hostRefusalCopy({ status: 500, message: "Something went wrong." })
    ).toEqual({ title: "Something went wrong.", body: null, cta: null })

    expect(
      hostRefusalCopy({
        status: null,
        message: "The room could not be opened.",
      })
    ).toEqual({
      title: "The room could not be opened.",
      body: null,
      cta: null,
    })
  })

  it("still says something when the failure carried no words", () => {
    expect(hostRefusalCopy({ status: null, message: "   " }).title).toBe(
      "The room could not be opened."
    )
  })
})

describe("where the one action goes", () => {
  const handlers = () => ({
    onSchedule: vi.fn(),
    onRaiseTicket: vi.fn(),
  })

  it("takes the 503 to Support, not to the schedule modal", () => {
    const act = handlers()
    const go = hostRefusalCta(
      hostRefusalCopy({ status: 503, message: "" }),
      act
    )

    expect(go).not.toBeNull()
    go?.()

    expect(act.onRaiseTicket).toHaveBeenCalledTimes(1)
    expect(act.onSchedule).not.toHaveBeenCalled()
  })

  it("takes both scheduling refusals to the schedule modal", () => {
    for (const status of [409, 403]) {
      const act = handlers()

      hostRefusalCta(hostRefusalCopy({ status, message: "" }), act)?.()

      expect(act.onSchedule).toHaveBeenCalledTimes(1)
      expect(act.onRaiseTicket).not.toHaveBeenCalled()
    }
  })

  it("clears the panel on the way out (IP:2821)", () => {
    showHostRefusal({ status: 409, message: "That class has ended." })
    expect(renderToStaticMarkup(table())).toContain(ENDED_TITLE)

    let underneath = ""

    hostRefusalCta(hostRefusalCopy({ status: 409, message: "" }), {
      // Read from inside the handler: the refusal is already gone when the
      // schedule modal opens over the table, not a render later.
      onSchedule: () => {
        underneath = renderToStaticMarkup(table())
      },
    })?.()

    expect(underneath).not.toContain(ENDED_TITLE)
  })

  it("withholds the ticket door on a surface that cannot open Support", () => {
    expect(
      hostRefusalCta(hostRefusalCopy({ status: 503, message: "" }), {
        onSchedule: () => {},
      })
    ).toBeNull()
  })

  it("offers nothing on a refusal nobody drew", () => {
    expect(
      hostRefusalCta(hostRefusalCopy({ status: 500, message: "Broke." }), {
        onSchedule: () => {},
        onRaiseTicket: () => {},
      })
    ).toBeNull()
  })
})

describe("the panel as drawn (IP:788-797)", () => {
  const copy = hostRefusalCopy({ status: 503, message: "" })

  it("draws the title, the body, the action and Dismiss", () => {
    const card = HostRefusalCard({
      copy,
      onCta: () => {},
      onDismiss: () => {},
    })
    const markup = renderToStaticMarkup(card)

    expect(markup).toContain(SET_UP_TITLE)
    expect(markup).toContain("The room needs SDK keys your Qverse operator")
    expect(controls(card, "Raise a ticket")).toHaveLength(1)
    expect(controls(card, "Dismiss")).toHaveLength(1)
  })

  it("fires the action and the dismissal it was handed", () => {
    const onCta = vi.fn()
    const onDismiss = vi.fn()
    const card = HostRefusalCard({ copy, onCta, onDismiss })

    press(card, "Raise a ticket")
    press(card, "Dismiss")

    expect(onCta).toHaveBeenCalledTimes(1)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it("keeps Dismiss when there is no action to offer", () => {
    // The undrawn refusal: the lecturer still gets to put it away.
    const card = HostRefusalCard({
      copy: hostRefusalCopy({ status: 500, message: "Broke." }),
      onCta: null,
      onDismiss: () => {},
    })

    expect(controls(card, "Dismiss")).toHaveLength(1)
    expect(all(card).filter((el) => el.type === "button")).toHaveLength(1)
    expect(renderToStaticMarkup(card)).toContain("Broke.")
  })
})

describe("the table under which it appears", () => {
  it("draws no panel until a click is refused", () => {
    expect(renderToStaticMarkup(table())).not.toContain("Dismiss")
  })

  it("draws the refused click's panel, by its status", async () => {
    const onEnter = vi.fn(() =>
      Promise.resolve({ status: 409, message: "That class has ended." })
    )

    // The click the row actually makes, through the row's own handler.
    press(table({ onEnter }), "Enter room")
    await flush()

    expect(onEnter).toHaveBeenCalledWith(0)

    const markup = renderToStaticMarkup(table({ onEnter }))

    expect(markup).toContain(ENDED_TITLE)
    expect(markup).toContain("Schedule a class")
    expect(markup).toContain("Dismiss")
  })

  it("takes the panel away when the next attempt opens the room", async () => {
    showHostRefusal({ status: 409, message: "That class has ended." })

    await enterRoom(() => Promise.resolve(null), 0)

    expect(renderToStaticMarkup(table())).not.toContain(ENDED_TITLE)
  })

  it("draws no ticket door when the page never handed it one", async () => {
    // The portal page has to pass `onRaiseTicket` for Support to be
    // reachable; until it does, the 503 still says what happened.
    await enterRoom(() => Promise.resolve({ status: 503, message: "" }), 0)

    const markup = renderToStaticMarkup(table())

    expect(markup).toContain(SET_UP_TITLE)
    expect(markup).not.toContain("Raise a ticket")
    expect(markup).toContain("Dismiss")
  })

  it("draws the ticket door when it did", async () => {
    await enterRoom(() => Promise.resolve({ status: 503, message: "" }), 0)

    expect(renderToStaticMarkup(table({ onRaiseTicket: () => {} }))).toContain(
      "Raise a ticket"
    )
  })

  it("reaches the co-teacher 403 through the drawn chip (IP:785)", () => {
    // mine() filters on s.lecturer_id, so a colleague's class is never a row
    // here and no Enter room click can be refused 403. The chip is the drawn
    // state's only door (README 1227-1228).
    press(table(), "enter · not the host")

    const markup = renderToStaticMarkup(table())

    expect(markup).toContain(HOST_TITLE)
    expect(markup).toContain("Schedule my own")
    expect(markup).toContain("Dismiss")
  })

  it("lifts the 403 chip and no other", () => {
    // 503 and 409 both arrive from a real click, so a chip for them would
    // raise a refusal nothing refused.
    const shown = table()

    expect(controls(shown, "enter · not the host")).toHaveLength(1)
    expect(controls(shown, "enter · not set up")).toHaveLength(0)
    expect(controls(shown, "enter · ended")).toHaveLength(0)
  })
})
