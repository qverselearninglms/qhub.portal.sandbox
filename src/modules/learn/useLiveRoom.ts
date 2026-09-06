"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { RoomStage } from "@/modules/learn/components/LiveRoom"
import { liveApi } from "@/services/liveApi"

/**
 * Being in a live class.
 *
 * The four stages the canvas draws are derived from the SDK's own events
 * rather than simulated, and the mapping is the whole of this file:
 *
 * - `wait`  — joined, but the host is not in the room. The window has not
 *             opened, so nothing is being counted yet.
 * - `live`  — the host is present.
 * - `lost`  — the connection is reconnecting. Time already in the room is
 *             already banked, which is what the copy promises and what the
 *             server's ledger actually does.
 * - `ended` — the session closed.
 *
 * The SDK is loaded dynamically and only in the browser. It is a large,
 * WebAssembly-backed package that touches `window` on import, so a static
 * import would break the server render of every page that can reach here.
 */
export function useLiveRoom() {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [stage, setStage] = useState<RoomStage | null>(null)
  const [minutes, setMinutes] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Also a ref, because the caller checks it in the same tick the promise
  // settles — before React has re-rendered with the new state.
  const errorRef = useRef<string | null>(null)

  // The SDK client, and the identity we joined as. Refs rather than state:
  // nothing renders from them, and putting a client with its own event
  // emitter into state would re-run effects on every reconnect.
  const client = useRef<{
    join: (t: string, k: string, n: string) => Promise<unknown>
    leave: (end?: boolean) => Promise<unknown>
    on: (e: string, cb: (p: never) => void) => void
    off: (e: string, cb: (p: never) => void) => void
    getAllUser: () => { userId: number; userIdentity?: string }[]
  } | null>(null)
  const hostIdentity = useRef<string | null>(null)
  const enteredAt = useRef<number | null>(null)

  /** Minutes in the room, ticking while the host is present. */
  useEffect(() => {
    if (stage !== "live") return

    const tick = setInterval(() => {
      if (enteredAt.current !== null) {
        setMinutes(Math.floor((Date.now() - enteredAt.current) / 60000))
      }
    }, 15000)

    return () => clearInterval(tick)
  }, [stage])

  const leave = useCallback(async () => {
    try {
      await client.current?.leave()
    } catch {
      // Leaving is the one action that must always succeed on this side. The
      // server closes the interval from its own event either way, so a failed
      // teardown must not trap the student in a room they have left.
    }

    client.current = null
    enteredAt.current = null
    setSessionId(null)
    setStage(null)
    setMinutes(0)
  }, [])

  const enter = useCallback(async (id: string) => {
    setError(null)
    errorRef.current = null
    setSessionId(id)

    try {
      const ticket = await liveApi.join(id)
      hostIdentity.current = ticket.hostIdentity

      // Only now. Until the server has admitted us there is no room to be
      // waiting in, and the waiting copy promises a lecturer who is coming.
      setStage("wait")

      // Browser-only, and only once somebody actually enters a room: the
      // package is megabytes and must not sit in the bundle every student
      // downloads to read an announcement.
      const ZoomVideo = (await import("@zoom/videosdk")).default
      const zoom = ZoomVideo.createClient()

      await zoom.init("en-US", "Global", { patchJsMedia: true })
      client.current = zoom as unknown as typeof client.current

      // The name is the server's, from the signed ticket. There is no path by
      // which a student supplies it, which is what "no renaming" means.
      await zoom.join(ticket.topic, ticket.token, ticket.name)
      enteredAt.current = Date.now()

      // Whoever is in the room already decides whether the class has started.
      // A student who arrives first waits; one who arrives late is live
      // immediately.
      const present = zoom.getAllUser()
      setStage(hostPresent(present, hostIdentity.current) ? "live" : "wait")

      zoom.on("user-added", () => {
        if (hostPresent(zoom.getAllUser(), hostIdentity.current)) {
          setStage((s) => (s === "ended" ? s : "live"))
        }
      })

      zoom.on("user-removed", () => {
        if (!hostPresent(zoom.getAllUser(), hostIdentity.current)) {
          // The host leaving is not the class ending — they may drop and come
          // back, and the server's window stays open until the session is
          // actually ended. Back to waiting rather than to ended.
          setStage((s) => (s === "ended" ? s : "wait"))
        }
      })

      zoom.on("connection-change", (payload: { state: string }) => {
        if (payload.state === "Reconnecting") setStage("lost")
        if (payload.state === "Closed") setStage("ended")

        // Reconnecting lands wherever the room actually is, not on live. A
        // student who drops while their lecturer is away and comes back
        // should be waiting again, not watching an empty room labelled LIVE.
        if (payload.state === "Connected") {
          setStage((s) =>
            s === "ended"
              ? s
              : hostPresent(zoom.getAllUser(), hostIdentity.current)
                ? "live"
                : "wait"
          )
        }
      })
    } catch (e) {
      // The room could not be entered. Say so rather than leaving the student
      // in a waiting state that will never resolve — the wait copy promises
      // their lecturer is coming, and that would be a lie.
      const reason =
        e instanceof Error ? e.message : "The room could not be opened."
      errorRef.current = reason
      setError(reason)
      setSessionId(null)
      setStage(null)

      // Q103 promises the student that their lecturer has been told. This is
      // the only thing that makes that sentence true — the failure is
      // invisible from the lecturer's side, who is sitting in a room that
      // works, unable to tell a broken room from an empty class.
      void liveApi.reportUnreachable(id)
    }
  }, [])

  return { sessionId, stage, minutes, error, errorRef, enter, leave }
}

/**
 * Is the lecturer in the room?
 *
 * The host's identity comes from the server, in the same signed answer that
 * admits us — so this is the actual lecturer and not merely somebody else.
 *
 * The fallback only applies if the server could not name them, which happens
 * when the session has no lecturer user resolvable. Then any second
 * participant counts, which is generous in the one direction that matters:
 * showing a student an empty-room message while their lecturer is presenting
 * is worse than the reverse.
 */
function hostPresent(
  users: { userId: number; userIdentity?: string }[],
  host: string | null
): boolean {
  if (host !== null) return users.some((u) => u.userIdentity === host)

  return users.length > 1
}
