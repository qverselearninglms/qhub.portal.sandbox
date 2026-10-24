import { describe, expect, it } from "vitest"

import {
  attendanceLine,
  attendancePromise,
  byline,
  catchUp,
  endedAtLine,
  ENDED_PROCESSING,
  headerFor,
  MISSED_TITLE,
  missedBody,
  NO_JUMP_POINTS,
  NO_REGISTER_LINE,
  NOT_AVAILABLE,
  notStartedYet,
  recordingUnavailable,
  watchedSoFar,
} from "@/modules/learn/data/broadcastCopy"

/**
 * THE DRAWN COPY, PINNED BY EQUALITY.
 *
 * Every string here is quoted from
 * `qhub_handoff/b126/Broadcast Lectures.dc.html` at the line named in the
 * case. Asserted with `toBe` and not `toContain`, because this copy has been
 * revised three times — B120, B125, B126 — always in words and never in
 * structure, so a substring match would have passed every one of those
 * revisions while showing the student the previous wording.
 */

describe("2a · waiting (canvas L76, L78)", () => {
  it("draws the headline with the lecturer's short rendering", () => {
    expect(notStartedYet("Dr. Adebayo")).toBe(
      "Dr. Adebayo hasn't started yet. This page goes live by itself — no need to refresh."
    )
  })

  it("keeps a subject in the sentence when there is no name", () => {
    /*
     * "hasn't started yet" with a gap in front of it reads as a rendering bug,
     * so the lecture becomes the subject. Note the apostrophe is ASCII U+0027
     * throughout 2a–2e — only 2c and 2e use typographic quotes, and only
     * around question text.
     */
    expect(notStartedYet(null)).toBe(
      "This lecture hasn't started yet. This page goes live by itself — no need to refresh."
    )
  })

  it("draws the byline with the FULL rendering, not the short one", () => {
    // Canvas L78: "Dr. T. Adebayo · Broadcast lecture · 24,180 students".
    // The initial is what makes this the full rendering, and the thousands
    // separator is drawn.
    expect(byline("Dr. T. Adebayo", true, 24180)).toBe(
      "Dr. T. Adebayo · Broadcast lecture · 24,180 students"
    )
  })

  it("does not leave a gap where a missing lecturer would be", () => {
    expect(byline(null, true, 24180)).toBe(
      "Broadcast lecture · 24,180 students"
    )
  })

  it("names the class a live class below the broadcast threshold", () => {
    expect(byline("Dr. T. Adebayo", false, 120)).toBe(
      "Dr. T. Adebayo · Live class · 120 students"
    )
  })

  it("takes the attendance threshold from the payload, not the drawing", () => {
    /*
     * The canvas draws ten. The fixture uses 25 so a surface reading its own
     * constant fails — three of them hardcode "10 minutes" in prose today.
     */
    expect(attendancePromise(10)).toBe(
      "Watch at least 10 minutes live to be marked present. The recording doesn't count."
    )
    expect(attendancePromise(25)).toBe(
      "Watch at least 25 minutes live to be marked present. The recording doesn't count."
    )
  })
})

describe("2b · live (canvas L93)", () => {
  it("draws the attendance strip", () => {
    expect(watchedSoFar(6, 10)).toBe("6 of 10 min watched live")
  })
})

describe("2c · ended (canvas L107)", () => {
  it("promises a notification, not a location", () => {
    /*
     * B126 §4 settled this against Student Mobile v3's "The recording will be
     * on the course page in about 20 minutes": B120 §4's retry path depends on
     * a notification existing, so the notification wording is the one that
     * ships.
     */
    expect(ENDED_PROCESSING.title).toBe("Thanks for watching")
    expect(ENDED_PROCESSING.body).toBe(
      "The recording is processing — usually about 20 minutes. We'll notify you when it's ready."
    )
    expect(ENDED_PROCESSING.body).not.toContain("course page")
  })

  it("draws the ended clock as an eyebrow", () => {
    expect(endedAtLine("10:58")).toBe("LECTURE ENDED · 10:58")
  })
})

describe("2d · missed (canvas L117)", () => {
  it("draws the headline and the body as two nodes", () => {
    // They are separate nodes on the canvas, which is why the body opens with
    // a bracketed date rather than a capital.
    expect(MISSED_TITLE).toBe("You missed this lecture live")
    expect(missedBody("14 Oct, 10:00")).toBe(
      "(14 Oct, 10:00). Watching the recording doesn't count toward attendance — but your lecturer can see that you watched it."
    )
  })
})

