import { describe, expect, it, vi } from "vitest"

import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"
import type { Answer } from "@/modules/registration-form/components/field-renderer"
import {
  formRefusalSaid,
  submitRegistration,
  submitApplication,
} from "@/modules/registration-form/public/submit-client"

/**
 * SENDING A REGISTRATION — S9B.9.
 *
 * THE THREE KINDS OF NO ARE DRAWN IN DIFFERENT PLACES, so most of this file is
 * about keeping them apart: per-field refusals under their fields, a
 * form-level refusal as one banner, and a failed request as neither — a
 * student told "this form isn't published" because their connection dropped
 * would give up on a form that is open.
 */

const BASE = "https://kasu.qhub.localhost/api"

const CTX = { helpEmail: "admissions@kasu.edu.ng" }

const RECEIPT = {
  reference: "REG-2026-00042",
  matric: "KASU/2026/10234",
  version: 2,
  submittedAt: "2026-10-22T13:30:00.000000Z",
  fees: [],
  feesRaised: true,
  codeApplied: false,
  codeVerdict: "",
  status: "AWAITING_PAYMENT",
  completedAt: null,
  ignoredFields: [],
}

const created = (data: unknown) => ({
  ok: true,
  status: 201,
  json: () => Promise.resolve({ data }),
})

const refused = (error: unknown) => ({
  ok: false,
  status: 422,
  json: () => Promise.resolve({ error }),
})

const body = (
  over: Partial<Parameters<typeof submitRegistration>[2]> = {}
) => ({
  version: 2,
  answers: new Map<number, Answer>([[10, "KASU/2026/10234"]]),
  code: null,
  ...over,
})

describe("a registration that goes through", () => {
  it("hands back the receipt", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await expect(
      submitRegistration(BASE, "kasu", body(), CTX, fetcher)
    ).resolves.toEqual({ ok: true, receipt: RECEIPT })
  })

  it("posts to the slug's own submissions path", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitRegistration(BASE, "kasu", body(), CTX, fetcher)

    expect(fetcher.mock.calls[0][0]).toBe(
      "https://kasu.qhub.localhost/api/registration-form/kasu/submissions"
    )
    expect(fetcher.mock.calls[0][1].method).toBe("POST")
  })

  /**
   * THE WHOLE URL, COMPOSED WITH THE REAL RESOLVER — the prefix is the one
   * thing a test that hands in a base URL cannot catch. `routes/api.php`
   * mounts the public group as `v1` → `registration-form`, and the
   * submissions verb hangs off the slug.
   */
  it("posts to the versioned API prefix the routes are mounted under", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitRegistration(
      resolveApiBaseUrl("kasu.qhub.localhost"),
      "kasu",
      body(),
      CTX,
      fetcher
    )

    expect(fetcher.mock.calls[0][0]).toContain(
      "/api/v1/registration-form/kasu/submissions"
    )
  })

  /**
   * THE VERSION IS SENT, which keeps the promise that "students part-way
   * through finish on the version they started". Without it the endpoint
   * defaults to the live one, so a student who began before a republish would
   * be checked against a form they were never shown.
   */
  it("names the version the student was filling in", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitRegistration(BASE, "kasu", body({ version: 7 }), CTX, fetcher)

    expect(JSON.parse(fetcher.mock.calls[0][1].body).version).toBe(7)
  })

  it("sends the answers keyed by field id", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitRegistration(
      BASE,
      "kasu",
      body({
        answers: new Map<number, Answer>([
          [10, "KASU/2026/10234"],
          [20, ["A", "B"]],
          [99, true],
        ]),
      }),
      CTX,
      fetcher
    )

    expect(JSON.parse(fetcher.mock.calls[0][1].body).answers).toEqual({
      "10": "KASU/2026/10234",
      "20": ["A", "B"],
      "99": true,
    })
  })

  /** A code is sent only when there is one; the key is absent otherwise. */
  it("sends a discount code only when the student typed one", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitRegistration(BASE, "kasu", body(), CTX, fetcher)

    expect(JSON.parse(fetcher.mock.calls[0][1].body)).not.toHaveProperty("code")

    await submitRegistration(
      BASE,
      "kasu",
      body({ code: "EARLY10" }),
      CTX,
      fetcher
    )

    expect(JSON.parse(fetcher.mock.calls[1][1].body).code).toBe("EARLY10")
  })

  /**
   * A 201 THIS CLIENT CANNOT READ IS NOT A REGISTRATION IT CAN SHOW.
   * `reference` is the one key the done screen cannot do without — it is what
   * a student quotes to the registry.
   */
  it("refuses to treat an unreadable 201 as a receipt", async () => {
    for (const data of [undefined, null, "ok", 7, {}, { reference: 42 }]) {
      const fetcher = vi.fn().mockResolvedValue(created(data))

      await expect(
        submitRegistration(BASE, "kasu", body(), CTX, fetcher)
      ).resolves.toEqual({ ok: false, kind: "unreachable" })
    }
  })
})

