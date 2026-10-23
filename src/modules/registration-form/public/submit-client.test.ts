import { describe, expect, it, vi } from "vitest"

import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"
import type { Answer } from "@/modules/registration-form/components/field-renderer"
import {
  formRefusalSaid,
  submitRegistration,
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