describe("2e · the recording that never arrives (canvas L133, L134)", () => {
  it("draws the same title and body as the Missed screen", () => {
    // B125 §5: "Title and body: the same as Missed." One state, two screens.
    const { title, body } = recordingUnavailable("Dr. Adebayo")

    expect(title).toBe("The recording isn't available")
    expect(body).toBe(
      "Something went wrong while preparing this lecture's recording. Dr. Adebayo has been told. The answered questions are still listed below."
    )
  })

  it("still says somebody was told when the name is missing", () => {
    expect(recordingUnavailable(null).body).toContain(
      "Your lecturer has been told."
    )
  })

  it("asks for a catch-up in B120 §4's words, which B126 confirmed", () => {
    /*
     * "If you need THIS LECTURE", not "If you need it" — the canvas drew the
     * shorter form until B126's smaller rulings settled B120 §4's wording and
     * corrected the canvas. Pinned because the two are one word apart and the
     * wrong one passes any substring check.
     */
    expect(catchUp("Dr. Adebayo")).toBe(
      "You missed this lecture live. If you need this lecture, ask Dr. Adebayo about a catch-up."
    )
    expect(catchUp("Dr. Adebayo")).not.toContain("If you need it")
  })

  it("falls back to a common noun rather than dropping the ask", () => {
    expect(catchUp(null)).toBe(
      "You missed this lecture live. If you need this lecture, ask your lecturer about a catch-up."
    )
  })

  it("says why there are no jump points", () => {
    expect(NO_JUMP_POINTS).toBe(
      "No jump points — there's no recording to jump into."
    )
  })
})

describe("the attendance card · B126 §2's table", () => {
  it("draws present with the course it counts toward", () => {
    expect(
      attendanceLine("present", 41, 10, "10:14", "GST 101", false)
    ).toEqual({
      title: "Marked present",
      body: "You watched 41 minutes live · present from 10:14. It's on your attendance for GST 101.",
    })
  })

  it("swaps the tail when the recording failed, so it reads as unaffected", () => {
    // Canvas L141. The swap exists so a broken recording is not read as having
    // cost the student their attendance.
    expect(
      attendanceLine("present", 41, 10, "10:14", "GST 101", true)?.body
    ).toBe(
      "You watched 41 minutes live · present from 10:14. Your attendance isn't affected."
    )
  })

  it("draws LATE as present and late, never as missed", () => {
    const line = attendanceLine("late", 37, 10, "10:21", "GST 101", false)

    expect(line?.title).toBe("Marked present · late")
    expect(line?.title).toContain("present")
    expect(line?.body).toBe("You joined at 10:21 · 37 minutes watched live.")
  })

  it("draws a short watch without accusing the student", () => {
    expect(attendanceLine("short", 6, 10, null, "GST 101", false)?.body).toBe(
      "You watched 6 of the 10 minutes needed live. If something stopped you, tell your lecturer — they can correct the register with a reason."
    )
  })

  it("draws NO CARD AT ALL where the class took no register", () => {
    /*
     * The ruling, not an omission: B125 §2 gives a null verdict "no attendance
     * card at all", because "never show it as missed, and never imply credit
     * was earned" rules out both neighbouring cards. The line replaces it.
     */
    expect(attendanceLine("none", 0, 10, null, "GST 101", false)).toBeNull()
    expect(NO_REGISTER_LINE).toBe("This lecture didn't take attendance.")
  })

  it("says it is still working the verdict out", () => {
    expect(
      attendanceLine("pending", 0, 10, null, "GST 101", false)?.title
    ).toBe("Working out your attendance…")
  })
})

describe("the header, and the refusal", () => {
  it("names a recording on the two screens that are about one", () => {
    expect(headerFor("missed")).toBe("Lecture recording")
    expect(headerFor("unavailable")).toBe("Lecture recording")
  })

  it("names the class on the three that are about the class", () => {
    for (const screen of ["waiting", "live", "ended"] as const) {
      expect(headerFor(screen)).toBe("Live lecture")
    }
  })

  it("refuses a lecture that is not the student's, with a way back", () => {
    // B125 §1, drawn in 2f's last frame. A page, not a blank screen.
    expect(NOT_AVAILABLE.title).toBe("This lecture isn't available to you")
    expect(NOT_AVAILABLE.body).toBe(
      "It may have been cancelled, or it's for a course you're not registered on."
    )
    expect(NOT_AVAILABLE.action).toBe("Back to Learn")
  })
})
