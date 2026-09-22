import { readFileSync } from "node:fs"
import path from "node:path"

import { isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ConfirmBeat } from "@/modules/portal/components/ConfirmBeat"
import {
  END_FAILED,
  endConfirmCopy,
  endedClassNotice,
  enteredRoomNotice,
  HostRoom,
  leftRoomNotice,
} from "@/modules/portal/components/HostRoom"

import type { WireLiveParticipant } from "@/services/liveApi"

/**
 * The half of the host room the lecturer acts through: who is in it, the mic
 * and camera, and the End that disconnects everybody.
 *
 * What these pin is that every number this room prints is the SERVER's. The
 * minutes beside a name are the presence ledger's — the same figures the
 * register is finalised from — and the count in the header, in the column
 * heading and in the confirm all come from one list, so the sentence a
 * lecturer reads before disconnecting a class cannot disagree with the column
 * they read it against. The case the tests care most about is the one where
 * nobody answered: a room that invents a zero there is a room that tells a
 * lecturer an empty class is safe to end.
 *
 * No DOM (the suite is node-only): the tree is rendered to a string for copy,
 * and walked as elements where a handler is the thing under test.
 */

const playerRef = { current: null }

type HostRoomProps = Parameters<typeof HostRoom>[0]

const THREE: WireLiveParticipant[] = [
  { studentId: 41, name: "Adaeze Okafor", minutesInRoom: 12 },
  { studentId: 42, name: "Ibrahim Lawal", minutesInRoom: 11 },
  // Somebody the server could not key to a student. Admission does not allow
  // it, and the row still has to draw rather than collapse the list.
  { studentId: null, name: "Chioma Obi", minutesInRoom: 0 },
]

function room(over: Partial<HostRoomProps> = {}): ReactElement {
  return HostRoom({
    title: "Data Structures",
    courseCode: "CSC 201",
    hostName: "Folake Adeyemi",
    stage: "live",
    alone: false,
    people: THREE,
    micOn: false,
    cameraOn: false,
    selfVideoOn: true,
    onToggleMic: () => {},
    onToggleCamera: () => {},
    onLeave: () => {},
    confirmingEnd: false,
    endFailed: false,
    onEndAsk: () => {},
    onEndCancel: () => {},
    onEndConfirm: () => {},
    playerRef,
    ...over,
  })
}

/** The room as a lecturer would read it, nested components and all. */
function drawn(over: Partial<HostRoomProps> = {}): string {
  return renderToStaticMarkup(room(over))
}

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

/** Every element in the tree, in document order. */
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

/** The one control whose label reads exactly this. */
function control(tree: ReactElement, label: string): ReactElement {
  const found = all(tree).filter(
    (el) => el.type === "button" && text(el) === label
  )

  expect(found).toHaveLength(1)

  return found[0]!
}

function confirm(tree: ReactElement): ReactElement | undefined {
  return all(tree).find((el) => el.type === ConfirmBeat)
}

describe("IN THE ROOM · {n}, with the ledger's minutes (IP:487-495)", () => {
  it("names everyone the server says is in the room, and how long", () => {
    const markup = drawn()

    expect(markup).toContain("IN THE ROOM · 3")

    for (const [name, mins] of [
      ["Adaeze Okafor", "12m"],
      ["Ibrahim Lawal", "11m"],
      ["Chioma Obi", "0m"],
    ]) {
      expect(markup).toContain(name!)
      expect(markup).toContain(mins!)
    }
  })

  it("counts the same room in the header (IP:441-442)", () => {
    expect(drawn()).toContain("3 in the room")
  })

  it("draws a minute the ledger has not reached as 0m, never as blank", () => {
    // The person who walked in this second is in the room, and the column
    // saying so with a zero is the honest half of "present after 10 min".
    expect(drawn({ people: [THREE[2]!] })).toContain("0m")
  })

  it("says zero when the room is empty, because zero is an answer", () => {
    const empty = drawn({ people: [], alone: true })

    expect(empty).toContain("IN THE ROOM · 0")
    expect(empty).toContain("0 in the room")
  })

  it("prints NO count when nobody answered — a null roster is not zero", () => {
    const unknown = drawn({ people: null })

    expect(unknown).toContain("IN THE ROOM")
    expect(unknown).not.toContain("IN THE ROOM ·")
    // The header's count goes with it. "present after 10 min in the room" is
    // the meta and stays, so this pins a COUNTED one.
    expect(unknown).not.toMatch(/\d+ in the room/)
  })

  it("keeps the withheld RAISED HANDS panel out even with a roster", () => {
    const markup = drawn()

    expect(markup).not.toContain("RAISED HANDS")
    expect(markup).not.toContain("Grant mic")
  })
})

