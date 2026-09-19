import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The host's video comes back after a reconnect.
 *
 * The SDK attaches a participant's video to an element once; nothing it emits
 * says "that stream went away". A reconnect (lost → live) or a lecturer who
 * drops and comes back (wait → live) turns no camera on, so
 * peer-video-state-change never fires, and unless the room attaches again on
 * the way back into live the stage sits on the avatar card for the rest of the
 * class while the lecturer presents.
 *
 * The suite is node-only with no React renderer (see vitest.config.ts), so the
 * hook runs on the smallest React that honours its contract: state slots by
 * call order, a re-render after a state change, and effects that re-run when
 * their dependencies change, after the render that changed them.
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
  const student = { userId: 1, userIdentity: "student-7" }
  const host = { userId: 2, userIdentity: "host-1", bVideoOn: true }
  const users: { userId: number; userIdentity: string; bVideoOn?: boolean }[] =
    []
  const attachVideo = vi.fn(async (..._args: unknown[]) => undefined)

  return {
    student,
    host,
    users,
    attachVideo,
    handlers,
    emit(event: string, payload: unknown = {}) {
      for (const cb of handlers.get(event) ?? []) cb(payload)
    },
    client: {
      init: async () => undefined,
      join: async () => undefined,
      leave: async () => undefined,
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
      getAllUser: () => users,
      getMediaStream: () => ({
        startAudio: async () => undefined,
        attachVideo,
        detachVideo: async () => undefined,
      }),
    },
  }
})

vi.mock("@zoom/videosdk", () => ({
  default: { createClient: () => zoom.client },
}))

vi.mock("@/services/liveApi", () => ({
  liveApi: {
    join: async () => ({
      topic: "csc201-live",
      token: "signed",
      name: "UNILAG/2023/41207",
      hostIdentity: "host-1",
      hostName: "Folake Adeyemi",
    }),
    reportUnreachable: async () => undefined,
  },
}))

import { useLiveRoom } from "@/modules/learn/useLiveRoom"

const VIDEO_QUALITY_720P = 3

/** Let the SDK's promises, the re-render and its effects all land. */
async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
}

/**
 * A room entered with the lecturer already presenting, with the stage's
 * player element in place — it is mounted from the wait stage on, so it is
 * there before the room first goes live.
 */
async function enterLiveRoom() {
  const room = react.mount(() => useLiveRoom())
  const player = { tagName: "VIDEO-PLAYER" } as unknown as HTMLElement

  room().playerRef.current = player
  await room().enter("session-1")
  await settle()

  return { room, player }
}

beforeEach(() => {
  zoom.handlers.clear()
  zoom.attachVideo.mockClear()
  zoom.users.splice(0, zoom.users.length, zoom.student, zoom.host)
})

let leave: (() => Promise<void>) | null = null

afterEach(async () => {
  // Stops the minutes ticker, which only runs while live.
  await leave?.()
  leave = null
})

describe("attaching the host's video", () => {
  it("attaches once on entering a room whose lecturer is already presenting", async () => {
    const { room, player } = await enterLiveRoom()

    leave = room().leave

    expect(room().stage).toBe("live")
    expect(zoom.attachVideo).toHaveBeenCalledTimes(1)
    expect(zoom.attachVideo).toHaveBeenLastCalledWith(
      zoom.host.userId,
      VIDEO_QUALITY_720P,
      player
    )
    expect(room().hostVideoOn).toBe(true)
  })

  it("attaches again when a reconnect lands back on live", async () => {
    const { room, player } = await enterLiveRoom()

    leave = room().leave

    zoom.emit("connection-change", { state: "Reconnecting" })
    await settle()

    expect(room().stage).toBe("lost")
    expect(zoom.attachVideo).toHaveBeenCalledTimes(1)

    // The camera was on throughout: no peer-video-state-change is coming.
    zoom.emit("connection-change", { state: "Connected" })
    await settle()

    expect(room().stage).toBe("live")
    // Twice over: the Connected branch attaches directly, and the stage
    // effect attaches again once React sees lost → live. Both go through the
    // one-at-a-time chain and each reads the room afresh, so the second is
    // redundant rather than harmful — and it is the first that carries the
    // case below, where React never sees the stage move.
    expect(zoom.attachVideo).toHaveBeenCalledTimes(3)
    // The same element: the stage was never remounted.
    expect(zoom.attachVideo).toHaveBeenLastCalledWith(
      zoom.host.userId,
      VIDEO_QUALITY_720P,
      player
    )
    expect(room().hostVideoOn).toBe(true)
  })

  it("attaches when Reconnecting and Connected land in one render", async () => {
    const { room, player } = await enterLiveRoom()

    leave = room().leave

    // Back to back, with nothing in between: both setStage calls fall into
    // the same render, so the stage goes live → live and never changes value.
    // The effect that watches it does not re-run, which leaves the Connected
    // branch's own attach as the only thing that brings the host back.
    zoom.emit("connection-change", { state: "Reconnecting" })
    zoom.emit("connection-change", { state: "Connected" })
    await settle()

    expect(room().stage).toBe("live")
    expect(zoom.attachVideo).toHaveBeenCalledTimes(2)
    expect(zoom.attachVideo).toHaveBeenLastCalledWith(
      zoom.host.userId,
      VIDEO_QUALITY_720P,
      player
    )
    expect(room().hostVideoOn).toBe(true)
  })

  it("attaches again when the lecturer drops and comes back", async () => {
    const { room, player } = await enterLiveRoom()

    leave = room().leave

    zoom.users.splice(zoom.users.indexOf(zoom.host), 1)
    zoom.emit("user-removed")
    await settle()

    expect(room().stage).toBe("wait")

    // Rejoined with the camera already on, under a new SDK user id.
    const rejoined = { ...zoom.host, userId: 9 }

    zoom.users.push(rejoined)
    zoom.emit("user-added")
    await settle()

    expect(room().stage).toBe("live")
    expect(zoom.attachVideo).toHaveBeenCalledTimes(2)
    expect(zoom.attachVideo).toHaveBeenLastCalledWith(
      rejoined.userId,
      VIDEO_QUALITY_720P,
      player
    )
  })

  it("runs one attach at a time when live and a camera event ask together", async () => {
    const { room } = await enterLiveRoom()

    leave = room().leave

    let inFlight = 0
    let most = 0

    zoom.attachVideo.mockImplementation(async () => {
      inFlight++
      most = Math.max(most, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--

      return undefined
    })

    zoom.emit("connection-change", { state: "Reconnecting" })
    await settle()
    zoom.emit("connection-change", { state: "Connected" })
    zoom.emit("peer-video-state-change")
    await new Promise((r) => setTimeout(r, 40))

    // Four asks — the entry, the Connected branch, the stage effect behind
    // it and the camera event — and never two at once.
    expect(zoom.attachVideo).toHaveBeenCalledTimes(4)
    expect(most).toBe(1)
  })

  it("stops reaching for the client once the student has left", async () => {
    const { room } = await enterLiveRoom()

    await room().leave()
    await settle()

    expect(room().stage).toBeNull()

    // Leaving takes the SDK's listeners off, so a late event reaches nothing
    // at all: the stage of a room the student has left cannot be moved back
    // to live, and nothing attaches through a client that has gone.
    zoom.emit("connection-change", { state: "Connected" })
    zoom.emit("user-added")
    zoom.emit("peer-video-state-change")
    await settle()

    expect(room().stage).toBeNull()
    expect(zoom.attachVideo).toHaveBeenCalledTimes(1)

    // Through afterEach as well, so this case leaves the stage and the
    // minutes ticker exactly as the others do.
    leave = room().leave
  })
})
