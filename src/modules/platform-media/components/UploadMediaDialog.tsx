"use client"

import { useEffect, useRef, useState } from "react"

import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import { COURSE_NOT_IN_CATALOGUE } from "@/modules/platform-media/copy"
import {
  useCourseSearch,
  useTutorSearch,
  useUploadMedia,
} from "@/modules/platform-media/hooks/use-media"
import {
  isRequestTooLarge,
  UPLOAD_CEILING_BYTES,
  UPLOAD_CEILING_LABEL,
} from "@/modules/platform-media/services/media.service"
import { MEDIA_LEVELS, type MediaLevel } from "@/modules/platform-media/types"

/**
 * The card that stands for every tenant at once (MI:1749), and the name the
 * live audience sentence gives it — the draft's sentence reads back the card
 * that was pressed, so the two say the same words.
 */
export const ALL_INSTITUTIONS = "All institutions"

/**
 * The picked levels, in the platform's own order rather than click order.
 *
 * The draft derives the sentence by filtering its level list (MI:7689), so
 * "Year 2, Year 1" is never a reachable reading of the same two chips.
 */
export function levelLabels(levels: MediaLevel[]): string[] {
  return MEDIA_LEVELS.filter((l) => levels.includes(l.key)).map((l) => l.label)
}

/**
 * The line under the level chips (MI:1768, MI:7689) — the live sentence that
 * names exactly who sees the lecture, before it is sent to anybody.
 *
 * `institution` is the label of the card that was pressed: a school's name, or
 * "All institutions". Nothing pressed yet reads "the selected institution",
 * as drawn.
 */
export function audienceSentence(
  levels: MediaLevel[],
  institution: string | null
): string {
  const picked = levelLabels(levels)

  return picked.length === 0
    ? "Pick at least one level — nothing is delivered institution-wide by accident"
    : `Visible to ${picked.join(", ")} at ${institution ?? "the selected institution"} only`
}

/** The done card's leading sentence (MI:7724), before the PROCESSING note. */
export function doneSentence(
  levels: MediaLevel[],
  institution: string | null
): string {
  return `Targeted to ${levelLabels(levels).join(", ")} at ${institution ?? ""}.`
}

/**
 * The course search's placeholder (MI:7659).
 *
 * A catalogue belongs to one school, so the field says what is missing rather
 * than searching nothing: the draft leaves it on screen and asks for the
 * school first.
 */
export function coursePlaceholder(school: string | null): string {
  return school === null ? "Pick a school first" : "Search catalogue…"
}

/** The tutor search's placeholder (MI:7678). */
export function tutorPlaceholder(school: string | null): string {
  return school === null
    ? "Pick a single institution first — tutors are per school"
    : `Search lecturers at ${school}…`
}

/** No lecturer by that name, at the school being searched (MI:1817). */
export function tutorNoMatch(school: string): string {
  return `No lecturer by that name at ${school} — only staff on the school's platform can be credited.`
}

/**
 * The one line every media surface gives when the estate has no object
 * storage (bundle 67 ruling 27, README:1515-1518).
 *
 * One constant for all of the places the ruling names — the console library's
 * placard, the drawer's Media tab, the caption under each withheld upload
 * button — so the same fact cannot come out in four different sentences.
 */
export const NO_OBJECT_STORAGE = "no object storage provisioned"

/**
 * Whether the estate has no object storage configured at all.
 *
 * Ruling 27 overturns D-42: nothing is hidden any more. The console library
 * shows the Tier-3 placard, the drawer's Media tab shows the same one-liner,
 * and the upload controls are WITHHELD — drawn, unarmed, captioned with the
 * reason — rather than removed. Taking the door away left no way to say why
 * it was not there, and a missing nav item reads as a broken console.
 *
 * `undefined` — an API that does not send the flag — is still not a
 * configured "off": every surface is left exactly as it is today, rather than
 * placarding an upload that works. The flag reaches each surface off the
 * shell's own nav-counts query:
 *
 *   const { data: counts } = useNavCounts(true)
 *   mediaStorageOff(counts?.mediaStorageConfigured)
 */
export function mediaStorageOff(
  mediaStorageConfigured: boolean | undefined
): boolean {
  return mediaStorageConfigured === false
}

