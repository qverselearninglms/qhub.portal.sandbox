import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Holding a class: what the hook actually does to the room.
 *
 * The four things this suite exists to hold down are the four that are
 * expensive to get wrong in front of a lecture theatre:
 *
 * - entering joins as the HOST and connects the microphone MUTED, because the
 *   bar draws "Mic · muted" from the first frame and a bar that says muted
 *   over a live microphone is the one lie this room must never tell;
 * - "You're first" comes from an empty ROSTER ARRAY, never a missing one;
 * - the camera starts OFF and the stage waits for the attach;
 * - End goes to the SERVER first, so that when it refuses, nothing has
 *   happened and "Nothing changed — try again." is literally true.
 *
 * The suite is node-only with no React renderer (see vitest.config.ts), so the
 * hook runs on the smallest React that honours its contract: state slots by
 * call order, a re-render after a state change, and effects that re-run when
 * their dependencies change, after the render that changed them. The shim is
 * the student room's (src/modules/learn/useLiveRoom.test.ts), kept beside the
 * hook it drives.
 */

const react = vi.hoisted(() => {
  let slots: unknown[] = []
  let cursor = 0
  let hook: (() => unknown) | null = null
  let result: unknown = null
  let effects: (() => void)[] = []
  let scheduled = false

  const changed = (a?: unknown[], b?: unknown[]) =>
    a === undefined ||
    b === undefined ||
    a.length !== b.length ||
    a.some((v, i) => !Object.is(v, b[i]))

  function render() {
    cursor = 0
    effects = []
    result = hook?.()

    const run = effects

    effects = []
    for (const effect of run) effect()
  }

  function schedule() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      render()
    })
  }

  return {
    mount<T>(fn: () => T): () => T {
      slots = []
      hook = fn
      render()

      return () => result as T
    },
    useState<T>(initial: T) {
      const i = cursor++

      if (!(i in slots)) slots[i] = initial

      const set = (next: T | ((prev: T) => T)) => {
        const value =
          typeof next === "function"
            ? (next as (prev: T) => T)(slots[i] as T)
            : next

        if (Object.is(value, slots[i])) return
        slots[i] = value
        schedule()
      }

      return [slots[i] as T, set] as const
    },
    useRef<T>(initial: T) {
      const i = cursor++

      if (!(i in slots)) slots[i] = { current: initial }

      return slots[i] as { current: T }
    },
    useCallback<T>(fn: T, deps: unknown[]) {
      const i = cursor++
      const prev = slots[i] as { fn: T; deps: unknown[] } | undefined

      if (prev !== undefined && !changed(prev.deps, deps)) return prev.fn
      slots[i] = { fn, deps }

      return fn
    },
    useEffect(fn: () => void | (() => void), deps?: unknown[]) {
      const i = cursor++
      const prev = slots[i] as
        | { deps?: unknown[]; cleanup: void | (() => void) }
        | undefined

      if (prev !== undefined && !changed(prev.deps, deps)) return

      effects.push(() => {
        prev?.cleanup?.()
        slots[i] = { deps, cleanup: fn() }
      })
    },
  }
})

vi.mock("react", () => ({
  useState: react.useState,
  useRef: react.useRef,
  useCallback: react.useCallback,
  useEffect: react.useEffect,
}))

/** A Zoom client whose room this test decides, and whose events it emits. */
const zoom = vi.hoisted(() => {
  const handlers = new Map<string, ((payload: unknown) => void)[]>()
  const media = {
    startAudio: vi.fn(async (_o?: { mute?: boolean }) => undefined),
    muteAudio: vi.fn(async () => undefined),
    unmuteAudio: vi.fn(async () => undefined),
    startVideo: vi.fn(async () => undefined),
    stopVideo: vi.fn(async () => undefined),
    attachVideo: vi.fn(async (..._args: unknown[]) => undefined),
    detachVideo: vi.fn(async (..._args: unknown[]) => undefined),
  }
  const join = vi.fn(async (..._args: unknown[]) => undefined)
  const leave = vi.fn(async (_end?: boolean) => undefined)

  return {
    media,
    join,
    leave,
    handlers,
    emit(event: string, payload: unknown = {}) {
      for (const cb of handlers.get(event) ?? []) cb(payload)
    },
    client: {
      init: async () => undefined,
      join,
      leave,
      on(event: string, cb: (payload: unknown) => void) {
        handlers.set(event, [...(handlers.get(event) ?? []), cb])
      },
      // Really removes it, as the SDK's does. A fake that kept the handler
      // would let the after-leave case pass whether or not the room unbinds.
      off(event: string, cb: (payload: unknown) => void) {
        handlers.set(
          event,
          (handlers.get(event) ?? []).filter((h) => h !== cb)
        )
      },
      getCurrentUserInfo: () => ({ userId: 9 }),
      getMediaStream: () => media,
    },
  }
})

