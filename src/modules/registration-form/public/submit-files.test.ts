import { describe, expect, it, vi } from "vitest"

import type { Answer } from "@/modules/registration-form/components/field-renderer"
import { submitRegistration } from "@/modules/registration-form/public/submit-client"

/**
 * SENDING THE FILES — the half that was missing.
 *
 * Every seeded form carries four REQUIRED file fields (`f_photo`, `f_olevel`,
 * `f_birth`, `f_passport`), and the server reads a file field's answer as
 * nothing given unless an actual file arrived
 * (`RegistrationFormAnswerValidator:166`). The client sent only the name, in a
 * JSON body. So every public registration form refused its own submission, for
 * every school, with "Upload this file" and no way to satisfy it.
 */

const BASE = "https://kasu.qhub.localhost/api"
const CTX = { helpEmail: "admissions@kasu.edu.ng" }

const created = () => ({
  ok: true,
  status: 201,
  json: () =>
    Promise.resolve({
      data: {
        reference: "REG-2026-00042",
        matric: null,
        version: 2,
        submittedAt: "2026-10-22T13:30:00.000000Z",
        fees: [],
        feesRaised: false,
        codeApplied: false,
        codeVerdict: "",
        status: "AWAITING_PAYMENT",
        completedAt: null,
        ignoredFields: [],
      },
    }),
})

const photo = () =>
  new File([new Uint8Array([1, 2, 3])], "passport.jpg", { type: "image/jpeg" })

const send = async (answers: Map<number, Answer>) => {
  const fetcher = vi.fn().mockResolvedValue(created())

  await submitRegistration(
    BASE,
    "kasu",
    { version: 2, answers, code: null },
    CTX,
    fetcher
  )

  return fetcher.mock.calls[0][1]
}

describe("a submission carrying a file", () => {
  it("sends the bytes under the field's own id", async () => {
    const file = photo()
    const init = await send(new Map<number, Answer>([[12, file]]))

    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get("files[12]")).toBe(file)
  })

  it("sends the name beside the bytes", async () => {
    // The server: "A FILE BEATS A DECLARED ANSWER FOR THE SAME FIELD... the
    // canvas's own submission carries a file's NAME in the answer map, so a
    // faithful client sends both."
    const init = await send(new Map<number, Answer>([[12, photo()]]))

    expect((init.body as FormData).get("answers[12]")).toBe("passport.jpg")
  })

  it("leaves Content-Type to the runtime", async () => {
    // The boundary is part of that header and only the runtime knows it.
    // Setting it by hand produces a body the server cannot split — every field
    // would arrive missing, which reads as an empty submission rather than a
    // broken one.
    const init = await send(new Map<number, Answer>([[12, photo()]]))

    expect(init.headers["Content-Type"]).toBeUndefined()
    expect(init.headers.Accept).toBe("application/json")
  })

  it("carries the other answers too, not only the file", async () => {
    const init = await send(
      new Map<number, Answer>([
        [10, "KASU/2026/10234"],
        [12, photo()],
      ])
    )

    expect((init.body as FormData).get("answers[10]")).toBe("KASU/2026/10234")
    expect((init.body as FormData).get("version")).toBe("2")
  })

  it("sends a tick as a spelling the server reads as one", async () => {
    // A multipart body cannot carry a JSON boolean. `ticked()` reads "1",
    // "true" or "on"; it reads "0" as not a tick, which is what false means.
    const ticked = await send(
      new Map<number, Answer>([
        [12, photo()],
        [9, true],
      ])
    )
    const not = await send(
      new Map<number, Answer>([
        [12, photo()],
        [9, false],
      ])
    )

    expect((ticked.body as FormData).get("answers[9]")).toBe("1")
    expect((not.body as FormData).get("answers[9]")).toBe("0")
  })

  it("repeats the key for a multi-select, which is how PHP reads a list", async () => {
    const init = await send(
      new Map<number, Answer>([
        [12, photo()],
        [7, ["Physics", "Chemistry"]],
      ])
    )

    expect((init.body as FormData).getAll("answers[7][]")).toEqual([
      "Physics",
      "Chemistry",
    ])
  })

  it('leaves an unanswered field out rather than sending "null"', async () => {
    // An absent key is what the server reads as nothing given. The string
    // "null" would be an answer, and a four-character one at that.
    const init = await send(
      new Map<number, Answer>([
        [12, photo()],
        [8, null],
      ])
    )

    expect((init.body as FormData).has("answers[8]")).toBe(false)
  })

  it("sends the discount code when there is one", async () => {
    const fetcher = vi.fn().mockResolvedValue(created())

    await submitRegistration(
      BASE,
      "kasu",
      {
        version: 2,
        answers: new Map<number, Answer>([[12, photo()]]),
        code: "EARLY",
      },
      CTX,
      fetcher
    )

    expect((fetcher.mock.calls[0][1].body as FormData).get("code")).toBe(
      "EARLY"
    )
  })
})

describe("a submission carrying no file", () => {
  it("keeps the JSON body it always had", async () => {
    // Multipart only where it is needed: a form with no file has no reason to
    // need the server's string coercion, and JSON carries its booleans and
    // lists as themselves.
    const init = await send(new Map<number, Answer>([[10, "KASU/2026/10234"]]))

    expect(init.body).not.toBeInstanceOf(FormData)
    expect(init.headers["Content-Type"]).toBe("application/json")
    expect(JSON.parse(init.body as string)).toEqual({
      version: 2,
      answers: { "10": "KASU/2026/10234" },
    })
  })

  it("still sends a real boolean there", async () => {
    const init = await send(new Map<number, Answer>([[9, true]]))

    expect(JSON.parse(init.body as string).answers["9"]).toBe(true)
  })
})