/**
 * What the dialog is showing, in the draft's own order (MI:1744-1871).
 *
 * "up", "over" and "stall" replace the whole body rather than decorating the
 * form: the draft draws each as the card, and a progress bar tucked under a
 * form that can still be edited would be a form whose answers no longer
 * matter.
 */
export type UploadPhase = "form" | "up" | "over" | "stall" | "done"

/** How long nothing may move before the upload is called stalled (MI:1846). */
export const STALL_AFTER_MS = 30_000

/**
 * The over-limit card's body (MI:1841 + MI:7717).
 *
 * It names the file, because the person is about to go and find a smaller
 * one, and it says plainly that nothing was uploaded — the whole point of the
 * card is that there is nothing on the shelf to go looking for. The draft
 * falls back to "The file" when it has no name to give.
 */
export function overLimitBody(fileName: string | null): string {
  const named = fileName === null || fileName === "" ? "The file" : fileName

  return `${named} is over the ${UPLOAD_CEILING_LABEL} request ceiling. Nothing was uploaded. Compress it, or split a long recording — the ceiling rises to 2 GB when chunked upload ships.`
}

/**
 * The stalled card's body (MI:1846), verbatim.
 *
 * It refuses to claim an outcome it does not have: the request went quiet,
 * which tells us nothing about whether the bytes arrived. Saying so — and
 * saying that retrying is safe either way — is what lets somebody act.
 */
export const STALLED_BODY =
  "Nothing has moved for 30 seconds — the connection may have dropped. We can't yet tell whether the file landed: if it did, it appears on the shelf as PROCESSING within a minute; if not, nothing was saved and retrying is safe either way."

/** The line under the bar (MI:1862) — and why it is worth trusting. */
export function progressLine(percent: number): string {
  return `${percent}% · real request progress, not a timer`
}

/** What is being sent, and where it is going (MI:7714). */
export function uploadingFileLine(
  name: string,
  bytes: number,
  institution: string | null
): string {
  return `${name} · ${fileSize(bytes)} → ${institution ?? ""}`
}

/** A handle on the 30-second no-movement watch behind the stalled card. */
export type StallWatch = {
  /** A progress event arrived: restart the clock. */
  bump: () => void
  /** The request settled, or was abandoned: stop watching. */
  stop: () => void
  /** Whether the watch has already called the upload stalled. */
  stalled: () => boolean
}

/**
 * Watch for movement, not for elapsed time (MI:1846).
 *
 * A 32 MB lecture on a slow line legitimately takes minutes, so a deadline on
 * the upload as a whole would call healthy uploads dead. What goes wrong is
 * the connection going quiet, so every progress event restarts the clock and
 * only a silent `afterMs` fires — once, never again, and never after `stop`.
 *
 * The watch stays armed while the body sits at 100% waiting for the server to
 * answer: that silence is exactly the case the card's copy is written for, and
 * we genuinely cannot tell from here whether the file landed.
 */
export function createStallWatch(
  onStall: () => void,
  afterMs: number = STALL_AFTER_MS
): StallWatch {
  let timer: ReturnType<typeof setTimeout> | null = null
  let hasStalled = false
  let stopped = false

  function clear() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  return {
    bump() {
      if (stopped || hasStalled) return

      clear()
      timer = setTimeout(() => {
        timer = null
        hasStalled = true
        onStall()
      }, afterMs)
    },
    stop() {
      stopped = true
      clear()
    },
    stalled: () => hasStalled,
  }
}

/** The estate-wide card, or the picked school's name — the sentence's subject. */
function institutionLabel(
  institutionId: number | "*" | null,
  institutions: { id: number; name: string }[]
): string | null {
  if (institutionId === null) return null
  if (institutionId === "*") return ALL_INSTITUTIONS

  return institutions.find((i) => i.id === institutionId)?.name ?? null
}

/**
 * Upload a lecture and say who it reaches, lifted from the draft.
 *
 * The field order is the decision flow, not a form layout: the institution
 * decides which catalogue the course comes from, so it is asked first, and
 * changing it clears the course rather than leaving an id belonging to a
 * different school attached.
 *
 * Course and tutor are SEARCHED and selected, never typed. A typed id is an
 * id nobody checked, and the same number means a different course in every
 * institution's database. Both fields stay on screen before a school is
 * picked (MI:1771, MI:1796) — their placeholders say which choice is missing,
 * rather than a form that grows a pair of fields when an unrelated card is
 * pressed.
 */
