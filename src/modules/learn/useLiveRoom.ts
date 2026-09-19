"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { VideoPlayer } from "@zoom/videosdk"

import type { RoomStage } from "@/modules/learn/components/LiveRoom"
import { errorMessage } from "@/lib/api-error"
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
    getAllUser: () => {
      userId: number
      userIdentity?: string
      bVideoOn?: boolean
    }[]
    getMediaStream: () => {
      startAudio: (o?: { speakerOnly?: boolean }) => Promise<unknown>
      attachVideo: (
        userId: number,
        quality: number,
        el?: HTMLElement
      ) => Promise<unknown>
      detachVideo: (userId: number, el?: HTMLElement) => Promise<unknown>
    }
  } | null>(null)
  const hostIdentity = useRef<string | null>(null)
  const hostName = useRef<string>("")
  const enteredAt = useRef<number | null>(null)

  /**
   * Every listener enter() registered, kept so leave() can take it off again.
   *
   * The SDK's emitter outlives the room otherwise, and an event that lands
   * after the student has left would still move the stage of a room they are
   * no longer in — a closing session turning into a live one on a screen that
   * has already gone back to the list.
   */
  const listeners = useRef<{ event: string; cb: (payload: never) => void }[]>(
    []
  )

  /**
   * The element the SDK attaches the host's video to.
   *
   * Held here rather than in state: the SDK keeps the element it attached to,
   * and re-rendering from it would invite the caller to unmount it — which
   * drops the stream instead of hiding it.
   */
  const player = useRef<HTMLElement | null>(null)

  /**
   * Attach the host's video to the player — set once the SDK has joined, and
   * cleared on leaving, so nothing reaches for a client that has gone.
   */
  const attachHost = useRef<(() => Promise<void>) | null>(null)

  /** Whether the host's camera is up, and whether the browser paused audio. */
  const [hostVideoOn, setHostVideoOn] = useState(false)
  const [audioBlocked, setAudioBlocked] = useState(false)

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

  /**
   * Attach the host's video every time the room becomes live.
   *
   * Not only on peer-video-state-change: that fires when a camera turns on or
   * off, and a reconnect (lost → live) or a host who drops and comes back
   * (wait → live) turns nothing on — the camera was on throughout, so no event
   * is coming, and the stage would sit on the avatar card for the rest of the
   * class. Entering a room whose lecturer is already presenting is the same
   * case, and it comes through here too.
   *
   * Not the only path either: this one runs when React sees the stage change,
   * and a reconnect that lands in a single render never changes it. The
   * connection-change handler attaches for itself on Connected.
   */
  useEffect(() => {
    if (stage === "live") void attachHost.current?.()
  }, [stage])

  const leave = useCallback(async () => {
    // Before anything else, and before the await below: leaving is
    // asynchronous, and an event that lands during or after the teardown must
    // not be able to move the stage at all.
    for (const { event, cb } of listeners.current) {
      client.current?.off(event, cb)
    }

    listeners.current = []

    try {
      await client.current?.leave()
    } catch {
      // Leaving is the one action that must always succeed on this side. The
      // server closes the interval from its own event either way, so a failed
      // teardown must not trap the student in a room they have left.
    }

    client.current = null
    attachHost.current = null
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
      hostName.current = ticket.hostName ?? ""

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
      listeners.current = []

      /**
       * Register a listener and keep it, so leave() can take it off again.
       *
       * Through the loose signature the client ref declares rather than the
       * SDK's own `on`, which is typed per event name and so cannot be called
       * with an event this helper only knows as a string.
       */
      const sdk = zoom as unknown as NonNullable<typeof client.current>
      const bind = (event: string, cb: (payload: never) => void) => {
        sdk.on(event, cb)
        listeners.current.push({ event, cb })
      }

      // The name is the server's, from the signed ticket. There is no path by
      // which a student supplies it, which is what "no renaming" means.
      await zoom.join(ticket.topic, ticket.token, ticket.name)
      enteredAt.current = Date.now()

      const media = zoom.getMediaStream()

      /**
       * Show the host's camera when it is up, and only then.
       *
       * Attach and detach rather than mount and unmount: the container stays
       * in the tree for the whole session and CSS decides whether it is
       * visible. Unmounting it would take the stream with it.
       */
      const attachHostVideo = async () => {
        const host = hostUser(zoom.getAllUser(), hostIdentity.current)

        if (host === null || player.current === null) {
          setHostVideoOn(false)

          return
        }

        try {
          await media.attachVideo(
            host.userId,
            VIDEO_QUALITY_720P,
            // The element is authored as <video-player> and the SDK validates
            // it by TAG NAME, not by instance — the class it declares is only
            // upgraded once the SDK registers the element, which happens after
            // this file is compiled.
            player.current as unknown as VideoPlayer
          )
          setHostVideoOn(true)
        } catch {
          // A camera that will not attach is a camera that is off, as far as
          // this room is concerned — the avatar card says so honestly.
          setHostVideoOn(false)
        }
      }

      // One attach at a time. Entering live and a camera event can ask
      // together — a host who rejoins with the camera already on — and two
      // attaches racing on one element could let the loser's failure paint the
      // avatar card over a stream that did attach. Each one reads the room
      // afresh when its turn comes, so the last to run is the truth.
      let attaching: Promise<void> = Promise.resolve()
      const showHostVideo = (): Promise<void> => {
        attaching = attaching
          .then(attachHostVideo)
          .catch(() => setHostVideoOn(false))

        return attaching
      }

      // Before the stage is decided below: the effect that attaches on every
      // entry to live reads this, and the stage it is about to see may be live
      // already.
      attachHost.current = showHostVideo

      bind("peer-video-state-change", () => void showHostVideo())

      // Whoever is in the room already decides whether the class has started.
      // A student who arrives first waits; one who arrives late is live
      // immediately.
      const present = zoom.getAllUser()
      setStage(hostPresent(present, hostIdentity.current) ? "live" : "wait")

      /**
       * Audio, without asking for a microphone.
       *
       * `speakerOnly` is a privacy control rather than a preference: a plain
       * startAudio() connects the mic and prompts for permission, and a
       * student in this room is audience. The pilot bar offers no mic at
       * all — mic and raise hand stay withheld until the hand/grant backend
       * exists (D20, Q16) — so nothing here may ask for one.
       */
      try {
        await media.startAudio({ speakerOnly: true })
      } catch {
        // Browsers refuse to start audio without a gesture. That is the third
        // stage state, not a failure: the room draws a button and the tap is
        // the documented recovery.
        setAudioBlocked(true)
      }

      bind("auto-play-audio-failed", () => setAudioBlocked(true))

      bind("user-added", () => {
        if (hostPresent(zoom.getAllUser(), hostIdentity.current)) {
          setStage((s) => (s === "ended" ? s : "live"))
        }
      })

      bind("user-removed", () => {
        if (!hostPresent(zoom.getAllUser(), hostIdentity.current)) {
          // The host leaving is not the class ending — they may drop and come
          // back, and the server's window stays open until the session is
          // actually ended. Back to waiting rather than to ended.
          setStage((s) => (s === "ended" ? s : "wait"))
        }
      })

      bind("connection-change", (payload: { state: string }) => {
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

          // And attach from here, not only from the stage effect above. That
          // effect runs when React SEES the stage change, and a reconnect need
          // not change it: Reconnecting and Connected can land in one render,
          // or Connected can arrive while the stage is already live. Either
          // way the value never moves, the effect does not re-run, and the
          // stream this whole file exists to restore never comes back.
          //
          // Attaching when nothing changed is safe — it goes through the same
          // one-at-a-time chain, the SDK reuses the player it already made,
          // and with no host in the room it just sets hostVideoOn false.
          void showHostVideo()
        }
      })
    } catch (e) {
      // The room could not be entered. Say so rather than leaving the student
      // in a waiting state that will never resolve — the wait copy promises
      // their lecturer is coming, and that would be a lie.
      const reason = errorMessage(e, "The room could not be opened.")
      errorRef.current = reason
      setError(reason)
      attachHost.current = null
      setSessionId(null)
      setStage(null)

      // Q103 promises the student that their lecturer has been told. This is
      // the only thing that makes that sentence true — the failure is
      // invisible from the lecturer's side, who is sitting in a room that
      // works, unable to tell a broken room from an empty class.
      void liveApi.reportUnreachable(id)
    }
  }, [])

  return {
    sessionId,
    stage,
    minutes,
    error,
    errorRef,
    enter,
    leave,
    hostVideoOn,
    audioBlocked,
    hostName: hostName.current,
    /** Attaches the SDK's player element. Handed to the room, not rendered. */
    playerRef: player,
    /**
     * Start audio FROM the click.
     *
     * Inside the handler, not scheduled by it: starting audio outside a user
     * gesture is what the browser blocked in the first place, and Safari in
     * particular only accepts the call synchronously within the gesture.
     */
    enableAudio: () => {
      const media = client.current?.getMediaStream()

      if (media === undefined) return

      void media
        .startAudio({ speakerOnly: true })
        .then(() => setAudioBlocked(false))
        .catch(() => setAudioBlocked(true))
    },
  }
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
/**
 * 720p, the SDK's VideoQuality.Video_720P.
 *
 * The numeric value rather than the enum, so the several-megabyte SDK is not
 * pulled into the bundle of every student who never enters a room — the import
 * inside enter() is deliberately dynamic for the same reason.
 */
const VIDEO_QUALITY_720P = 3

/**
 * The host, by exact identity — and only when their camera is actually on.
 *
 * Deliberately NOT hostPresent's fallback. That one is generous on purpose:
 * when the server could not name a host, any second participant counts,
 * because showing "waiting for your lecturer" over a live class is the worse
 * error. Attaching video has the opposite asymmetry — guessing wrong puts
 * ANOTHER STUDENT'S CAMERA on the stage as the lecturer, so this matches
 * exactly or gives up.
 */
function hostUser(
  users: { userId: number; userIdentity?: string; bVideoOn?: boolean }[],
  host: string | null
): { userId: number } | null {
  if (host === null) return null

  return (
    users.find((u) => u.userIdentity === host && u.bVideoOn === true) ?? null
  )
}

function hostPresent(
  users: { userId: number; userIdentity?: string }[],
  host: string | null
): boolean {
  if (host !== null) return users.some((u) => u.userIdentity === host)

  return users.length > 1
}
