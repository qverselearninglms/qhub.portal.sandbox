"use client"

import { useEffect, useRef, useState } from "react"

import { Modal } from "@/modules/portal/components/Modal"
import { formatSize, toMediaItem } from "@/modules/portal/data/media"
import type { MediaItem } from "@/modules/portal/seed"
import {
  createStallWatch,
  overLimitBody,
  STALLED_BODY,
  type StallWatch,
} from "@/modules/platform-media/components/UploadMediaDialog"
import { UPLOAD_CEILING_BYTES } from "@/modules/platform-media/services/media.service"
import type { MediaLevel } from "@/modules/platform-media/types"
import {
  institutionMediaApi,
  uploadRefusedAsTooLarge,
} from "@/services/institutionMediaApi"

/**
 * Uploading media, lifted from the bundle 25 canvas.
 *
 * The course is chosen, never the audience: targeting follows the course's own
 * level, which is what stops a 200L recording being published to 100L by a
 * slip of a dropdown. The modal says so rather than leaving it implicit.
 *
 * The file pick and the progress bar are real now. The canvas simulated both —
 * a picked file whose size was `Math.random()` and a bar run by a timer, which
 * reached 100% with nothing uploaded — and POST /institution/media has existed
 * behind them for some time. The bar is the request's own progress, reported
 * by the transport as bytes leave.
 *
 * Two states the portal canvas does not draw come in verbatim from the
 * console's dialog, which is where D16 drew them (MI:1839-1850, README
 * 1305-1310): OVER-LIMIT for a body over the 32 MB request ceiling, and
 * STALLED for thirty seconds with nothing moving. Their copy is imported
 * rather than retyped, so the two upload surfaces cannot drift apart.
 */

/**
 * A course this upload may be targeted at.
 *
 * More than the catalogue row the chips print, because an upload needs two
 * things the row has thrown away: the course's own id (what the API resolves
 * `courseId` to, and what puts a course label on the shelf row) and the
 * platform level key behind "200L" (what the API stores as the target).
 */
export type UploadCourse = {
  id: number
  code: string
  /** The level it reaches, as the catalogue row reads it — "200L". */
  level: string
  /**
   * The platform level key behind that level, or null when the vocabulary has
   * no word for it. Null is not sendable: `levels` is mandatory server-side
   * because an item with no level reaches every student in the school.
   */
  levelKey: MediaLevel | null
}

/** What the dialog is showing — the form, or the card that replaces it. */
export type UploadPhase = "form" | "busy" | "over" | "stall"

/**
 * The file types the shelf accepts, which is the API's own extension list
 * (MediaLibraryService), so the picker never offers a file the upload would
 * refuse. The hint above it says the same three families in the canvas's own
 * words.
 */
const ACCEPT = ".mp4,.mov,.webm,.m4v,.mp3,.m4a,.wav,.aac,.pdf"

/**
 * The one line an estate with nowhere to put a file gives, in the ruling's own
 * characters (bundle 67 ruling 27, README:1515-1518: "both upload dialogs =
 * withheld buttons with that reason as caption").
 *
 * Written out here rather than imported from the console's dialog, which
 * declares the same sentence for its own surfaces: a portal component reaching
 * into platform-media for a string would tie this surface to a console module
 * for nothing more than twenty-nine characters. Both halves' tests pin the
 * same characters against the ruling instead.
 */
export const NO_OBJECT_STORAGE = "no object storage provisioned"

/**
 * Whether this upload is withheld because the estate has no object storage.
 *
 * `undefined` — an API that has not sent the flag — is not a configured off:
 * the control stays armed and behaves exactly as it does today, rather than
 * withholding an upload that works. Only an explicit false withholds, which is
 * the same reading every console surface takes of the same flag.
 */
export function uploadWithheld(
  mediaStorageConfigured: boolean | undefined
): boolean {
  return mediaStorageConfigured === false
}

