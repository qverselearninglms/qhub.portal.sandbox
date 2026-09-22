import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  DOUBLE_BOOKING_LINE,
  SAVE_FAILED_LINE,
  scheduleSaveFailureLine,
} from "./ScheduleFormDialog"

/**
 * The schedule dialog's save-failure band (UX-01).
 *
 * The band had two failure lines and one hole. A 409 is named ("This venue or
 * lecturer is already booked for that day and time."), the server's own words
 * are shown when it sent any, and everything else fell through to "An error
 * occurred" — which named neither what had failed nor what to do next. The
 * portal already ships a line for exactly this, beside the paper builder's
 * save, so the band reuses it rather than inventing a third one.
 */

/** The shape `apiClient` normalises a failure into (`ApiClientError`). */
function apiError(
  status: number,
  body: Record<string, unknown> = {},
  message = "Server error (500)"
) {
  return { message, status, data: body }
}

describe("scheduleSaveFailureLine", () => {
  it("says nothing while neither save has failed", () => {
    expect(scheduleSaveFailureLine(undefined)).toBeNull()
    expect(scheduleSaveFailureLine(null)).toBeNull()
  })

  it("names the double booking the API refuses with a 409", () => {
    expect(scheduleSaveFailureLine(apiError(409, {}, "Conflict"))).toBe(
      "This venue or lecturer is already booked for that day and time."
    )
  })

  it("names it in our words even when the 409 carried the server's", () => {
    // The 409 is the one refusal we say better than the API does, so its own
    // message is deliberately not shown.
    expect(
      scheduleSaveFailureLine(
        apiError(409, { message: "Schedule conflict detected." }, "Conflict")
      )
    ).toBe(DOUBLE_BOOKING_LINE)
  })

  it("shows what the server said, from the body or the envelope", () => {
    expect(
      scheduleSaveFailureLine(
        apiError(
          422,
          { message: "The end time must be after the start time." },
          "Unprocessable Content"
        )
      )
    ).toBe("The end time must be after the start time.")

    expect(
      scheduleSaveFailureLine(
        apiError(
          403,
          {
            error: {
              code: "MISSING_PERMISSION",
              message: "Missing permission: timetable.manage",
            },
          },
          "Forbidden"
        )
      )
    ).toBe("Missing permission: timetable.manage")
  })

  it("falls back to the portal's ruled line when the API gave no words", () => {
    for (const failure of [
      apiError(500, {}, "Server error (500)"),
      apiError(400, {}, "Bad Request"),
      apiError(503, {}, "Service Unavailable"),
    ]) {
      expect(scheduleSaveFailureLine(failure)).toBe(
        "That could not be saved just now — try again."
      )
    }
  })

  it("never shows the HTTP status text or the old undesigned fallback", () => {
    const shown = [
      apiError(500, {}, "Server error (500)"),
      apiError(409, {}, "Conflict"),
      apiError(400, {}, "Bad Request"),
    ].map((failure) => scheduleSaveFailureLine(failure))

    expect(shown).not.toContain("Server error (500)")
    expect(shown).not.toContain("Conflict")
    expect(shown).not.toContain("Bad Request")
    expect(shown).not.toContain("An error occurred")
  })

  it("lets a failure that never reached the server speak", () => {
    // No status: the network's own words, or one of ours.
    expect(scheduleSaveFailureLine({ message: "Network Error" })).toBe(
      "Network Error"
    )
  })
})

describe("the ruled line", () => {
  it("is the portal's, verbatim", () => {
    expect(SAVE_FAILED_LINE).toBe(
      "That could not be saved just now — try again."
    )
  })
})

describe("the band in the dialog", () => {
  const dialog = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/timetable/components/ScheduleFormDialog.tsx"
    ),
    "utf8"
  )

  it("renders the line this file tests, and holds no second copy of it", () => {
    expect(dialog).toContain(
      "const saveFailure = scheduleSaveFailureLine(\n    createMutation.error ?? updateMutation.error\n  )"
    )
    expect(dialog).toContain("{saveFailure}")

    // One place each string is written: the two exported constants.
    expect(dialog.split(SAVE_FAILED_LINE)).toHaveLength(2)
    expect(dialog.split(DOUBLE_BOOKING_LINE)).toHaveLength(2)
  })
})