export function UploadMediaDialog({ onClose }: { onClose: () => void }) {
  const { data: institutionPage } = useInstitutions()
  const institutions = institutionPage?.data ?? []
  const upload = useUploadMedia()

  // Kept after success rather than closing straight away: the upload landing
  // is not the item being ready, and saying so here is what stops somebody
  // going to look for it in the library and finding PROCESSING.
  const [phase, setPhase] = useState<UploadPhase>("form")
  const [percent, setPercent] = useState(0)

  const watch = useRef<StallWatch | null>(null)

  // Which attempt owns the screen. A retry sent while the first request is
  // still out there means two are in flight, and the abandoned one's reply —
  // whenever it comes — must not move a dialog that has moved on.
  const attempt = useRef(0)

  // A 30-second timer outliving the dialog would wake up to set state on
  // something that is gone.
  useEffect(() => () => watch.current?.stop(), [])

  const [title, setTitle] = useState("")
  const [institutionId, setInstitutionId] = useState<number | "*" | null>(null)
  const [levels, setLevels] = useState<MediaLevel[]>([])
  const [courseSearch, setCourseSearch] = useState("")
  const [courseId, setCourseId] = useState<number | null>(null)
  const [courseCode, setCourseCode] = useState<string | null>(null)
  const [tutorSearch, setTutorSearch] = useState("")
  const [tutorId, setTutorId] = useState<number | null>(null)
  const [tutorName, setTutorName] = useState<string | null>(null)
  const [tutorStaffNumber, setTutorStaffNumber] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)

  // A catalogue belongs to one school; there is nothing to search until one
  // is picked, and nothing coherent to search for "all institutions".
  const singleSchool = typeof institutionId === "number" ? institutionId : null

  const { data: courses } = useCourseSearch(singleSchool, courseSearch)
  const { data: tutors } = useTutorSearch(singleSchool, tutorSearch)

  const picked = institutionLabel(institutionId, institutions)
  const school = singleSchool === null ? null : picked

  const ready =
    title.trim() !== "" &&
    institutionId !== null &&
    levels.length > 0 &&
    file !== null

  function pickInstitution(next: number | "*") {
    setInstitutionId(next)
    // The course and tutor belonged to the previous school. Keeping them
    // would attach one institution's ids to another's upload.
    clearCourse()
    clearTutor()
  }

  function clearCourse() {
    setCourseId(null)
    setCourseCode(null)
    setCourseSearch("")
  }

  function clearTutor() {
    setTutorId(null)
    setTutorName(null)
    setTutorStaffNumber(null)
    setTutorSearch("")
  }

  /**
   * Send it, and watch the request rather than a clock.
   *
   * The size is checked here first because the ceiling is the request's, not
   * the encoder's: a body over it is refused by the web server before PHP is
   * reached, so uploading 40 MB to be told so is bandwidth spent on a known
   * answer. The 413 branch below is the same refusal from a server whose
   * ceiling turns out to be lower than ours.
   *
   * Retry after a stall re-sends from here. It deliberately does NOT abort
   * the quiet request: we cannot tell whether that one landed, and killing a
   * nearly-complete upload to be sure would throw away the likelier outcome.
   * The card says as much — "retrying is safe either way".
   */
  function submit() {
    if (!ready || file === null) return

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

    setPercent(0)
    setPhase("up")
    w.bump()

    upload.mutate(
      {
        title: title.trim(),
        institutionId: institutionId as number | "*",
        levels,
        courseId,
        tutorId,
        file,
        onProgress: (p) => {
          if (attempt.current !== mine) return

          // Movement, not elapsed time: every event restarts the clock.
          w.bump()
          setPercent(p)
        },
      },
      {
        onSuccess: () => {
          w.stop()
          if (attempt.current === mine) setPhase("done")
        },
        onError: (error) => {
          w.stop()
          if (attempt.current !== mine) return

          if (isRequestTooLarge(error)) setPhase("over")
          // A card that says we cannot tell whether the file landed is not
          // made truer by the request failing a minute later — the upload
          // stalled, and the mutation's own toast reports the rest.
          else if (!w.stalled()) setPhase("form")
        },
      }
    )
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(10,14,20,.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={onClose}
        style={{ position: "absolute", inset: 0 }}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Upload media"
        style={{
          position: "relative",
          width: 600,
          maxWidth: "calc(94vw / var(--zoom))",
          maxHeight: "calc(90vh / var(--zoom))",
          overflowY: "auto",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 24,
          color: "var(--txt)",
        }}
      >
        {/*
          The draft's own order (MI:1744-1871): the form, then the two states
          that end an attempt without an upload, then the one that is carrying
          it, then the one that landed. Each replaces the body rather than
          decorating the form, because a form under a progress bar is a form
          whose answers no longer matter.
        */}
        {phase === "form" ? (
          <>
            <div
              style={{
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: "-0.01em",
              }}
            >
              Upload media
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt3)",
                margin: "4px 0 18px",
              }}
            >
              A pre-recorded lecture, delivered only to the institution and
              levels you target. The instructor is credited on the video.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <Label>Title</Label>
                <input
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. GST 103 — Week 4: Logic and critical thinking"
                  maxLength={200}
                  style={fieldStyle}
                />
              </div>

              <div>
                <Label>Institution</Label>
                <Choice
                  on={institutionId === "*"}
                  onClick={() => pickInstitution("*")}
                  title={ALL_INSTITUTIONS}
                  note="Every tenant on the platform · the level targeting below still applies at each"
                  style={{ marginBottom: 8 }}
                />
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                    maxHeight: 180,
                    overflow: "auto",
                  }}
                >
                  {institutions.map((i) => (
                    <Choice
                      key={i.id}
                      on={institutionId === i.id}
                      onClick={() => pickInstitution(i.id)}
                      title={i.name}
                      note={i.slug}
                    />
                  ))}
                </div>
              </div>

              <div>
                <Label>Target levels — only these students see it</Label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {MEDIA_LEVELS.map((l) => {
                    const on = levels.includes(l.key)

                    return (
                      <button
                        key={l.key}
                        type="button"
                        onClick={() =>
                          setLevels((prev) =>
                            on
                              ? prev.filter((p) => p !== l.key)
                              : [...prev, l.key]
                          )
                        }
                        style={{
                          fontSize: 12.5,
                          fontWeight: 500,
                          padding: "8px 13px",
                          borderRadius: 9,
                          cursor: "pointer",
                          fontFamily: "inherit",
                          color: on ? "var(--accent)" : "var(--txt2)",
                          background: on ? "var(--accent-soft)" : "transparent",
                          border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                        }}
                      >
                        {l.label}
                      </button>
                    )
                  })}
                </div>
                {/*
                  The live sentence sits under the chips it is about, not by
                  the submit button: it is read while the targeting is being
                  chosen, and it names the school and the levels in words
                  rather than a "{inst} · {levels}" summary.
                */}
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 7,
                  }}
                >
                  {audienceSentence(levels, picked)}
                </div>
              </div>

              <div>
                <Label>Course — from the school&apos;s catalogue</Label>
                {courseId !== null ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      border: "1px solid var(--accent)",
                      background: "var(--accent-soft)",
                      borderRadius: 10,
                      padding: "8px 12px",
                    }}
                  >
                    <div
                      className="qhub-mono"
                      style={{ fontSize: 12.5, color: "var(--accent)" }}
                    >
                      {courseCode}
                    </div>
                    <button
                      type="button"
                      onClick={clearCourse}
                      aria-label="Clear the course"
                      style={clearStyle}
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      placeholder={coursePlaceholder(school)}
                      className="qhub-mono"
                      style={fieldStyle}
                    />
                    {school !== null && courseSearch.trim() !== "" && (
                      <Options
                        empty={COURSE_NOT_IN_CATALOGUE}
                        items={(courses ?? []).map((c) => ({
                          id: c.id,
                          primary: c.code ?? c.label,
                          secondary: c.title,
                          mono: true,
                        }))}
                        onPick={(id, primary) => {
                          setCourseId(id)
                          setCourseCode(primary)
                          setCourseSearch("")
                        }}
                      />
                    )}
                  </>
                )}
              </div>

              <div>
                <Label>
                  Tutor — optional, credited on the video · must exist on the
                  school&apos;s platform
                </Label>
                {tutorId !== null ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      border: "1px solid var(--accent)",
                      background: "var(--accent-soft)",
                      borderRadius: 11,
                      padding: "10px 13px",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 500,
                          color: "var(--accent)",
                        }}
                      >
                        {tutorName}
                      </div>
                      {tutorStaffNumber !== null && (
                        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                          {tutorStaffNumber}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={clearTutor}
                      style={{
                        ...clearStyle,
                        fontSize: 12,
                        padding: "4px 8px",
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      value={tutorSearch}
                      onChange={(e) => setTutorSearch(e.target.value)}
                      placeholder={tutorPlaceholder(school)}
                      style={{ ...fieldStyle, padding: "9px 13px" }}
                    />
                    {school !== null && tutorSearch.trim() !== "" && (
                      <Options
                        empty={tutorNoMatch(school)}
                        items={(tutors ?? []).map((t) => ({
                          id: t.id,
                          primary: t.label,
                          secondary: t.staffNumber,
                          mono: false,
                        }))}
                        onPick={(id, primary, secondary) => {
                          setTutorId(id)
                          setTutorName(primary)
                          setTutorStaffNumber(secondary)
                          setTutorSearch("")
                        }}
                      />
                    )}
                  </>
                )}
              </div>

              {/*
                The draft's dashed picker rather than a bare file input: it
                names the formats and the real ceiling before somebody waits on
                an upload the server will refuse — 32 MB today (nginx and PHP),
                until chunked upload ships (D16a) — and it says transcoding
                follows so the wait afterwards is expected. The accept list is
                the API's own extension list (MediaLibraryService), so the
                picker never offers a file the upload would refuse.
              */}
              <label
                htmlFor="media-file"
                style={{
                  display: "block",
                  border: "1.5px dashed var(--line-strong)",
                  borderRadius: 13,
                  padding: 18,
                  textAlign: "center",
                  cursor: "pointer",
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
                      Choose a video file
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: "var(--txt4)",
                        marginTop: 4,
                      }}
                    >
                      MP4, MOV or WEBM · up to {UPLOAD_CEILING_LABEL} today (2
                      GB arrives with chunked upload) · transcoded after upload
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      className="qhub-mono"
                      style={{ fontSize: 13, color: "var(--accent)" }}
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
                      {fileSize(file.size)} · click to choose a different file
                    </div>
                  </>
                )}
              </label>
              <input
                id="media-file"
                type="file"
                accept=".mp4,.mov,.webm,.m4v,.mp3,.m4a,.wav,.aac,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                style={{ display: "none" }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 20,
              }}
            >
              <button type="button" onClick={onClose} style={ghostStyle}>
                Cancel
              </button>

              {/*
                One label, as drawn (MI:1836). The interim "Uploading…" on
                this button stood in for a progress phase that did not exist;
                now that the phase does, pressing this replaces the form with
                it and there is no pending form left to describe.
              */}
              <button
                type="button"
                disabled={!ready}
                onClick={submit}
                style={{
                  marginLeft: "auto",
                  border: "none",
                  background: ready ? "var(--accent)" : "var(--line-strong)",
                  color: ready ? "#fff" : "var(--txt4)",
                  fontSize: 13.5,
                  fontWeight: 500,
                  padding: "11px 22px",
                  borderRadius: 11,
                  cursor: ready ? "pointer" : "not-allowed",
                  fontFamily: "inherit",
                }}
              >
                Upload & target
              </button>
            </div>
          </>
        ) : phase === "over" ? (
          /*
            Refused before anything was sent, or refused by the server on
            arrival — the card reads the same either way, because the fact
            worth knowing is the same: the file is too big and nothing was
            stored. "Choose a smaller file" drops the file with it (MI:7718),
            so the form is not sitting there still holding the one that was
            just rejected.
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
                onClick={submit}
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
        ) : phase === "up" ? (
          /*
            The bar is the request's own progress, reported by the transport
            as bytes leave (MI:1862). The canvas's two demo chips are how the
            draft reaches the other two states by hand; there is nothing for
            them to do here.
          */
          <>
            <div style={{ fontSize: 17, fontWeight: 600 }}>Uploading…</div>
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt3)",
                margin: "4px 0 20px",
              }}
            >
              {uploadingFileLine(file?.name ?? "", file?.size ?? 0, picked)}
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
                role="progressbar"
                aria-label="Upload progress"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{
                  height: "100%",
                  width: `${percent}%`,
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
              <div>{progressLine(percent)}</div>
              <div style={{ marginLeft: "auto" }}>
                Transcoding starts automatically when the upload lands
              </div>
            </div>
          </>
        ) : (
          /*
            The upload landing is not the item being ready. Saying so here is
            what stops somebody going to look for it in the library, finding
            PROCESSING, and assuming something went wrong — and the leading
            sentence repeats the targeting back, so the last thing seen is who
            the lecture was sent to.
          */
          <div style={{ textAlign: "center", padding: "8px 0 4px" }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 999,
                background: "var(--good-bg)",
                margin: "0 auto 14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 12.5l5 5L20 7" />
              </svg>
            </div>

            <div style={{ fontSize: 16, fontWeight: 600 }}>
              Upload received — transcoding
            </div>

            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt3)",
                margin: "8px auto 0",
                maxWidth: 380,
                lineHeight: 1.55,
              }}
            >
              {doneSentence(levels, picked)} It appears in the library as
              PROCESSING and flips to READY when transcoding finishes —
              you&apos;ll be notified.
            </div>

            <button
              type="button"
              onClick={onClose}
              style={{
                display: "inline-block",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
                fontFamily: "inherit",
                border: "none",
                padding: "10px 22px",
                borderRadius: 11,
                cursor: "pointer",
                marginTop: 18,
              }}
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const fieldStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  // No inline `outline`: the ruled ring — "2px accent outline, 2px offset"
  // (bundle 65 ruling #8, README:1418-1419) — is a stylesheet rule in
  // platform-tokens.css, and an inline outline beats it outright. One object, 3
  // fields, one deletion.
  fontFamily: "inherit",
}

