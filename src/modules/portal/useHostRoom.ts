"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { VideoPlayer } from "@zoom/videosdk"

import type { HostStage } from "@/modules/portal/components/HostRoom"
import { errorMessage, errorStatus } from "@/lib/api-error"
import { liveApi, type WireLiveParticipant } from "@/services/liveApi"

/**
 * Holding a live class.
 *
 * A fork of the student's `useLiveRoom`, and the differences are the whole of
 * why it is a fork rather than a flag:
 *
 * - There is no waiting stage. The HOST ARRIVING is what marks a class LIVE
 *   (D7a) — the server sets it on join and opens the attendance window in the
 *   same breath — so a host who is in the room is, by definition, in a live
 *   one. `wait` would be a state this side could never honestly draw.
 * - The stage is the host's OWN camera, attached by their own user id.
 * - The microphone is connected but MUTED (`startAudio({ mute: true })`),
 *   where the student connects the speaker only. The host's bar has a real
 *   mic toggle; the pilot student bar has none, and asking a room full of
 *   students for microphone permission would be a privacy cost nothing in
 *   their room could spend.
 * - Who is in the room comes from the SERVER, not from the SDK's participant
 *   list: the minutes beside each name are the presence ledger's, the same
 *   figures the register is finalised from. Two clocks would disagree in
 *   front of the lecturer, and only one of them is evidence.
 *
 * Everything else is the student hook's lesson kept: the SDK is imported
 * dynamically and only in the browser, the player element is held in a ref
 * and attached to rather than remounted, and every listener is taken off
 * again on the way out so an event cannot move the stage of a room that has
 * been left.
 */
