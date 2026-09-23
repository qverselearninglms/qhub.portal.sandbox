import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ALL_INSTITUTIONS,
  audienceSentence,
  coursePlaceholder,
  createStallWatch,
  doneSentence,
  levelLabels,
  mediaStorageOff,
  NO_OBJECT_STORAGE,
  overLimitBody,
  progressLine,
  STALL_AFTER_MS,
  STALLED_BODY,
  tutorNoMatch,
  tutorPlaceholder,
  uploadingFileLine,
} from "@/modules/platform-media/components/UploadMediaDialog"
import { COURSE_NOT_IN_CATALOGUE } from "@/modules/platform-media/copy"
import type { MediaLevel } from "@/modules/platform-media/types"

describe("the live audience sentence under the level chips", () => {
  it("names the levels and the school, as drawn (MI:7689)", () => {
    expect(audienceSentence(["YEAR_1", "YEAR_2"], "University of Lagos")).toBe(
      "Visible to Year 1, Year 2 at University of Lagos only"
    )
  })

  it("asks for a level before it will say who sees it", () => {
    expect(audienceSentence([], "University of Lagos")).toBe(
      "Pick at least one level — nothing is delivered institution-wide by accident"
    )
  })

  it("says the estate-wide card by the name printed on it", () => {
    // The card reads "All institutions"; the sentence reads it back.
    expect(audienceSentence(["POSTGRADUATE"], ALL_INSTITUTIONS)).toBe(
      "Visible to Postgraduate at All institutions only"
    )
    expect(ALL_INSTITUTIONS).toBe("All institutions")
  })

  it("stands in for an unpicked institution rather than leaving a blank", () => {
    expect(audienceSentence(["YEAR_3"], null)).toBe(
      "Visible to Year 3 at the selected institution only"
    )
  })

  it("reads the levels in the platform's order, not the order clicked", () => {
    const clicked: MediaLevel[] = ["YEAR_4", "POSTGRADUATE", "YEAR_2"]

    expect(levelLabels(clicked)).toEqual(["Year 2", "Year 4", "Postgraduate"])
    expect(audienceSentence(clicked, "Ahmadu Bello University")).toBe(
      "Visible to Year 2, Year 4, Postgraduate at Ahmadu Bello University only"
    )
  })

  it("never reads as the old '{inst} · {levels}' summary", () => {
    expect(audienceSentence(["YEAR_1"], "UNILAG")).not.toMatch(/ · /)
  })
})

describe("the done card's leading sentence", () => {
  it("repeats the targeting back (MI:7724)", () => {
    expect(doneSentence(["YEAR_1", "YEAR_6"], "University of Lagos")).toBe(
      "Targeted to Year 1, Year 6 at University of Lagos."
    )
  })
})

describe("the course and tutor searches", () => {
  it("asks for the school first rather than searching nothing", () => {
    expect(coursePlaceholder(null)).toBe("Pick a school first")
    expect(tutorPlaceholder(null)).toBe(
      "Pick a single institution first — tutors are per school"
    )
  })

  it("searches the picked school once there is one", () => {
    expect(coursePlaceholder("University of Lagos")).toBe("Search catalogue…")
    expect(tutorPlaceholder("University of Lagos")).toBe(
      "Search lecturers at University of Lagos…"
    )
  })

  it("names the school in the tutor no-match line (MI:1817)", () => {
    expect(tutorNoMatch("University of Lagos")).toBe(
      "No lecturer by that name at University of Lagos — only staff on the school's platform can be credited."
    )
  })

  it("keeps the course no-match line free of a SIS that does not exist", () => {
    // Bundle 60's Q26 purge: the canvas (MI:1797) still says "SIS sync".
    expect(COURSE_NOT_IN_CATALOGUE).toBe(
      "Not in this school's catalogue — courses arrive via bulk import, not here."
    )
    expect(COURSE_NOT_IN_CATALOGUE).not.toMatch(/\bSIS\b/)
  })
})

describe("the upload control when object storage is off (ruling 27)", () => {
  it("is off when the API says storage is not configured", () => {
    expect(mediaStorageOff(false)).toBe(true)
  })

  it("stays put when storage is configured", () => {
    expect(mediaStorageOff(true)).toBe(false)
  })

  it("stays put when the API does not send the flag at all", () => {
    // An older API must not placard an upload that works.
    expect(mediaStorageOff(undefined)).toBe(false)
  })

  it("gives every surface one wording of the reason", () => {
    expect(NO_OBJECT_STORAGE).toBe("no object storage provisioned")
  })

  // What each surface DOES with that answer — the console library's placard
  // and withheld button, the drawer tab's one-liner — is asserted in
  // storage-off.test.ts, which reads all four files together.
})