describe("answers that need fixing", () => {
  /**
   * KEYED BY FIELD, because that is how the caller draws them — each in its
   * own field's error slot, which is where the inline check already puts the
   * same codes.
   */
  it("keys each refusal to its field", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      refused({
        code: "ANSWERS_NEED_FIXING",
        fields: [
          { fieldId: 10, code: "MATRIC_FORMAT" },
          { fieldId: 20, code: "LENGTH_ABOVE_MAXIMUM" },
        ],
      })
    )

    const outcome = await submitRegistration(BASE, "kasu", body(), CTX, fetcher)

    expect(outcome).toEqual({
      ok: false,
      kind: "fields",
      refusals: new Map([
        [10, { fieldId: 10, code: "MATRIC_FORMAT" }],
        [20, { fieldId: 20, code: "LENGTH_ABOVE_MAXIMUM" }],
      ]),
    })
  })

  it("carries each refusal's operands through", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      refused({
        code: "ANSWERS_NEED_FIXING",
        fields: [
          {
            fieldId: 30,
            code: "ADMISSION_RECORD_DISAGREES",
            lockedKey: "faculty",
            recordValue: "Science",
          },
        ],
      })
    )

    const outcome = await submitRegistration(BASE, "kasu", body(), CTX, fetcher)

    expect(
      outcome.ok === false && outcome.kind === "fields"
        ? outcome.refusals.get(30)
        : null
    ).toMatchObject({ recordValue: "Science" })
  })

  /** A row with no usable field id is dropped rather than keyed to NaN. */
  it("drops a row it cannot key to a field", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      refused({
        code: "ANSWERS_NEED_FIXING",
        fields: [
          { fieldId: 10, code: "REQUIRED" },
          { fieldId: "abc", code: "REQUIRED" },
          { fieldId: 0, code: "REQUIRED" },
          { fieldId: 11 },
          null,
          "nonsense",
        ],
      })
    )

    const outcome = await submitRegistration(BASE, "kasu", body(), CTX, fetcher)

    expect(
      outcome.ok === false && outcome.kind === "fields"
        ? [...outcome.refusals.keys()]
        : null
    ).toEqual([10])
  })

  it("survives an ANSWERS_NEED_FIXING with no fields at all", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(refused({ code: "ANSWERS_NEED_FIXING" }))

    const outcome = await submitRegistration(BASE, "kasu", body(), CTX, fetcher)

    expect(outcome).toEqual({
      ok: false,
      kind: "fields",
      refusals: new Map(),
    })
  })
})