vi.mock("@zoom/videosdk", () => ({
  default: { createClient: () => zoom.client },
}))

/** The server: the ticket it mints, the roster it keeps, the end it takes. */
const api = vi.hoisted(() => {
  const ROSTER = [
    { studentId: 41, name: "Adaeze Okafor", minutesInRoom: 12 },
    { studentId: 42, name: "Ibrahim Lawal", minutesInRoom: 11 },
  ]

  return {
    ROSTER,
    join: vi.fn(async (_id: string) => ({
      topic: "csc201-live",
      token: "signed",
      identity: "lecturer-3",
      name: "Folake Adeyemi",
      expiresAt: 0,
      roleType: 1 as const,
      hostIdentity: "lecturer-3",
      hostName: "Folake Adeyemi",
      participants: ROSTER as
        | { studentId: number | null; name: string; minutesInRoom: number }[]
        | null,
    })),
    participants: vi.fn(async (_id: string) => ROSTER),
    end: vi.fn(async (_id: string) => ({
      data: { id: "session-1", status: "ENDED" },
    })),
  }
})

vi.mock("@/services/liveApi", () => ({
  liveApi: {
    join: api.join,
    participants: api.participants,
    end: api.end,
  },
}))

import { useHostRoom } from "@/modules/portal/useHostRoom"

const VIDEO_QUALITY_720P = 3

/** Let the SDK's promises, the re-render and its effects all land. */
async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
}

const player = { tagName: "VIDEO-PLAYER" } as unknown as HTMLElement

/** A room entered the way the "Enter room" control enters it. */
async function enterRoom() {
  const room = react.mount(() => useHostRoom())

  room().playerRef.current = player
  await room().enter("session-1")
  await settle()

  return room
}

let held: (() => Promise<void>) | null = null

beforeEach(() => {
  zoom.handlers.clear()
  for (const fn of Object.values(zoom.media)) fn.mockClear()
  zoom.join.mockClear()
  zoom.leave.mockClear()
  api.join.mockClear()
  api.participants.mockClear()
  api.end.mockClear()
})

afterEach(async () => {
  // Stops the roster poll, which only runs while the room is open.
  await held?.()
  held = null
})

describe("entering and leaving", () => {
  it("joins with the host's own ticket and opens the room LIVE", async () => {
    const room = await enterRoom()

    held = room().leave

    expect(api.join).toHaveBeenCalledWith("session-1")
    expect(zoom.join).toHaveBeenCalledWith(
      "csc201-live",
      "signed",
      "Folake Adeyemi"
    )
    // No waiting stage on this side: the host arriving IS the class starting.
    expect(room().stage).toBe("live")
    expect(room().sessionId).toBe("session-1")
    expect(room().hostName).toBe("Folake Adeyemi")
  })

  it("connects the microphone MUTED, as the bar claims", async () => {
    const room = await enterRoom()

    held = room().leave

    expect(zoom.media.startAudio).toHaveBeenCalledWith({ mute: true })
    expect(room().micOn).toBe(false)
  })

  it("seeds who is in the room from the join itself", async () => {
    const room = await enterRoom()

    held = room().leave

    expect(room().participants).toEqual(api.ROSTER)
    expect(room().alone).toBe(false)
  })

  it("leaves WITHOUT ending, and stops listening on the way out", async () => {
    const room = await enterRoom()

    await room().leave()
    await settle()

    // false, not true: the class stays LIVE and the window stays open.
    expect(zoom.leave).toHaveBeenCalledWith(false)
    expect(room().stage).toBeNull()
    expect(room().sessionId).toBeNull()
    expect(room().participants).toBeNull()

    // An event that lands after the exit must not move a room nobody is in.
    zoom.emit("connection-change", { state: "Reconnecting" })
    await settle()

    expect(room().stage).toBeNull()
  })
})