describe("the bar draws the media, not the last click (IP:499-500)", () => {
  it("labels the microphone from micOn", () => {
    expect(drawn({ micOn: true })).toContain("Mic · on")
    expect(drawn({ micOn: false })).toContain("Mic · muted")
  })

  it("labels the camera from cameraOn", () => {
    expect(drawn({ cameraOn: true })).toContain("Camera · on")
    expect(drawn({ cameraOn: false })).toContain("Camera · off")
  })

  it("never labels the mic from the camera, or the other way round", () => {
    // The two toggles hold separate state and a failed toggle walks its own
    // direction back; crossing them would put one control's state on the
    // other.
    const camOnly = drawn({ micOn: false, cameraOn: true })

    expect(camOnly).toContain("Mic · muted")
    expect(camOnly).toContain("Camera · on")
  })

  it("hands each toggle its own action", () => {
    const onToggleMic = vi.fn()
    const onToggleCamera = vi.fn()
    const tree = room({ onToggleMic, onToggleCamera })

    const mic = propsOf(control(tree, "Mic · muted")).onClick as () => void
    const cam = propsOf(control(tree, "Camera · off")).onClick as () => void

    mic()
    expect(onToggleMic).toHaveBeenCalledTimes(1)
    expect(onToggleCamera).not.toHaveBeenCalled()

    cam()
    expect(onToggleCamera).toHaveBeenCalledTimes(1)
    expect(onToggleMic).toHaveBeenCalledTimes(1)
  })
})

describe("End class lives here and only here (Q17), behind one beat", () => {
  it("draws End class in the room's header", () => {
    expect(drawn()).toContain("End class")
  })

  it("asks before it disconnects anybody", () => {
    const onEndAsk = vi.fn()
    const onEndConfirm = vi.fn()
    const tree = room({ onEndAsk, onEndConfirm })

    expect(confirm(tree)).toBeUndefined()
    ;(propsOf(control(tree, "End class")).onClick as () => void)()

    expect(onEndAsk).toHaveBeenCalledTimes(1)
    // The click that opens the beat must not be the one that ends the class.
    expect(onEndConfirm).not.toHaveBeenCalled()
  })

  it("names the class and the people in the confirm (IP:2890)", () => {
    const asked = confirm(room({ confirmingEnd: true }))!

    expect(propsOf(asked)).toMatchObject({
      title: "End Data Structures?",
      body: "Everyone is disconnected on the spot — 3 people are in the room. The register is finalised from each person's time inside your window, and the row moves to ENDED. This is not reversible.",
      label: "End class for everyone",
    })
  })

  it("says nothing changed when the server refused (README:1216)", () => {
    expect(
      propsOf(confirm(room({ confirmingEnd: true, endFailed: true }))!)
    ).toMatchObject({ failure: "Nothing changed — try again." })
    expect(END_FAILED).toBe("Nothing changed — try again.")

    // And nothing of the sort while the ask is still just an ask.
    expect(propsOf(confirm(room({ confirmingEnd: true }))!).failure).toBeNull()
  })

  it("keeps the confirm above the room it is about to end", () => {
    // The shared modal shell is z-index 70 and the room is 75, so the confirm
    // is only visible because it renders INSIDE the room's stacking context.
    // Rendered as a sibling it would be painted underneath the class.
    const tree = room({ confirmingEnd: true })
    const inside = all(tree).some((el) => el.type === ConfirmBeat)

    expect(inside).toBe(true)
    expect(propsOf(tree).style).toMatchObject({ zIndex: 75 })
  })
})

