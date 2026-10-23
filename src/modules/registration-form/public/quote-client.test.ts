import { describe, expect, it, vi } from "vitest"

import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"
import type { Answer } from "@/modules/registration-form/components/field-renderer"
import { fetchQuote } from "@/modules/registration-form/public/quote-client"

/**
 * WHAT WILL THIS REGISTRATION COST — S9B.8.
 *
 * THE OUTCOMES ARE KEPT APART because they are drawn in different places: a
 * refusal is one banner, a 429 is a "try again in a moment", and an
 * unreachable server must be neither — a student told "registration closed"
 * because their connection dropped would give up on a form that is open.
 */

const BASE = "https://kasu.qhub.localhost/api/v1"

const QUOTE = {
  quotable: true,
  version: 3,
  assumed: false,
  fees: [
    {
      feeTypeId: 1,
      name: "Registration fee",
      amount: "7500.00",
      amountMinor: 750000,
      baseMinor: 750000,
      dueDate: "2026-11-15",
      stage: "form",
      destination: "SCHOOL",
      adjustments: [],
    },
  ],
  payees: [
    {
      destination: "SCHOOL",
      position: 1,
      of: 1,
      total: "7500.00",
      totalMinor: 750000,
    },
  ],
  code: { verdict: "CODE_EMPTY", usable: false },
}

const answered = (data: unknown) => ({
  ok: true,
  status: 200,
  json: () => Promise.resolve({ data }),
})

const body = (over: Partial<Parameters<typeof fetchQuote>[2]> = {}) => ({
  answers: new Map<number, Answer>([[10, "Science"]]),
  code: null,
  ...over,
})

describe("asking what it costs", () => {
  it("hands back the quote", async () => {
    const fetcher = vi.fn().mockResolvedValue(answered(QUOTE))

    await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
      ok: true,
      quote: QUOTE,
    })
  })

  /** The prefix is the one thing a test that hands in a base URL cannot catch. */
  it("posts to the versioned prefix the route is mounted under", async () => {
    const fetcher = vi.fn().mockResolvedValue(answered(QUOTE))

    await fetchQuote(
      resolveApiBaseUrl("kasu.qhub.localhost"),
      "kasu",
      body(),
      fetcher
    )

    expect(fetcher.mock.calls[0][0]).toContain(
      "/api/v1/registration-form/kasu/quote"
    )
  })

  it("sends the answers keyed by field id", async () => {
    const fetcher = vi.fn().mockResolvedValue(answered(QUOTE))

    await fetchQuote(
      BASE,
      "kasu",
      body({
        answers: new Map<number, Answer>([
          [10, "Science"],
          [20, "200"],
        ]),
      }),
      fetcher
    )

    expect(JSON.parse(fetcher.mock.calls[0][1].body).answers).toEqual({
      "10": "Science",
      "20": "200",
    })
  })

  it("sends a code only when the student typed one", async () => {
    const fetcher = vi.fn().mockResolvedValue(answered(QUOTE))

    await fetchQuote(BASE, "kasu", body(), fetcher)

    expect(JSON.parse(fetcher.mock.calls[0][1].body)).not.toHaveProperty("code")

    await fetchQuote(BASE, "kasu", body({ code: "EARLY10" }), fetcher)

    expect(JSON.parse(fetcher.mock.calls[1][1].body).code).toBe("EARLY10")
  })

  /**
   * `quotable` IS THE KEY IT CANNOT DO WITHOUT: every other field is
   * meaningless without knowing whether the server could work the figures out.
   */
  it("refuses to treat a body without a verdict as a quote", async () => {
    for (const data of [undefined, null, "yes", 7, {}, { quotable: "yes" }]) {
      const fetcher = vi.fn().mockResolvedValue(answered(data))

      await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
        ok: false,
        kind: "unreachable",
      })
    }
  })

  /** And `quotable` false comes through as a quote, because it is one. */
  it("passes a server that cannot work the figures out straight through", async () => {
    const cannot = { ...QUOTE, quotable: false, fees: [], payees: [] }
    const fetcher = vi.fn().mockResolvedValue(answered(cannot))

    const outcome = await fetchQuote(BASE, "kasu", body(), fetcher)

    expect(outcome).toEqual({ ok: true, quote: cannot })
  })
})

describe("a form that cannot be quoted", () => {
  it("reports the server's own refusal code", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: () => Promise.resolve({ error: { code: "CLOSED" } }),
    })

    await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
      ok: false,
      kind: "refused",
      code: "CLOSED",
    })
  })

  it("reads a refusal with no code as unreachable rather than inventing one", async () => {
    for (const error of [undefined, null, {}, { code: 7 }]) {
      const fetcher = vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: () => Promise.resolve({ error }),
      })

      await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
        ok: false,
        kind: "unreachable",
      })
    }
  })
})

describe("asked too often", () => {
  /**
   * REACHABLE, NOT THEORETICAL. This route shares the discount code check's
   * budget — thirty tries per ten minutes per tenant-and-IP — because it
   * reports whether a code was usable and would otherwise be a second way to
   * enumerate codes.
   */
  it("is told apart from a refusal and from an outage", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: {
        get: (name: string) => (name === "Retry-After" ? "240" : null),
      },
      json: () => Promise.resolve({}),
    })

    await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
      ok: false,
      kind: "too-many",
      retryAfterSeconds: 240,
    })
  })

  it("copes with a 429 that names no wait", async () => {
    for (const header of [null, "soon"]) {
      const fetcher = vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        headers: { get: () => header },
        json: () => Promise.resolve({}),
      })

      await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
        ok: false,
        kind: "too-many",
        retryAfterSeconds: null,
      })
    }
  })

  /** And it does not try to read a body it never needs. */
  it("does not depend on the 429 carrying a body", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: { get: () => "60" },
      json: () => Promise.reject(new SyntaxError("no body")),
    })

    await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
      ok: false,
      kind: "too-many",
      retryAfterSeconds: 60,
    })
  })
})

describe("a request that did not get an answer", () => {
  it("reads a thrown fetch as unreachable", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"))

    await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
      ok: false,
      kind: "unreachable",
    })
  })

  it("reads an unparseable body as unreachable", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.reject(new SyntaxError("Unexpected token <")),
    })

    await expect(fetchQuote(BASE, "kasu", body(), fetcher)).resolves.toEqual({
      ok: false,
      kind: "unreachable",
    })
  })
})