describe("“You're first” is an empty roster, never a missing one (Q19)", () => {
  it("is true when the server lists nobody else", async () => {
    api.join.mockResolvedValueOnce({
      topic: "csc201-live",
      token: "signed",
      identity: "lecturer-3",
      name: "Folake Adeyemi",
      expiresAt: 0,
      roleType: 1 as const,
      hostIdentity: "lecturer-3",
      hostName: "Folake Adeyemi",
      participants: [],
    })

    const room = await enterRoom()

    held = room().leave

    expect(room().alone).toBe(true)
  })

  it("is false when the list was not ours to see", async () => {
    // Null is what a NON-host ticket carries. Drawing "the room is empty" over
    // "this is not yours to see" would be a guess about the server's state.
    api.join.mockResolvedValueOnce({
      topic: "csc201-live",
      token: "signed",
      identity: "lecturer-3",
      name: "Folake Adeyemi",
      expiresAt: 0,
      roleType: 1 as const,
      hostIdentity: "lecturer-3",
      hostName: "Folake Adeyemi",
      participants: null,
    })

    const room = await enterRoom()

    held = room().leave

    expect(room().participants).toBeNull()
    expect(room().alone).toBe(false)
  })
})

describe("the camera", () => {
  it("starts off — entering reaches for no lecturer's camera", async () => {
    const room = await enterRoom()

    held = room().leave

    expect(zoom.media.startVideo).not.toHaveBeenCalled()
    expect(room().cameraOn).toBe(false)
    expect(room().selfVideoOn).toBe(false)
  })

  it("attaches the host's own capture to the stage when asked", async () => {
    const room = await enterRoom()

    held = room().leave

    room().toggleCamera()
    await settle()

    expect(zoom.media.startVideo).toHaveBeenCalledTimes(1)
    expect(zoom.media.attachVideo).toHaveBeenLastCalledWith(
      9,
      VIDEO_QUALITY_720P,
      player
    )
    expect(room().cameraOn).toBe(true)
    expect(room().selfVideoOn).toBe(true)
  })

  it("turns off without taking the player element with it", async () => {
    const room = await enterRoom()

    held = room().leave

    room().toggleCamera()
    await settle()
    room().toggleCamera()
    await settle()

    expect(zoom.media.stopVideo).toHaveBeenCalledTimes(1)
    expect(room().cameraOn).toBe(false)
    expect(room().selfVideoOn).toBe(false)
  })

  it("stays ON when the camera would not stop — the capture may still run", async () => {
    zoom.media.stopVideo.mockRejectedValueOnce(new Error("session error"))

    const room = await enterRoom()

    held = room().leave

    room().toggleCamera()
    await settle()
    room().toggleCamera()
    await settle()

    // stopVideo rejected, so the lecturer may still be on camera. Drawing
    // "Your camera is off — audio continues to the room" over a running
    // capture would promise a privacy the room did not deliver.
    expect(room().cameraOn).toBe(true)
  })

  it("puts the capture back when a reconnect lands on live", async () => {
    const room = await enterRoom()

    held = room().leave

    room().toggleCamera()
    await settle()
    zoom.media.attachVideo.mockClear()

    zoom.emit("connection-change", { state: "Reconnecting" })
    await settle()

    expect(room().stage).toBe("lost")

    zoom.emit("connection-change", { state: "Connected" })
    await settle()

    expect(room().stage).toBe("live")
    // Nothing turned a camera on, so no video event is coming — without this
    // the host would present to their own avatar card for the rest of the
    // class.
    expect(zoom.media.attachVideo).toHaveBeenCalledWith(
      9,
      VIDEO_QUALITY_720P,
      player
    )
  })
})