describe("the over-limit card (MI:1839-1843)", () => {
  it("names the file, the ceiling and the fact that nothing was stored", () => {
    expect(overLimitBody("week-4-logic.mp4")).toBe(
      "week-4-logic.mp4 is over the 32 MB request ceiling. Nothing was uploaded. Compress it, or split a long recording — the ceiling rises to 2 GB when chunked upload ships."
    )
  })

  it("falls back to 'The file' when there is no name to give (MI:7717)", () => {
    const unnamed =
      "The file is over the 32 MB request ceiling. Nothing was uploaded. Compress it, or split a long recording — the ceiling rises to 2 GB when chunked upload ships."

    expect(overLimitBody(null)).toBe(unnamed)
    expect(overLimitBody("")).toBe(unnamed)
  })

  it("names the ceiling that applies today, and the one that is coming", () => {
    // The dialog's file hint says the same two numbers; if these ever drift
    // apart, one of them is lying about what the server will accept.
    expect(overLimitBody("a.mp4")).toContain("32 MB request ceiling")
    expect(overLimitBody("a.mp4")).toContain(
      "the ceiling rises to 2 GB when chunked upload ships"
    )
  })
})

describe("the stalled card (MI:1844-1850)", () => {
  it("refuses to claim an outcome it does not have", () => {
    // Verbatim from the draft, apostrophe included. The rationale this
    // assertion used to carry — "set as this surface already sets it (the
    // done card renders you&rsquo;ll at MI:1871)" — took its cue from the
    // neighbouring code rather than from the drawing, and the neighbouring
    // code was itself wrong. README:484-485 rules that copy is design and
    // "straight quotes stay straight"; MI:1958 draws U+0027 here, so the
    // U+2019 that shipped was a substitution, not a lift.
    expect(STALLED_BODY).toBe(
      "Nothing has moved for 30 seconds — the connection may have dropped. We can't yet tell whether the file landed: if it did, it appears on the shelf as PROCESSING within a minute; if not, nothing was saved and retrying is safe either way."
    )
    expect(STALLED_BODY).not.toMatch(/’/)
  })

  it("says the same thirty seconds the watch actually waits", () => {
    expect(STALL_AFTER_MS).toBe(30_000)
    expect(STALLED_BODY).toContain("30 seconds")
  })

  it("never says the upload failed, because it does not know that", () => {
    expect(STALLED_BODY).not.toMatch(/failed|nothing was uploaded/i)
    expect(STALLED_BODY).toContain("retrying is safe either way")
  })
})

describe("the uploading card (MI:1852-1866)", () => {
  it("says the percentage is the request's, not a clock's", () => {
    expect(progressLine(0)).toBe("0% · real request progress, not a timer")
    expect(progressLine(63)).toBe("63% · real request progress, not a timer")
    expect(progressLine(100)).toBe("100% · real request progress, not a timer")
  })

  it("says what is going where (MI:7714)", () => {
    expect(
      uploadingFileLine("week-4.mp4", 18_874_368, "University of Lagos")
    ).toBe("week-4.mp4 · 18 MB → University of Lagos")
    expect(uploadingFileLine("lecture.mp4", 5_452_595, ALL_INSTITUTIONS)).toBe(
      "lecture.mp4 · 5.2 MB → All institutions"
    )
  })

  it("leaves the destination blank rather than inventing one", () => {
    // The draft's own `(S.mdInst || "")`. Unreachable in practice — an
    // institution is required before the button is live — but a blank beats
    // the word "null" on screen if it ever is.
    expect(uploadingFileLine("a.mp4", 1024, null)).toBe("a.mp4 · 1.0 KB → ")
  })
})