export function useHostRoom() {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [stage, setStage] = useState<HostStage | null>(null)

  /**
   * Who is in the room, from the server.
   *
   * Null is "not asked yet", an empty ARRAY is "nobody else is here" — which
   * is what draws "You're first" (Q19). The two are never collapsed into a
   * truthiness test: a host's ticket carries the list and a student's carries
   * null, so `!participants` would draw the empty-room overlay for the one
   * person who is not allowed to see the roster at all.
   */
  const [participants, setParticipants] = useState<
    WireLiveParticipant[] | null
  >(null)

  const [error, setError] = useState<string | null>(null)
  /** The refusal's HTTP status: 503 · 409 · 403 each have a drawn panel. */
  const [status, setStatus] = useState<number | null>(null)
  // Also refs, because the caller checks them in the same tick the promise
  // settles — before React has re-rendered with the new state.
  const errorRef = useRef<string | null>(null)
  const statusRef = useRef<number | null>(null)

  /** What the bar claims, and what the media actually is. */
  const [micOn, setMicOn] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const [selfVideoOn, setSelfVideoOn] = useState(false)

  /**
   * The SDK client. A ref rather than state: nothing renders from it, and
   * putting a client with its own event emitter into state would re-run
   * effects on every reconnect.
   */
  const client = useRef<{
    join: (t: string, k: string, n: string) => Promise<unknown>
    /** `true` ENDS the session for everyone. Host privilege only (D7b). */
    leave: (end?: boolean) => Promise<unknown>
    on: (e: string, cb: (p: never) => void) => void
    off: (e: string, cb: (p: never) => void) => void
    getCurrentUserInfo: () => { userId: number }
    getMediaStream: () => {
      startAudio: (o?: { mute?: boolean }) => Promise<unknown>
      muteAudio: () => Promise<unknown>
      unmuteAudio: () => Promise<unknown>
      startVideo: () => Promise<unknown>
      stopVideo: () => Promise<unknown>
      attachVideo: (
        userId: number,
        quality: number,
        el?: HTMLElement
      ) => Promise<unknown>
      detachVideo: (userId: number, el?: HTMLElement) => Promise<unknown>
    }
  } | null>(null)

  /** The signed-in host's name, from the ticket — the avatar's initials. */
  const hostName = useRef<string>("")

  /** The session being held, readable from callbacks with empty deps. */
  const held = useRef<string | null>(null)

  /**
   * What the host has ASKED for, beside what React has rendered.
   *
   * The toggles are asynchronous and the state they set is not readable in
   * the same tick, so the intent lives in a ref and the state follows it.
   * Nothing writes media calls into a state updater: React may invoke one
   * twice, and a camera started twice is a camera the SDK refuses.
   */
  const mic = useRef(false)
  const camera = useRef(false)
  const audioStarted = useRef(false)

  /**
   * Every listener enter() registered, kept so the teardown can take it off
   * again. The SDK's emitter outlives the room otherwise, and an event that
   * lands after the host has left would still move the stage of a room they
   * are no longer in.
   */
  const listeners = useRef<{ event: string; cb: (payload: never) => void }[]>(
    []
  )

  /**
   * The element the SDK attaches the host's own video to.
   *
   * Held here rather than in state: the SDK keeps the element it attached to,
   * and re-rendering from it would invite the caller to unmount it — which
   * drops the capture instead of hiding it.
   */
  const player = useRef<HTMLElement | null>(null)

  /** Attach the self-view. Set once the SDK has joined, cleared on leaving. */
  const attachSelf = useRef<(() => Promise<void>) | null>(null)

  /**
   * Who is in the room, refreshed from the ledger.
   *
   * The same cadence the student room's own clock uses (15s): this is the
   * only thing that moves the minutes, and a lecturer glancing at the column
   * should not see a number that stopped when the last person arrived.
   *
   * A failed poll keeps the roster it has. An empty list means the room is
   * empty — "You're first" is drawn from it — and a network blip must never
   * be allowed to say that.
   */
  useEffect(() => {
    if (sessionId === null) return
    if (stage !== "live" && stage !== "lost") return

    let watching = true

    const poll = setInterval(() => {
      void liveApi
        .participants(sessionId)
        .then((rows) => {
          if (watching) setParticipants(rows)
        })
        .catch(() => undefined)
    }, ROSTER_POLL_MS)

    return () => {
      watching = false
      clearInterval(poll)
    }
  }, [sessionId, stage])

  /**
   * Put the self-view back every time the room becomes live again.
   *
   * The same lesson as the student stage: a reconnect turns no camera on, so
   * no video event is coming, and without this the host would spend the rest
   * of the class looking at their own avatar card while their students watch
   * a working stream — or, worse, nothing.
   */
  useEffect(() => {
    if (stage === "live" && camera.current) void attachSelf.current?.()
  }, [stage])

  /**
   * Leave the room — and, when `endForAll`, close it behind us.
   *
   * One teardown for both exits, because everything except that flag is the
   * same: unbind first so nothing can move the stage on the way out, stop the
   * camera, then let the SDK go.
   */
  const teardown = useCallback(async (endForAll: boolean) => {
    // Before anything else, and before the awaits below: leaving is
    // asynchronous, and an event that lands during or after the teardown must
    // not be able to move the stage at all.
    for (const { event, cb } of listeners.current) {
      client.current?.off(event, cb)
    }

    listeners.current = []

    if (camera.current) {
      try {
        await client.current?.getMediaStream().stopVideo()
      } catch {
        // A camera that will not stop is the SDK's problem to clean up when
        // the session goes, not a reason to trap the host in the room.
      }
    }

    try {
      await client.current?.leave(endForAll)
    } catch {
      // Leaving is the one action that must always succeed on this side. The
      // server closes the interval from its own event either way, so a failed
      // teardown must not trap the host in a room they have left.
    }

    client.current = null
    attachSelf.current = null
    held.current = null
    mic.current = false
    camera.current = false
    audioStarted.current = false
    setSessionId(null)
    setStage(null)
    setParticipants(null)
    setMicOn(false)
    setCameraOn(false)
    setSelfVideoOn(false)
  }, [])

  /** Leave WITHOUT ending: the class stays LIVE and the window stays open. */
  const leave = useCallback(() => teardown(false), [teardown])

  /**
   * End the class for everyone.
   *
   * The server goes FIRST. It is what finalises the register and moves the
   * row to ENDED, and it is the only step that can fail in a way the host can
   * act on — so when it refuses, nothing has happened yet and the confirm's
   * "Nothing changed — try again." is literally true. Only once it has
   * answered does `leave(true)` disconnect the room (D7b): an ended room
   * holds nobody.
   *
   * Returns whether the class ended, for the confirm that asked.
   */
  const end = useCallback(async (): Promise<boolean> => {
    const id = held.current

    if (id === null) return false

    try {
      await liveApi.end(id)
    } catch {
      return false
    }

    await teardown(true)

    return true
  }, [teardown])

  const enter = useCallback(async (id: string) => {
    setError(null)
    errorRef.current = null
    setStatus(null)
    statusRef.current = null
    setSessionId(id)
    held.current = id

    try {
      const ticket = await liveApi.join(id)
      hostName.current = ticket.hostName ?? ""

      // Who is already here, from the join itself — the overlay belongs to
      // the moment of arrival, and a room that waited for the first poll
      // would draw it late or not at all.
      setParticipants(ticket.participants)

      // Only now, and straight to live: entering IS the host arriving, and
      // the server has just opened the attendance window on the strength of
      // this call (D7a).
      setStage("live")

      // Browser-only, and only once somebody actually enters a room: the
      // package is megabytes and must not sit in the bundle every lecturer
      // downloads to look at a timetable.
      const ZoomVideo = (await import("@zoom/videosdk")).default
      const zoom = ZoomVideo.createClient()

      await zoom.init("en-US", "Global", { patchJsMedia: true })
      client.current = zoom as unknown as typeof client.current
      listeners.current = []

      /**
       * Register a listener and keep it, so the teardown can take it off.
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
      // which a lecturer supplies it, which is what "no renaming" means on
      // this side too.
      await zoom.join(ticket.topic, ticket.token, ticket.name)

      const media = sdk.getMediaStream()

      /**
       * Show the host their own camera.
       *
       * Attach and detach rather than mount and unmount: the container stays
       * in the tree for the whole session and CSS decides whether it is
       * visible. Unmounting it would take the capture with it.
       */
      const attachSelfVideo = async () => {
        if (player.current === null) {
          setSelfVideoOn(false)

          return
        }

        try {
          await media.attachVideo(
            sdk.getCurrentUserInfo().userId,
            VIDEO_QUALITY_720P,
            // The element is authored as <video-player> and the SDK validates
            // it by TAG NAME, not by instance — the class it declares is only
            // upgraded once the SDK registers the element, which happens after
            // this file is compiled.
            player.current as unknown as VideoPlayer
          )
          setSelfVideoOn(true)
        } catch {
          // A camera that will not attach is a camera the stage cannot show,
          // and the off card says so rather than leaving a black rectangle.
          setSelfVideoOn(false)
        }
      }

      // One attach at a time. A reconnect and a camera toggle can ask
      // together, and two attaches racing on one element could let the
      // loser's failure paint the avatar card over a stream that did attach.
      let attaching: Promise<void> = Promise.resolve()
      const showSelfVideo = (): Promise<void> => {
        attaching = attaching
          .then(attachSelfVideo)
          .catch(() => setSelfVideoOn(false))

        return attaching
      }

      attachSelf.current = showSelfVideo

      /**
       * Audio, connected but muted.
       *
       * The host's bar draws "Mic · muted" on arrival, and that is the state
       * the media has to actually be in — a bar that says muted over a live
       * microphone is the one lie a room like this must never tell. The
       * connection is made now, while the entering click is still the
       * browser's most recent gesture, so unmuting later is a toggle rather
       * than a permission prompt in the middle of teaching.
       */
      try {
        await media.startAudio({ mute: true })
        audioStarted.current = true
      } catch {
        // Browsers refuse to start audio without a gesture. The mic toggle is
        // one, and it starts the audio for itself when it finds none.
        audioStarted.current = false
      }

      bind("connection-change", (payload: { state: string }) => {
        if (payload.state === "Reconnecting") setStage("lost")
        if (payload.state === "Closed") setStage("ended")

        if (payload.state === "Connected") {
          setStage((s) => (s === "ended" ? s : "live"))

          // And attach from here, not only from the stage effect above. That
          // effect runs when React SEES the stage change, and a reconnect
          // need not change it: Reconnecting and Connected can land in one
          // render, or Connected can arrive while the stage is already live.
          // Either way the value never moves, the effect does not re-run, and
          // the self-view this room is judged by never comes back.
          if (camera.current) void showSelfVideo()
        }
      })
    } catch (e) {
      // The room could not be opened. Say so, with the status the drawn
      // refusals are chosen by — 503 no keys, 409 already ended, 403 somebody
      // else's class — and close the room rather than leaving the host in one
      // that never became real.
      const reason = errorMessage(e, "The room could not be opened.")
      const code = errorStatus(e)

      errorRef.current = reason
      statusRef.current = code
      setError(reason)
      setStatus(code)
      attachSelf.current = null
      held.current = null
      setSessionId(null)
      setStage(null)
      setParticipants(null)
    }
  }, [])

  /**
   * The microphone, which the host may actually use.
   *
   * Unlike the student's speaker-only room: this is the person teaching. The
   * audio connection is usually already made and muted, so the toggle is
   * mute/unmute; when the browser refused to start audio on entry, the click
   * that reaches here is the gesture it was waiting for.
   */
  const toggleMic = useCallback(() => {
    const media = client.current?.getMediaStream()

    if (media === undefined) return

    const next = !mic.current

    mic.current = next
    setMicOn(next)

    void (async () => {
      try {
        if (!audioStarted.current) {
          await media.startAudio({ mute: true })
          audioStarted.current = true
        }

        await (next ? media.unmuteAudio() : media.muteAudio())
      } catch {
        // Walk back the direction that FAILED, not to a fixed value. An
        // unmute that failed leaves a muted microphone and the bar says
        // muted; a MUTE that failed leaves the microphone LIVE, and a bar
        // that said muted over it would be the one lie this room must never
        // tell. Erring toward "you are still on air" is the safe error.
        mic.current = !next
        setMicOn(!next)
      }
    })()
  }, [])

  /**
   * The camera, which starts OFF.
   *
   * Entering a room must not reach for a lecturer's camera on its own: the
   * room draws "Your camera is off — audio continues to the room" on arrival,
   * and that is the truth until they ask otherwise. While it is coming up the
   * card reads "Connecting your camera…" — the toggle is on, the stage is not
   * yet, and the two states are deliberately separate.
   */
  const toggleCamera = useCallback(() => {
    const media = client.current?.getMediaStream()

    if (media === undefined) return

    const next = !camera.current

    camera.current = next
    setCameraOn(next)

    void (async () => {
      try {
        if (next) {
          await media.startVideo()
          await attachSelf.current?.()

          return
        }

        setSelfVideoOn(false)
        await media.stopVideo()
      } catch {
        // A camera that would not START is off, and the card says so. A
        // camera that would not STOP may still be capturing, and the room
        // must not claim otherwise — so walk back the failed direction
        // rather than dropping to off in both.
        camera.current = !next
        setCameraOn(!next)
        setSelfVideoOn(false)
      }
    })()
  }, [])

  return {
    sessionId,
    stage,
    participants,
    /**
     * Nobody else is in the room (Q19).
     *
     * An empty ARRAY, never a falsy roster: null means the list was not ours
     * to see, and drawing "You're first" over that would be a guess.
     */
    alone: Array.isArray(participants) && participants.length === 0,
    error,
    errorRef,
    /** 503 · 409 · 403 — which drawn refusal the enter path earned. */
    status,
    statusRef,
    micOn,
    cameraOn,
    /** Whether the self-view is actually attached. Drives opacity, never a mount. */
    selfVideoOn,
    hostName: hostName.current,
    enter,
    leave,
    end,
    toggleMic,
    toggleCamera,
    /** Attaches the SDK's player element. Handed to the room, not rendered. */
    playerRef: player,
  }
}

/**
 * How often the roster is re-read.
 *
 * The student room's own clock ticks at the same interval, so the two rooms
 * move at one cadence; and the figures here are whole minutes, which nothing
 * shorter would change.
 */
const ROSTER_POLL_MS = 15000

/**
 * 720p, the SDK's VideoQuality.Video_720P.
 *
 * The numeric value rather than the enum, so the several-megabyte SDK is not
 * pulled into the bundle of every lecturer who never enters a room — the
 * import inside enter() is deliberately dynamic for the same reason.
 */
const VIDEO_QUALITY_720P = 3