describe("the microphone toggle", () => {
  it("unmutes and mutes the connection it already has", async () => {
    const room = await enterRoom()

    held = room().leave

    room().toggleMic()
    await settle()

    expect(zoom.media.unmuteAudio).toHaveBeenCalledTimes(1)
    expect(room().micOn).toBe(true)

    room().toggleMic()
    await settle()

    expect(zoom.media.muteAudio).toHaveBeenCalledTimes(1)
    expect(room().micOn).toBe(false)
  })

  it("is the gesture that starts audio the browser refused on entry", async () => {
    zoom.media.startAudio.mockRejectedValueOnce(new Error("gesture required"))

    const room = await enterRoom()

    held = room().leave

    zoom.media.startAudio.mockClear()
    room().toggleMic()
    await settle()

    expect(zoom.media.startAudio).toHaveBeenCalledWith({ mute: true })
    expect(zoom.media.unmuteAudio).toHaveBeenCalledTimes(1)
    expect(room().micOn).toBe(true)
  })

  it("stays ON when the mute failed — the microphone is still live", async () => {
    zoom.media.muteAudio.mockRejectedValueOnce(new Error("session error"))

    const room = await enterRoom()

    held = room().leave

    room().toggleMic()
    await settle()

    expect(room().micOn).toBe(true)

    room().toggleMic()
    await settle()

    // muteAudio rejected, so the microphone is still transmitting. A bar
    // that said "muted" here is the one lie this room must never tell.
    expect(zoom.media.muteAudio).toHaveBeenCalledTimes(1)
    expect(room().micOn).toBe(true)
  })
})

describe("ending the class", () => {
  it("finalises the register FIRST, then disconnects the room", async () => {
    const room = await enterRoom()

    const ended = await room().end()
    await settle()

    expect(ended).toBe(true)
    expect(api.end).toHaveBeenCalledWith("session-1")
    // true: an ended room holds nobody (D7b).
    expect(zoom.leave).toHaveBeenCalledWith(true)
    expect(room().stage).toBeNull()
  })

  it("changes nothing when the server refuses", async () => {
    const room = await enterRoom()

    held = room().leave

    api.end.mockRejectedValueOnce(new Error("Conflict"))

    const ended = await room().end()
    await settle()

    expect(ended).toBe(false)
    // Nobody is disconnected and the room is still open — which is what makes
    // the confirm's "Nothing changed — try again." true rather than hopeful.
    expect(zoom.leave).not.toHaveBeenCalled()
    expect(room().stage).toBe("live")
  })
})

describe("a room that would not open", () => {
  it("closes the room and keeps the refusal's words and status", async () => {
    api.join.mockRejectedValueOnce({
      message: "Forbidden",
      status: 403,
      data: { message: "Only the lecturer holding this class can host it." },
    })

    const room = react.mount(() => useHostRoom())

    await room().enter("session-1")
    await settle()

    expect(room().stage).toBeNull()
    expect(room().sessionId).toBeNull()
    expect(room().error).toBe(
      "Only the lecturer holding this class can host it."
    )
    // The status the drawn panels are chosen by: 503 · 409 · 403.
    expect(room().status).toBe(403)
    expect(room().errorRef.current).toBe(
      "Only the lecturer holding this class can host it."
    )
    expect(room().statusRef.current).toBe(403)
  })
})

describe("the roster poll", () => {
  it("re-reads the minutes from the ledger while the room is open", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })

    try {
      const room = await enterRoom()

      held = room().leave

      api.participants.mockResolvedValueOnce([
        { studentId: 41, name: "Adaeze Okafor", minutesInRoom: 13 },
      ])

      vi.advanceTimersByTime(15000)
      await settle()

      expect(api.participants).toHaveBeenCalledWith("session-1")
      // The figure is the server's, rendered as it comes — this side never
      // counts minutes of its own.
      expect(room().participants).toEqual([
        { studentId: 41, name: "Adaeze Okafor", minutesInRoom: 13 },
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps the roster it has when a poll fails", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })

    try {
      const room = await enterRoom()

      held = room().leave

      api.participants.mockRejectedValueOnce(new Error("Network Error"))

      vi.advanceTimersByTime(15000)
      await settle()

      // A blip must never be allowed to say the room emptied — "You're first"
      // is drawn from exactly this value.
      expect(room().participants).toEqual(api.ROSTER)
      expect(room().alone).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