describe("a refusal about the whole form", () => {
  it("names the matric number that has already registered", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(refused({ code: "ALREADY_REGISTERED" }))

    await expect(
      submitRegistration(BASE, "kasu", body(), CTX, fetcher)
    ).resolves.toEqual({
      ok: false,
      kind: "form",
      said: "A registration with this matric number was already submitted. Contact the registry to change it.",
    })
  })

  /**
   * THE WINDOW STATES REUSE THE NOTICE CARDS' OWN SENTENCES. A student who was
   * filling the form in when it closed is being told the thing the closed card
   * tells a student who arrives after — one fact, one set of words.
   */
  it("tells a student whose window closed what the closed card says", () => {
    expect(
      formRefusalSaid(
        "CLOSED",
        { closesOn: "2026-11-15", lateUntil: null },
        CTX
      )
    ).toBe(
      "Registration closed on 15 Nov 2026. Late registration goes through the registry — contact admissions@kasu.edu.ng."
    )
  })

  it("tells a student who arrived early when to come back", () => {
    expect(
      formRefusalSaid(
        "BEFORE_OPENING",
        { opensOn: "2026-10-01", closesOn: "2026-11-15", lateUntil: null },
        CTX
      )
    ).toBe(
      "Registration opens 1 Oct 2026. Come back from 1 Oct 2026. It closes 15 Nov 2026."
    )
  })

  it("names the late day where a late window extended the form", () => {
    expect(
      formRefusalSaid(
        "CLOSED",
        { closesOn: "2026-11-15", lateUntil: "2026-11-30" },
        { helpEmail: null }
      )
    ).toBe(
      "Registration closed on 30 Nov 2026. Late registration goes through the registry."
    )
  })

  it("says the form is not published", () => {
    expect(formRefusalSaid("FORM_NOT_PUBLISHED", {}, CTX)).toBe(
      "Registration isn't open yet. This form hasn't been published. Check back soon, or contact the registry."
    )
  })

  /**
   * AND A CODE THIS CLIENT DOES NOT KNOW GETS THE CATCH-ALL, which says their
   * answers are safe — true of every refusal here, because the answers are
   * still on the device.
   */
  it("does not invent a reason for a code it does not know", () => {
    const said = formRefusalSaid("SOMETHING_A_LATER_SERVER_ADDED", {}, CTX)

    expect(said).toBe(
      "This registration didn't go through. Check it and try again — your answers are saved on this device."
    )
  })

  /** An operand that is not a date does not become one. */
  it("ignores operands of the wrong kind", () => {
    expect(
      formRefusalSaid("CLOSED", { closesOn: 42 }, { helpEmail: null })
    ).toBe(
      "Registration closed on . Late registration goes through the registry."
    )
  })
})

describe("a request that did not get an answer", () => {
  /**
   * NOT DRAWN AS A REFUSAL. A student told "this form isn't published" because
   * their connection dropped would give up on a form that is open.
   */
  it("reads a thrown fetch as unreachable", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"))

    await expect(
      submitRegistration(BASE, "kasu", body(), CTX, fetcher)
    ).resolves.toEqual({ ok: false, kind: "unreachable" })
  })

  it("reads an unparseable body as unreachable", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.reject(new SyntaxError("Unexpected token <")),
    })

    await expect(
      submitRegistration(BASE, "kasu", body(), CTX, fetcher)
    ).resolves.toEqual({ ok: false, kind: "unreachable" })
  })

  it("reads a refusal with no envelope as unreachable", async () => {
    for (const error of [undefined, null, "nope", 7, {}, { code: 9 }]) {
      const fetcher = vi.fn().mockResolvedValue(refused(error))

      await expect(
        submitRegistration(BASE, "kasu", body(), CTX, fetcher)
      ).resolves.toEqual({ ok: false, kind: "unreachable" })
    }
  })
})

/**
 * THE FILES THEMSELVES — B209 §4 ask 5, "lift the renderer's" upload.
 *
 * The endpoint reads `files` with `$request->file('files')` keyed by field id
 * and overwrites that key's answer with the UploadedFile, so these assertions
 * are on the wire names as much as the contents: a part called anything else
 * arrives as nothing, the server sees a file field with no file, and the
 * student is refused for a required field they answered.
 */