export function UploadMedia({
  courses,
  isAdmin,
  by,
  onClose,
  onUploaded,
  onRefused,
  mediaStorageConfigured,
}: {
  /** An admin can publish to any course; a lecturer only to their own. */
  courses: UploadCourse[]
  isAdmin: boolean
  /**
   * Who the shelf credits a lecturer's upload to — the signed-in person.
   *
   * It was "Dr. F. Adeyemi", the canvas's demo lecturer, so every upload in
   * the estate was credited to one name nobody here is. Empty where the
   * record carries no name, which is the mapper's own rule for a missing
   * tutor (data/media.ts): a shelf row with no credit rather than an invented
   * one. An admin's upload is the registry's, not a person's.
   */
  by: string
  onClose: () => void
  onUploaded: (item: MediaItem, notice: string) => void
  /**
   * A refusal that is not the over-limit card — said where the page says its
   * other refusals.
   *
   * Over-limit has a card of its own (D16). Everything else does not: a 503
   * with no object storage behind the estate, a 422 for a file type the shelf
   * does not take or a course outside this school's catalogue, a 403. Without
   * this the form simply came back and said nothing, and with storage off —
   * which the service's own docblock calls a supported launch state — that
   * silence was every upload.
   *
   * Ruling 27 (README:1515-1518) now withholds the control up front for a
   * storage-off estate, which is where D-42 left the portal with nothing but
   * this path. It does not replace this one: the flag arrives with the page
   * and can be stale, and a 503 that lands anyway still has to be said.
   */
  onRefused?: (error: unknown) => void
  /**
   * Whether the estate has object storage configured, as the API reports it.
   *
   * False withholds the control before anything is sent (ruling 27,
   * README:1515-1518): the member is told now rather than after choosing a
   * file, watching it cross the wire and being handed a 503 at the end of it.
   * Undefined leaves the control exactly as it is today.
   *
   * Nothing supplies it yet, which is why undefined has to mean armed. The
   * flag is served by exactly one response today — the platform console's
   * nav-counts (PlatformNavCountsController.php:147) — and the shelf this
   * surface reads, InstitutionMediaController::index, returns `data` alone.
   * The portal's own caller, app/(portal)/portal/page.tsx, does not pass it
   * either. Two edits make this state reachable: the institution shelf
   * carries `storageConfigured` (the service method it needs is already
   * there, MediaLibraryService.php:332, and the controller already calls it),
   * and the page passes it down here. Until both land, ruling 27's portal
   * half is built but never drawn.
   */
  mediaStorageConfigured?: boolean
}) {
  const [phase, setPhase] = useState<UploadPhase>("form")
  const [title, setTitle] = useState("")
  const [code, setCode] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [pct, setPct] = useState(0)

  const course = courses.find((c) => c.code === code) ?? null

  /**
   * Nowhere to put the file, known before the file is chosen (ruling 27).
   *
   * The refusal was only ever available after the attempt: the member picked a
   * file, waited for it, and was told no by a 503 coming back through
   * `onRefused`. The flag says the same thing up front, so the control is
   * drawn unarmed with the reason under it instead.
   */
  const withheld = uploadWithheld(mediaStorageConfigured)

  /**
   * A course with no level key cannot be uploaded to.
   *
   * `levels` is mandatory server-side, and the only level this modal can send
   * is the one the chosen course carries — the whole point of picking a course
   * rather than an audience. Sending the upload anyway to be refused would
   * spend the file's bandwidth on a known answer.
   */
  const ready =
    !withheld &&
    title.trim() !== "" &&
    course !== null &&
    course.levelKey !== null &&
    file !== null

  const watch = useRef<StallWatch | null>(null)

  /**
   * Which attempt owns the screen. A retry sent while the first request is
   * still out there means two are in flight, and the abandoned one's reply —
   * whenever it comes — must not move a dialog that has moved on.
   */
  const attempt = useRef(0)

  // A thirty-second timer outliving the modal would wake up to set state on
  // something that is gone.
  useEffect(() => () => watch.current?.stop(), [])

  /**
   * Send it, and watch the request rather than a clock.
   *
   * The size is checked here first because the ceiling is the request's, not
   * the encoder's: a body over it is refused by the web server before PHP is
   * reached, so uploading 40 MB to be told so is bandwidth spent on a known
   * answer. The refusal branch below is the same refusal arriving from a
   * server whose ceiling turns out to be lower than ours.
   *
   * Retry after a stall re-sends from here. It deliberately does NOT abort the
   * quiet request: we cannot tell whether that one landed, and killing a
   * nearly-complete upload to be sure would throw away the likelier outcome.
   * The card says as much — "retrying is safe either way".
   */
  const go = () => {
    // Said before it is spent, not after: a withheld upload sends nothing at
    // all. `ready` already carries this, and the line is kept anyway so a
    // later change to the form's gate cannot quietly re-arm the request.
    if (withheld) return

    if (!ready || file === null || course === null || course.levelKey === null)
      return

    if (file.size > UPLOAD_CEILING_BYTES) {
      setPhase("over")
      return
    }

    const mine = ++attempt.current

    watch.current?.stop()
    const w = createStallWatch(() => {
      if (attempt.current === mine) setPhase("stall")
    })
    watch.current = w

    setPct(0)
    setPhase("busy")
    w.bump()

    void institutionMediaApi
      .upload({
        title: title.trim(),
        levels: [course.levelKey],
        courseId: course.id,
        file,
        onProgress: (p) => {
          if (attempt.current !== mine) return

          // Movement, not elapsed time: every event restarts the clock.
          w.bump()
          setPct(p)
        },
      })
      .then((created) => {
        w.stop()
        if (attempt.current !== mine) return

        const row = toMediaItem(created)
        const transcoding = row.status === "PROCESSING"

        onUploaded(
          {
            ...row,
            // The canvas's own credit for a session row (IP:3074). The server
            // stores a tutor only when one was named, and this modal names
            // none.
            by: isAdmin ? "Uploaded by registry" : by,
            when: "Just now",
            // Honest about what it is right now: the file has landed, but
            // nobody can watch it until transcoding finishes. A PDF has
            // nothing to transcode and comes back READY, so it says nothing.
            sizeLen: transcoding ? `${row.sizeLen} · transcoding` : row.sizeLen,
          },
          transcoding
            ? `“${title.trim()}” uploaded — transcoding, then visible to ${course.level} on ${course.code}`
            : `“${title.trim()}” uploaded — visible to ${course.level} on ${course.code}`
        )
        onClose()
      })
      .catch((error: unknown) => {
        w.stop()
        if (attempt.current !== mine) return

        // A card that says we cannot tell whether the file landed is not made
        // truer by the request failing a minute later.
        if (w.stalled()) return

        // Over the request ceiling has its own card, which says what to do.
        if (uploadRefusedAsTooLarge(error)) {
          setPhase("over")
          return
        }

        // Nothing else is drawn for a refused upload, and the portal states
        // failures with the rows rather than over them — so the form comes
        // back with what was typed still in it, and the reason is said where
        // this page says its other refusals. Returning to the form without a
        // word was the same screen as a successful upload that vanished.
        setPhase("form")
        onRefused?.(error)
      })
  }

  return (
    <Modal onClose={onClose} width={520} label="Upload media">
      {phase === "form" ? (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Upload media</div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 18px",
            }}
          >
            {isAdmin
              ? "Uploaded under the institution — pick the course; targeting follows its level."
              : "Credited to you · only your own courses can carry it."}
          </div>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title — e.g. Week 6: Normalisation, worked examples"
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "10px 13px",
              fontSize: 13,
              color: "var(--txt)",
              fontFamily: "inherit",
              marginBottom: 12,
            }}
          />

          <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 7 }}>
            Course
          </div>
          <div
            style={{
              display: "flex",
              gap: 6,
              flexWrap: "wrap",
              marginBottom: 12,
            }}
          >
            {courses.map((c) => {
              const on = code === c.code

              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setCode(c.code)}
                  className="portal-mono"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 500,
                    padding: "7px 12px",
                    borderRadius: 9,
                    cursor: "pointer",
                    color: on ? "var(--accent)" : "var(--txt2)",
                    background: on ? "var(--accent-soft)" : "transparent",
                    border: `1px solid ${
                      on ? "var(--accent-brd)" : "var(--line-strong)"
                    }`,
                    fontFamily: "inherit",
                  }}
                >
                  {c.code}
                </button>
              )
            })}
          </div>

          {/*
            The canvas's dashed picker, over a real file input. The input is
            hidden and the box is its label, so the browser's own picker opens
            and what comes back is the file itself rather than a name and a
            size made up on the spot.
          */}
          <label
            htmlFor="portal-media-file"
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              border: "1.5px dashed var(--line-strong)",
              borderRadius: 13,
              padding: 16,
              textAlign: "center",
              cursor: "pointer",
              marginBottom: 16,
              background: "transparent",
              fontFamily: "inherit",
            }}
          >
            {file === null ? (
              <>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--txt2)",
                    fontWeight: 500,
                  }}
                >
                  Choose a file
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 4,
                  }}
                >
                  Video, audio or PDF · the level targeting follows the
                  course&apos;s level
                </div>
              </>
            ) : (
              <>
                <div
                  className="portal-mono"
                  style={{ fontSize: 12.5, color: "var(--accent)" }}
                >
                  {file.name}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 4,
                  }}
                >
                  {formatSize(file.size)} · click to change
                </div>
              </>
            )}
          </label>
          <input
            id="portal-media-file"
            type="file"
            accept={ACCEPT}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            style={{ display: "none" }}
          />

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                padding: "10px 6px",
                cursor: "pointer",
                border: "none",
                background: "transparent",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
            {/*
              Withheld, not removed (ruling 27, README:1515-1518). The drawn
              control in the portal's own unarmed treatment — the
              --line-strong ground and --txt4 label this button already takes
              when the form is not ready — with the reason as its caption, in
              the same 11.5/--txt4 the picker's second line uses above.
            */}
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 5,
              }}
            >
              <button
                type="button"
                disabled={!ready}
                onClick={go}
                style={{
                  background: ready ? "var(--accent)" : "var(--line-strong)",
                  color: ready ? "#fff" : "var(--txt4)",
                  fontSize: 13,
                  fontWeight: 500,
                  padding: "11px 20px",
                  borderRadius: 11,
                  cursor: ready ? "pointer" : "default",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                Upload
              </button>

              {withheld ? (
                <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                  {NO_OBJECT_STORAGE}
                </div>
              ) : null}
            </div>
          </div>
        </>
      ) : phase === "over" ? (
        /*
          Refused before anything was sent, or refused by the server on
          arrival — the card reads the same either way, because the fact worth
          knowing is the same: the file is too big and nothing was stored.
          "Choose a smaller file" drops the file with it, so the form is not
          sitting there still holding the one that was just rejected.
        */
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>
            That file is too large
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "8px 0 4px",
              lineHeight: 1.6,
            }}
          >
            {overLimitBody(file?.name ?? null)}
          </div>
          <button
            type="button"
            onClick={() => {
              setFile(null)
              setPhase("form")
            }}
            style={{
              display: "inline-block",
              marginTop: 12,
              border: "1px solid var(--line-strong)",
              background: "transparent",
              color: "var(--txt2)",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 16px",
              borderRadius: 10,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Choose a smaller file
          </button>
        </>
      ) : phase === "stall" ? (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>
            The upload has stalled
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "8px 0 4px",
              lineHeight: 1.6,
            }}
          >
            {STALLED_BODY}
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button
              type="button"
              onClick={go}
              style={{
                border: "none",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Retry the upload
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                border: "1px solid var(--line-strong)",
                background: "transparent",
                color: "var(--txt2)",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Close — check the shelf
            </button>
          </div>
        </>
      ) : (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Uploading…</div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 18px",
            }}
          >
            {file?.name}
          </div>
          <div
            style={{
              height: 8,
              borderRadius: 999,
              background: "var(--panel)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${pct}%`,
                background:
                  "linear-gradient(90deg, var(--accent), var(--series2))",
                transition: "width .18s linear",
              }}
            />
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 10,
              fontSize: 12,
              color: "var(--txt4)",
            }}
          >
            <div>{pct}%</div>
            <div style={{ marginLeft: "auto" }}>
              Transcoding starts when the upload lands
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}
