import { isValidElement, type ReactElement, type ReactNode } from "react"
import { describe, expect, it } from "vitest"

import { HostRoom, offLine } from "@/modules/portal/components/HostRoom"

/**
 * The host's stage is mounted once per class (bundle 55, ITEM 26).
 *
 * The same rule as the student stage, and it bites harder here: the element
 * the SDK attached the CAPTURE to is the lecturer's own camera. Remount it and
 * the capture goes with it — nothing attaches to the new element, so after a
 * reconnect the host watches their own avatar card while wondering whether
 * their students can see them at all.
 *
 * No DOM here (the suite is node-only), so this checks what React itself
 * checks: an element keeps its DOM node across renders exactly when the type
 * and key — or, unkeyed, the position — match at every level from the root.
 * HostRoom holds no hooks, so calling it is rendering it.
 */

const playerRef = { current: null }

type HostRoomProps = Parameters<typeof HostRoom>[0]

function room(over: Partial<HostRoomProps> = {}): ReactElement {
  return HostRoom({
    title: "Data Structures",
    courseCode: "CSC 201",
    hostName: "Folake Adeyemi",
    stage: "live",
    alone: false,
    people: [],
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

type Step = { index: number; type: unknown; key: string | null }

function propsOf(el: ReactElement): Record<string, unknown> {
  return el.props as Record<string, unknown>
}

function childrenOf(el: ReactElement): ReactNode[] {
  const children = propsOf(el).children as ReactNode

  return Array.isArray(children) ? children : [children]
}

/** The element `match` picks out, and the trail React identifies it by. */
function find(
  node: ReactNode,
  match: (el: ReactElement) => boolean,
  trail: Step[] = []
): { el: ReactElement; trail: Step[] } | null {
  if (!isValidElement(node)) return null
  if (match(node)) return { el: node, trail }

  const children = childrenOf(node)

  for (let index = 0; index < children.length; index++) {
    const child = children[index]

    if (!isValidElement(child)) continue

    const found = find(child, match, [
      ...trail,
      { index, type: child.type, key: child.key },
    ])

    if (found !== null) return found
  }

  return null
}

function text(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return `${node}`
  if (Array.isArray(node)) return node.map(text).join("")
  if (!isValidElement(node)) return ""

  return childrenOf(node).map(text).join("")
}

const isContainer = (el: ReactElement) => el.type === "video-player-container"
const isPlayer = (el: ReactElement) => el.type === "video-player"

/** Every state this room can be in, as the props that make it. */
const STATES: Partial<HostRoomProps>[] = [
  { stage: "live", selfVideoOn: true },
  { stage: "live", selfVideoOn: false, cameraOn: true },
  { stage: "live", selfVideoOn: false, cameraOn: false },
  { stage: "live", selfVideoOn: true, alone: true },
  { stage: "lost", selfVideoOn: true },
  { stage: "lost", selfVideoOn: false, cameraOn: true },
  { stage: "ended", selfVideoOn: false },
]

describe("the self-view is mounted once per class", () => {
  it("keeps the player container's identity through every state", () => {
    const first = find(room(STATES[0]), isContainer)

    expect(first).not.toBeNull()

    for (const state of STATES) {
      expect(find(room(state), isContainer)?.trail).toEqual(first?.trail)
    }
  })

  it("keeps it across a reconnect and back (live → lost → live)", () => {
    const live = find(room({ stage: "live" }), isContainer)
    const lost = find(room({ stage: "lost" }), isContainer)
    const back = find(room({ stage: "live" }), isContainer)

    // Present while reconnecting, not merely again afterwards.
    expect(lost).not.toBeNull()
    expect(lost?.trail).toEqual(live?.trail)
    expect(back?.trail).toEqual(live?.trail)
  })

  it("hands the SDK the same player ref whatever the state", () => {
    for (const state of STATES) {
      const player = find(room(state), isPlayer)

      expect(player).not.toBeNull()
      expect(propsOf(player!.el).ref).toBe(playerRef)
    }
  })
})

describe("the stage is toggled with CSS, never a mount", () => {
  it("shows the capture once the SDK has attached it", () => {
    const stage = find(room({ stage: "live", selfVideoOn: true }), isContainer)!

    expect(propsOf(stage.el).style).toMatchObject({ opacity: 1 })
  })

  it("hides it while the camera is still coming up", () => {
    const stage = find(
      room({ stage: "live", selfVideoOn: false, cameraOn: true }),
      isContainer
    )!

    expect(propsOf(stage.el).style).toMatchObject({ opacity: 0 })
  })

  it("hides it over a reconnect, where the last frame is a frozen one", () => {
    const stage = find(room({ stage: "lost", selfVideoOn: true }), isContainer)!

    expect(propsOf(stage.el).style).toMatchObject({ opacity: 0 })
  })
})

describe("the copy the canvas draws (IP:434-503)", () => {
  it("names the class, the course and what the meta promises", () => {
    expect(text(room())).toContain(
      "CSC 201 · LIVE since you arrived · present after 10 min in the room"
    )
  })

  it("drops the course segment with its separator when there is none", () => {
    const meta = text(room({ courseCode: "" }))

    expect(meta).toContain(
      "LIVE since you arrived · present after 10 min in the room"
    )
    expect(meta).not.toContain(
      " · LIVE since you arrived · present after 10 min in the room"
    )
  })

  it("draws the host on their own stage, and their initials on the card", () => {
    expect(text(room())).toContain("You · host")
    expect(text(room({ selfVideoOn: false }))).toContain("FA")
  })

  it("says the camera is off, and that the room can still hear them", () => {
    expect(offLine(false)).toBe(
      "Your camera is off — audio continues to the room"
    )
    expect(offLine(true)).toBe("Connecting your camera…")
    expect(text(room({ cameraOn: false, selfVideoOn: false }))).toContain(
      "Your camera is off — audio continues to the room"
    )
  })

  it("draws “You're first” only on an empty room (Q19)", () => {
    const first =
      "You're first — the class is LIVE and the attendance window opened when you arrived"

    expect(text(room({ alone: true }))).toContain(first)
    expect(text(room({ alone: false }))).not.toContain(first)
  })

  it("states the student-side truth while the connection is gone", () => {
    const lost = text(room({ stage: "lost" }))

    expect(lost).toContain("Connection lost — reconnecting…")
    expect(lost).toContain(
      "Students see “your lecturer hasn't arrived yet” while you're gone — the class stays LIVE and everyone's time up to now is already on the register."
    )

    for (const stage of ["live", "ended"] as const) {
      expect(text(room({ stage }))).not.toContain("Connection lost")
    }
  })

  it("offers the exit that leaves the class running", () => {
    expect(text(room())).toContain(
      "Leave without ending — the class stays LIVE"
    )
  })
})

describe("the pilot withholdings (Q16, Q17)", () => {
  it("draws no RAISED HANDS panel — the same seam as the student's hand", () => {
    for (const state of STATES) {
      const drawn = text(room(state))

      expect(drawn).not.toContain("RAISED HANDS")
      expect(drawn).not.toContain("Grant mic")
    }
  })

  it("keeps the canvas's demo chrome out of the room", () => {
    expect(text(room())).not.toContain("simulate drop")
  })
})