describe("a registration that carries files", () => {
  const scan = () =>
    new File([new Uint8Array(1200)], "olevel.pdf", { type: "application/pdf" })

  const sent = async (
    over: Partial<Parameters<typeof submitRegistration>[2]>
  ) => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitRegistration(BASE, "kasu", body(over), CTX, fetcher)

    return fetcher.mock.calls[0][1]
  }

  /*
   * THE JSON PATH IS UNTOUCHED, and this is the test that keeps it so. Most
   * forms have no file field, and a multipart body would coerce their ticked
   * consent to the string "true" for no gain at all.
   */
  it("still sends JSON where the form has no files", async () => {
    const init = await sent({})

    expect(typeof init.body).toBe("string")
    expect(init.headers["Content-Type"]).toBe("application/json")
    expect(JSON.parse(init.body as string)).toEqual({
      version: 2,
      answers: { "10": "KASU/2026/10234" },
    })
  })

  it("sends JSON where a files map was handed in empty", async () => {
    const init = await sent({ files: new Map() })

    expect(typeof init.body).toBe("string")
    expect(init.headers["Content-Type"]).toBe("application/json")
  })

  it("switches to multipart once there is a file", async () => {
    const init = await sent({ files: new Map([[12, scan()]]) })

    expect(init.body).toBeInstanceOf(FormData)
  })

  /*
   * NO `Content-Type` OF OUR OWN. The boundary is part of the header and only
   * the body knows it; naming the type here without the boundary makes every
   * part unparseable, and the server sees a submission with no answers at all.
   */
  it("leaves the content type to the body, which carries the boundary", async () => {
    const init = await sent({ files: new Map([[12, scan()]]) })

    expect(init.headers["Content-Type"]).toBeUndefined()
    expect(init.headers.Accept).toBe("application/json")
  })

  it("names each file part for its own field", async () => {
    const one = scan()
    const two = new File([new Uint8Array(10)], "photo.jpg", {
      type: "image/jpeg",
    })

    const init = await sent({
      files: new Map([
        [12, one],
        [13, two],
      ]),
    })
    const form = init.body as FormData

    /*
     * BY NAME, SIZE AND TYPE, not by identity: `append` with a filename wraps
     * the file in a fresh `File`, so the part is an equal file and not the
     * same object. What has to survive is what the server reads off it.
     */
    const part = (key: string) => {
      const found = form.get(key)

      expect(found).toBeInstanceOf(File)

      const file = found as File

      return { name: file.name, size: file.size, type: file.type }
    }

    expect(part("files[12]")).toEqual({
      name: "olevel.pdf",
      size: 1200,
      type: "application/pdf",
    })
    expect(part("files[13]")).toEqual({
      name: "photo.jpg",
      size: 10,
      type: "image/jpeg",
    })
    expect(one.name).toBe("olevel.pdf")
    expect(two.name).toBe("photo.jpg")
  })

  /*
   * THE NAME STILL RIDES IN `answers`. The controller overwrites that key with
   * the UploadedFile, so the file wins where both are present — but the answer
   * row is what keeps the name, and a form sent without it would store a file
   * nobody can label.
   */
  it("sends the file's name as the answer beside the bytes", async () => {
    const init = await sent({
      answers: new Map<number, Answer>([
        [10, "KASU/2026/10234"],
        [12, "olevel.pdf"],
      ]),
      files: new Map([[12, scan()]]),
    })
    const form = init.body as FormData

    expect(form.get("answers[12]")).toBe("olevel.pdf")
    expect(form.get("answers[10]")).toBe("KASU/2026/10234")
  })

  it("carries the version and the applied code across", async () => {
    const init = await sent({ code: "EARLY25", files: new Map([[12, scan()]]) })
    const form = init.body as FormData

    expect(form.get("version")).toBe("2")
    expect(form.get("code")).toBe("EARLY25")
  })

  it("sends no code part where none was applied", async () => {
    const init = await sent({ code: null, files: new Map([[12, scan()]]) })

    expect((init.body as FormData).has("code")).toBe(false)
  })

  /*
   * BRACKETS ARE WHAT MAKE A LIST A LIST. Without them PHP keeps only the last
   * value, so a student who ticked three boxes would have submitted one — and
   * the shape check would then refuse a `checks` answer that is not an array.
   */
  it("sends a list answer as a list, one part per chosen option", async () => {
    const init = await sent({
      answers: new Map<number, Answer>([
        [14, ["Mathematics", "English", "Biology"]],
      ]),
      files: new Map([[12, scan()]]),
    })
    const form = init.body as FormData

    expect(form.getAll("answers[14][]")).toEqual([
      "Mathematics",
      "English",
      "Biology",
    ])
    expect(form.has("answers[14]")).toBe(false)
  })

  it("sends an empty list as no parts rather than a blank one", async () => {
    const init = await sent({
      answers: new Map<number, Answer>([[14, []]]),
      files: new Map([[12, scan()]]),
    })
    const form = init.body as FormData

    expect(form.getAll("answers[14][]")).toEqual([])
    expect(form.has("answers[14]")).toBe(false)
  })

  /*
   * A TICKED BOX SURVIVES THE CONVERSION. `ticked()` is
   * `FILTER_VALIDATE_BOOLEAN`, which reads "true" as true and "false" as
   * false — so consent, which every form carries, still arrives.
   */
  it.each([
    [true, "true"],
    [false, "false"],
  ])("sends a ticked box (%s) as %s", async (answer, wire) => {
    const init = await sent({
      answers: new Map<number, Answer>([[99, answer]]),
      files: new Map([[12, scan()]]),
    })

    expect((init.body as FormData).get("answers[99]")).toBe(wire)
  })

  /*
   * BLANK, NOT ABSENT. The validator reads blank as nothing given and refuses
   * a required field — the same answer it gives for `null` on the JSON path.
   * Omitting the part would make a cleared answer and an unreached field
   * indistinguishable.
   */
  it("sends a cleared answer as a blank part", async () => {
    const init = await sent({
      answers: new Map<number, Answer>([[12, null]]),
      files: new Map([[12, scan()]]),
    })
    const form = init.body as FormData

    expect(form.has("answers[12]")).toBe(true)
    expect(form.get("answers[12]")).toBe("")
  })

  it("hands back the receipt from a multipart submission", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await expect(
      submitRegistration(
        BASE,
        "kasu",
        body({ files: new Map([[12, scan()]]) }),
        CTX,
        fetcher
      )
    ).resolves.toEqual({ ok: true, receipt: RECEIPT })
  })

  it("posts to the same path as a submission with no files", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitRegistration(
      BASE,
      "kasu",
      body({ files: new Map([[12, scan()]]) }),
      CTX,
      fetcher
    )

    expect(fetcher.mock.calls[0][0]).toBe(
      "https://kasu.qhub.localhost/api/registration-form/kasu/submissions"
    )
    expect(fetcher.mock.calls[0][1].method).toBe("POST")
  })
})