describe("the confirm's sentence stays true at every count", () => {
  it("counts one person as a person", () => {
    expect(endConfirmCopy("Data Structures", 1).body).toContain(
      "— 1 person is in the room."
    )
  })

  it("counts the rest as people", () => {
    for (const n of [0, 2, 40]) {
      expect(endConfirmCopy("Data Structures", n).body).toContain(
        `— ${n} people are in the room.`
      )
    }
  })

  it("drops the clause, dash and all, when nobody answered", () => {
    const body = endConfirmCopy("Data Structures", null).body

    expect(body).toBe(
      "Everyone is disconnected on the spot. The register is finalised from each person's time inside your window, and the row moves to ENDED. This is not reversible."
    )
    expect(body).not.toContain("—")
    expect(body).not.toContain("in the room")
  })

  it("keeps the rest of the sentence whatever the count", () => {
    for (const n of [null, 0, 1, 9]) {
      expect(endConfirmCopy("Data Structures", n).body).toContain(
        "The register is finalised from each person's time inside your window, and the row moves to ENDED. This is not reversible."
      )
    }
  })
})

describe("the receipts for the way in and the two ways out (IP:2457, IP:2886, IP:2893)", () => {
  it("says the window is open after arriving", () => {
    expect(enteredRoomNotice("CSC 201")).toBe(
      "CSC 201 — you entered the room · the class is LIVE and the attendance window is open"
    )
  })

  it("says the class is still live after leaving without ending", () => {
    expect(leftRoomNotice("CSC 201")).toBe(
      "CSC 201 — you left the room without ending · the class stays LIVE; students see “your lecturer hasn't arrived yet” until you return"
    )
  })

  it("names who was disconnected when the class ended", () => {
    expect(endedClassNotice("CSC 201", 4)).toBe(
      "CSC 201 — class ended · 4 disconnected · the register is finalised from everyone's time in the room"
    )
  })

  it("drops a count nobody answered, and a course nobody named", () => {
    expect(endedClassNotice("CSC 201", null)).toBe(
      "CSC 201 — class ended · the register is finalised from everyone's time in the room"
    )
    expect(endedClassNotice("", 4)).toBe(
      "class ended · 4 disconnected · the register is finalised from everyone's time in the room"
    )
    expect(leftRoomNotice("")).toBe(
      "you left the room without ending · the class stays LIVE; students see “your lecturer hasn't arrived yet” until you return"
    )
    expect(enteredRoomNotice("")).toBe(
      "you entered the room · the class is LIVE and the attendance window is open"
    )
  })
})

/**
 * The arrival's receipt, scanned in the page rather than rendered.
 *
 * Three receipts exist and only two were posted: leaving and ending each put
 * their line in the bell, while the act that FLIPS the class live and opens
 * the attendance window put nothing there at all. A lecturer who entered by
 * mistake had no record of it. The suite has no JSX runner (vitest.config.ts),
 * so the wiring is read out of the source — the convention is W3-P-1's, as
 * CourseCatalogue.test.ts uses it.
 */
const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the portal page's arrival receipt (IP:2457)", () => {
  const page = code("app/(portal)/portal/page.tsx")

  /** The Live classes `onEnter` handler, up to where the room is rendered. */
  const enterHandler = page.slice(
    page.indexOf("onEnter={async"),
    page.indexOf("<HostRoom")
  )

  it("has an enter handler to read", () => {
    expect(page).toContain("onEnter={async")
    expect(page.indexOf("onEnter={async")).toBeLessThan(
      page.indexOf("<HostRoom")
    )
  })

  it("posts the entered-room receipt when the room opens", () => {
    expect(enterHandler).toMatch(/setBell\([\s\S]*?enteredRoomNotice\(/)
  })

  it("posts it below the refusal return, so a refused host gets no receipt", () => {
    expect(enterHandler).toContain("room.errorRef.current !== null")
    expect(enterHandler.indexOf("room.errorRef.current !== null")).toBeLessThan(
      enterHandler.indexOf("enteredRoomNotice(")
    )
  })
})