describe("the 30-second no-movement watch", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("calls the upload stalled after thirty silent seconds, not before", () => {
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()

    vi.advanceTimersByTime(STALL_AFTER_MS - 1)
    expect(stalled).not.toHaveBeenCalled()
    expect(watch.stalled()).toBe(false)

    vi.advanceTimersByTime(1)
    expect(stalled).toHaveBeenCalledTimes(1)
    expect(watch.stalled()).toBe(true)
  })

  it("watches movement rather than elapsed time", () => {
    // A 32 MB lecture on a slow line takes minutes and is perfectly healthy.
    // What is wrong is the connection going quiet, so each progress event
    // restarts the clock.
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()

    for (let minute = 0; minute < 5; minute += 1) {
      vi.advanceTimersByTime(29_000)
      watch.bump()
    }

    expect(stalled).not.toHaveBeenCalled()

    vi.advanceTimersByTime(STALL_AFTER_MS)
    expect(stalled).toHaveBeenCalledTimes(1)
  })

  it("stops watching once the request settles", () => {
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()
    vi.advanceTimersByTime(20_000)
    watch.stop()
    vi.advanceTimersByTime(60_000)

    expect(stalled).not.toHaveBeenCalled()
    expect(watch.stalled()).toBe(false)
  })

  it("cannot be re-armed after it has stopped", () => {
    // The dialog stops the old watch when a retry starts a new one; a late
    // progress event from the abandoned request must not wake it.
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()
    watch.stop()
    watch.bump()
    vi.advanceTimersByTime(60_000)

    expect(stalled).not.toHaveBeenCalled()
  })

  it("fires once, however long the silence lasts", () => {
    const stalled = vi.fn()
    const watch = createStallWatch(stalled)

    watch.bump()
    vi.advanceTimersByTime(STALL_AFTER_MS * 10)
    watch.bump()
    vi.advanceTimersByTime(STALL_AFTER_MS * 10)

    expect(stalled).toHaveBeenCalledTimes(1)
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * dialog. The functions above are tested directly; this guards the other
 * half — the copy that is drawn straight into the markup, and the field
 * order, which is the decision flow rather than a layout.
 */
describe("the dialog's wiring", () => {
  const source = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-media/components/UploadMediaDialog.tsx"
    ),
    "utf8"
  )

  /** The markup with the explaining comments stripped out. */
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  /** Where a drawn string sits in the markup, for order assertions. */
  const at = (needle: string) => {
    const i = code.indexOf(needle)

    expect(i, `${needle} is not in the dialog`).toBeGreaterThan(-1)

    return i
  }

  it("says what a lecture is and who is credited (MI:1739)", () => {
    expect(code.replace(/\s+/g, " ")).toContain(
      "A pre-recorded lecture, delivered only to the institution and levels you target. The instructor is credited on the video."
    )
  })

  it("shows a course code and a week in the title placeholder (MI:1743)", () => {
    expect(code).toContain(
      'placeholder="e.g. GST 103 — Week 4: Logic and critical thinking"'
    )
    expect(code).not.toContain("Introduction to Human Anatomy")
  })

  it("asks in the decision flow's order", () => {
    // Institution before course: the catalogue the course comes from is the
    // school's, so the school is chosen first.
    expect(at(">Title<")).toBeLessThan(at(">Institution<"))
    expect(at(">Institution<")).toBeLessThan(at("Target levels"))
    expect(at("Target levels")).toBeLessThan(at("Course —"))
    expect(at("Course —")).toBeLessThan(at("Tutor —"))
    expect(at("Tutor —")).toBeLessThan(at("Choose a video file"))
  })

  it("draws the audience sentence under the chips, not by the footer", () => {
    expect(at("audienceSentence(levels, picked)")).toBeLessThan(at("Course —"))
    expect(at("audienceSentence(levels, picked)")).toBeGreaterThan(
      at("Target levels")
    )
    expect(at("Upload & target")).toBeGreaterThan(
      at("audienceSentence(levels, picked)")
    )
  })

  it("puts the estate-wide card above the grid of tenants", () => {
    expect(at("{ALL_INSTITUTIONS}")).toBeLessThan(at("institutions.map"))
    expect(code).toContain(
      'note="Every tenant on the platform · the level targeting below still applies at each"'
    )
  })

  it("keeps course and tutor on screen before a school is picked", () => {
    // They were hidden behind `singleSchool !== null &&`; the draft leaves
    // them drawn and says which choice is missing in the placeholder.
    expect(code).not.toMatch(/\{singleSchool !== null && \(/)
    expect(code).toContain("placeholder={coursePlaceholder(school)}")
    expect(code).toContain("placeholder={tutorPlaceholder(school)}")
  })

  it("only searches once a single school is picked", () => {
    expect(code).toContain('school !== null && courseSearch.trim() !== ""')
    expect(code).toContain('school !== null && tutorSearch.trim() !== ""')
    expect(code).toContain(
      "const school = singleSchool === null ? null : picked"
    )
  })

  it("picks a course and a tutor rather than writing them into the field", () => {
    // A picked course is an accent chip with a ✕; a picked tutor is a card
    // with Remove. Neither is typed back into the input it was searched in.
    expect(code).toContain("onClick={clearCourse}")
    expect(code).toContain("onClick={clearTutor}")
    expect(code).toMatch(/Remove\s*<\/button>/)
    expect(code).not.toContain("courseLabel ?? courseSearch")
    expect(code).not.toContain("tutorLabel ?? tutorSearch")
  })

  it("changing the school drops the course and the tutor with it", () => {
    expect(code).toMatch(
      /function pickInstitution\([\s\S]*?clearCourse\(\)\s+clearTutor\(\)/
    )
  })

  it("draws both no-match lines through their copy", () => {
    expect(code).toContain("empty={COURSE_NOT_IN_CATALOGUE}")
    expect(code).toContain("empty={tutorNoMatch(school)}")
  })

  it("leads the done card with the targeting", () => {
    expect(at("{doneSentence(levels, picked)}")).toBeLessThan(
      at("It appears in the library as")
    )
  })

  it("draws the four phases in the draft's own order (MI:1744-1871)", () => {
    expect(at('phase === "form"')).toBeLessThan(at('phase === "over"'))
    expect(at('phase === "over"')).toBeLessThan(at('phase === "stall"'))
    expect(at('phase === "stall"')).toBeLessThan(at('phase === "up"'))
  })

  it("draws each state's heading and controls", () => {
    expect(code).toContain("That file is too large")
    expect(code).toContain("{overLimitBody(file?.name ?? null)}")
    expect(code).toContain("Choose a smaller file")

    expect(code).toContain("The upload has stalled")
    expect(code).toContain("{STALLED_BODY}")
    expect(code).toContain("Retry the upload")
    expect(code).toContain("Close — check the shelf")

    expect(code).toContain("Uploading…")
    expect(code).toContain("{progressLine(percent)}")
    expect(code).toContain(
      "Transcoding starts automatically when the upload lands"
    )
  })

  it("moves the bar off the transport's own numbers (MI:1856)", () => {
    expect(code).toContain(
      "linear-gradient(90deg, var(--accent), var(--series2))"
    )
    expect(code).toContain('transition: "width .18s linear"')
    expect(code).toContain("aria-valuenow={percent}")
    expect(code).toContain("onProgress: (p)")
    // The percentage comes from the request, so nothing here counts seconds
    // into a width.
    expect(code).not.toMatch(/setInterval/)
  })

  it("leaves the canvas's demo chips behind", () => {
    // They exist so the draft can reach the other two states by hand.
    expect(code).not.toContain("demo · too large")
    expect(code).not.toContain("demo · stalled")
  })

  it("checks the size before spending anybody's bandwidth on a known no", () => {
    expect(code).toContain("if (file.size > UPLOAD_CEILING_BYTES)")
    expect(at("file.size > UPLOAD_CEILING_BYTES")).toBeLessThan(
      at("upload.mutate(")
    )
  })

  it("lands a server-side 413 on the same card", () => {
    expect(code).toContain('if (isRequestTooLarge(error)) setPhase("over")')
  })

  it("retries by sending the form again, and offers the shelf instead", () => {
    const stalled = code.slice(at("The upload has stalled"))

    expect(stalled.slice(0, stalled.indexOf("Retry the upload"))).toContain(
      "onClick={submit}"
    )
    expect(
      stalled.slice(
        stalled.indexOf("Retry the upload"),
        stalled.indexOf("Close — check the shelf")
      )
    ).toContain("onClick={onClose}")
  })

  it("drops the rejected file when asked for a smaller one (MI:7718)", () => {
    const over = code.slice(
      at("That file is too large"),
      at("Choose a smaller file")
    )

    expect(over).toContain("setFile(null)")
    expect(over).toContain('setPhase("form")')
  })

  it("puts the interim 'Uploading…' button label back where it is drawn", () => {
    // It stood on the submit button while there was no progress phase. There
    // is one now, and the drawn footer (MI:1836) has one label.
    expect(code).not.toContain("upload.isPending")
    expect(at("Upload & target")).toBeLessThan(at("That file is too large"))
  })
})