/**
 * B209 §5 · THE ADMISSION APPLICATION'S OWN SUBMIT.
 *
 * ⚠ THE REFUSAL PATHS ARE THE POINT. The two submits share one function, so a
 * regression that broke the application's per-field lines would break the
 * registration form's too — and the other way round. These cases assert the
 * sharing holds rather than re-testing each branch twice.
 */
describe("B209 · submitting an admission application", () => {
  const applied = (over: Record<string, unknown> = {}) => ({
    version: 2,
    answers: new Map<number, Answer>([[10, "Okafor"]]),
    ...over,
  })

  it("posts to the portal's own address, not a public one", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitApplication(BASE, "tok-123", applied(), CTX, fetcher)

    expect(fetcher.mock.calls[0][0]).toBe(
      `${BASE}/admissions/applications/form`
    )

    /*
     * NOTHING NAMES THE SCHOOL IN THE PATH — the host does, as it does for
     * every signed-in read. Asserted on the path rather than the whole URL,
     * because `BASE` is `https://kasu.qhub.localhost/api` and a check against
     * the URL would be satisfied by the host label it already carries.
     */
    expect(String(fetcher.mock.calls[0][0]).slice(BASE.length)).toBe(
      "/admissions/applications/form"
    )
  })

  it("sends the applicant's token", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitApplication(BASE, "tok-123", applied(), CTX, fetcher)

    expect(fetcher.mock.calls[0][1].headers).toMatchObject({
      Authorization: "Bearer tok-123",
    })
  })

  /** An application raises no fees, so there is no price for a code. */
  it("never sends a discount code", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitApplication(BASE, "tok-123", applied(), CTX, fetcher)

    expect(JSON.parse(fetcher.mock.calls[0][1].body)).not.toHaveProperty("code")
  })

  it("hands back the receipt", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await expect(
      submitApplication(BASE, "tok-123", applied(), CTX, fetcher)
    ).resolves.toEqual({ ok: true, receipt: RECEIPT })
  })

  /* The shared refusal paths, asserted through the application's door. */
  it("paints per-field lines from ANSWERS_NEED_FIXING", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      refused({
        code: "ANSWERS_NEED_FIXING",
        fields: [{ fieldId: 10, said: "Enter your surname." }],
      })
    )

    const outcome = await submitApplication(
      BASE,
      "tok-123",
      applied(),
      CTX,
      fetcher
    )

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.kind).toBe("fields")
  })

  it("reads an unreachable server as unreachable", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("offline"))

    await expect(
      submitApplication(BASE, "tok-123", applied(), CTX, fetcher)
    ).resolves.toEqual({ ok: false, kind: "unreachable" })
  })

  /** Files go as multipart, where naming a Content-Type breaks the parts. */
  it("sends files as multipart with the token still on", async () => {
    const fetcher = vi.fn().mockResolvedValue(created(RECEIPT))

    await submitApplication(
      BASE,
      "tok-123",
      applied({
        files: new Map([
          [11, new File(["x"], "result.pdf", { type: "application/pdf" })],
        ]),
      }),
      CTX,
      fetcher
    )

    const init = fetcher.mock.calls[0][1]

    expect(init.headers).toMatchObject({ Authorization: "Bearer tok-123" })
    expect(init.headers).not.toHaveProperty("Content-Type")
    expect(init.body).toBeInstanceOf(FormData)
  })
})

