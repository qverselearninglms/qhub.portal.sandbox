import { isValidElement, type ReactElement, type ReactNode } from "react"
import { describe, expect, it } from "vitest"

import { LiveRoom, type RoomStage } from "@/modules/learn/components/LiveRoom"

/**
 * The stage is mounted once per session (bundle 55).
 *
 * The SDK keeps the element it attached the host's video to. Remount that
 * element and the stream goes with it — and nothing attaches to the new one,
 * so after a reconnect the student watches an avatar card over a lecturer
 * whose camera is on. The room used to render the stage only while live, so
 * every live → lost → live did exactly that.
 *
 * No DOM here (the suite is node-only), so this checks what React itself
 * checks: an element keeps its DOM node across renders exactly when the type
 * and key — or, unkeyed, the position — match at every level from the root.
 * LiveRoom holds no hooks, so calling it is rendering it.
 */

const playerRef = { current: null }

function room(stage: RoomStage): ReactElement {
  return LiveRoom({
    title: "Data Structures",
    stage,
    courseCode: "CSC 201",
    matric: "UNILAG/2023/41207",
    presenter: "Folake Adeyemi",
    minutes: 12,
    onLeave: () => {},
    hostVideoOn: true,
    audioBlocked: false,
    onEnableAudio: () => {},
    playerRef,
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
// The one element in the room that carries `inert`: the stage's own wrapper.
const isStage = (el: ReactElement) => typeof propsOf(el).inert === "boolean"

describe("the stage is mounted once per session", () => {
  it("keeps the player container's identity across a reconnect (live → lost → live)", () => {
    const live = find(room("live"), isContainer)
    const lost = find(room("lost"), isContainer)
    const back = find(room("live"), isContainer)

    // Present while reconnecting, not merely again afterwards.
    expect(lost).not.toBeNull()
    expect(lost?.trail).toEqual(live?.trail)
    expect(back?.trail).toEqual(live?.trail)
  })

  it("keeps it across a host drop (live → wait → live) and into the end", () => {
    const live = find(room("live"), isContainer)

    for (const stage of ["wait", "ended"] as const) {
      expect(find(room(stage), isContainer)?.trail).toEqual(live?.trail)
    }
  })

  it("hands the SDK the same player ref whatever the stage", () => {
    for (const stage of ["wait", "live", "lost", "ended"] as const) {
      const player = find(room(stage), isPlayer)

      expect(player).not.toBeNull()
      expect(propsOf(player!.el).ref).toBe(playerRef)
    }
  })
})

describe("the stage is toggled with CSS, never a mount", () => {
  it("shows the stage while live", () => {
    const stage = find(room("live"), isStage)!

    expect(propsOf(stage.el).inert).toBe(false)
    expect(propsOf(stage.el).style).toMatchObject({
      opacity: 1,
      pointerEvents: "auto",
    })
  })

  it("hides it, inert and click-through, while the wait, lost and ended panels show", () => {
    // Hidden, it is absolutely positioned, so it paints OVER those panels
    // rather than under them: inert and pointer-events none are what keep the
    // ended panel's "Back to Live classes" button clickable.
    const panels: Record<Exclude<RoomStage, "live">, string> = {
      wait: "Your lecturer hasn't arrived yet",
      lost: "Connection lost — reconnecting",
      ended: "The class has ended",
    }

    for (const [stage, heading] of Object.entries(panels) as [
      Exclude<RoomStage, "live">,
      string,
    ][]) {
      const tree = room(stage)
      const hidden = find(tree, isStage)!

      expect(propsOf(hidden.el).inert).toBe(true)
      expect(propsOf(hidden.el).style).toMatchObject({
        opacity: 0,
        pointerEvents: "none",
        // Out of the flow, so the panel sits where it always did.
        position: "absolute",
      })
      expect(text(tree)).toContain(heading)
    }
  })

  it("says attendance is being recorded only while live", () => {
    expect(text(room("live"))).toContain("Attendance is being recorded")

    for (const stage of ["wait", "lost", "ended"] as const) {
      expect(text(room(stage))).not.toContain("Attendance is being recorded")
    }
  })
})