const ghostStyle: React.CSSProperties = {
  border: "none",
  background: "transparent",
  color: "var(--txt2)",
  fontSize: 13,
  padding: "10px 6px",
  cursor: "pointer",
  fontFamily: "inherit",
}

/** The ✕ / Remove that puts a picked course or tutor back to a search. */
const clearStyle: React.CSSProperties = {
  marginLeft: "auto",
  border: "none",
  background: "transparent",
  color: "var(--txt3)",
  fontSize: 11.5,
  cursor: "pointer",
  fontFamily: "inherit",
}

/** "1.8 GB", as the draft shows beside a chosen file. */
function fileSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"]
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1024))
  )
  const value = bytes / 1024 ** i

  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 12.5,
        color: "var(--txt3)",
        marginBottom: 7,
      }}
    >
      {children}
    </div>
  )
}

function Choice({
  on,
  onClick,
  title,
  note,
  style,
}: {
  on: boolean
  onClick: () => void
  title: string
  note?: string | null
  style?: React.CSSProperties
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        textAlign: "left",
        border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
        background: on ? "var(--accent-soft)" : "transparent",
        borderRadius: 11,
        padding: "10px 13px",
        cursor: "pointer",
        fontFamily: "inherit",
        ...style,
      }}
    >
      <div
        style={{
          fontSize: 13,
          fontWeight: 500,
          color: on ? "var(--accent)" : "var(--txt)",
        }}
      >
        {title}
      </div>
      {note !== undefined && note !== null && (
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>{note}</div>
      )}
    </button>
  )
}