/**
 * ===================================================================
 * THE TWO B224 REFUSALS THE MAPPER THROWS — asks 3 and 4.3
 * ===================================================================
 * ⚠ THESE ARRIVE AS FORM-LEVEL CODES, WHICH IS THE WHOLE POINT. Both sentences
 * were added to the per-FIELD table, where neither can ever be reached: the
 * mapper throws them bare, after the submission is stored, when the per-field
 * refusal pass is over. So the applicant read the catch-all — "This
 * registration didn't go through" — about an application, for a refusal whose
 * sentence Design had already written.
 *
 * Each case asserts the ruled sentence AND that it is not the fallback, since
 * the fallback is a plausible-looking string that would pass a weaker check.
 */
describe("the refusals the application's write raises", () => {
  const FALLBACK =
    "This registration didn't go through. Check it and try again — your answers are saved on this device."

  it("draws B224 ask 3's sentence for a mode the school does not offer", () => {
    const said = formRefusalSaid("MODE_OF_STUDY_NOT_OFFERED", {}, CTX)

    expect(said).toBe("That mode of study isn't one this school offers.")
    expect(said).not.toBe(FALLBACK)
  })

  it("draws B224 ask 4.3's sentence for a term outside the session", () => {
    const said = formRefusalSaid("START_TERM_NOT_IN_SESSION", {}, CTX)

    expect(said).toBe("That start term isn't one of this session's semesters.")
    expect(said).not.toBe(FALLBACK)
  })

  it("still falls back for a code nobody has drawn a sentence for", () => {
    expect(formRefusalSaid("SOMETHING_NOBODY_DREW", {}, CTX)).toBe(FALLBACK)
  })
})