/**
 * Results are picked, never typed — see the dialog's note.
 *
 * A row is the two facts the draft draws: the course's code over its title,
 * the lecturer's name over their staff number. The course code is set in the
 * mono face, as the catalogue shows it everywhere else.
 */
function Options({
  items,
  empty,
  onPick,
}: {
  items: {
    id: number
    primary: string
    secondary: string | null
    mono: boolean
  }[]
  empty: string
  onPick: (id: number, primary: string, secondary: string | null) => void
}) {
  return (
    <div
      style={{
        border: "1px solid var(--line-strong)",
        borderRadius: 11,
        marginTop: 6,
        maxHeight: 150,
        overflowY: "auto",
      }}
    >
      {items.length === 0 ? (
        <div
          style={{ padding: "11px 13px", fontSize: 12.5, color: "var(--txt4)" }}
        >
          {empty}
        </div>
      ) : (
        items.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onPick(o.id, o.primary, o.secondary)}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              width: "100%",
              textAlign: "left",
              border: "none",
              borderBottom: "1px solid var(--line)",
              background: "transparent",
              padding: "9px 13px",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <div
              className={o.mono ? "qhub-mono" : undefined}
              style={{
                fontSize: o.mono ? 12 : 13,
                fontWeight: 500,
                color: "var(--txt2)",
              }}
            >
              {o.primary}
            </div>
            {o.secondary !== null && (
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {o.secondary}
              </div>
            )}
          </button>
        ))
      )}
    </div>
  )
}
