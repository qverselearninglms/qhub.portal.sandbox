import { describe, expect, it, vi } from "vitest"

import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"
import { fetchStudentForm } from "@/modules/registration-form/public/public-form.server"

/**
 * READING THE STUDENT'S FORM — S9B.2.
 *
 * FOUR OUTCOMES, AND THE DIFFERENCE BETWEEN TWO OF THEM IS THE POINT:
 * `not-found` is the API's own answer that no form lives at this address, and
 * `unreadable` is this client's admission that it does not know. Collapsing
 * them would make a timed-out fetch draw "Registration isn't open yet" — a
 * confident statement about a form nobody managed to read.
 */

const BASE = "https://kasu.qhub.localhost/api"

const ok = (data: unknown) => ({
  ok: true,
  status: 200,
  json: () => Promise.resolve({ data }),
})

const OPEN = {
  state: "OPEN",
  version: 2,
  school: "Kaduna State University",
  short: "KASU",
  brand: null,
  late: false,
  settings: {
    session: "2026/2027",
    opensOn: "2026-10-01",
    closesOn: "2026-11-15",
    lateUntil: null,
    matricPattern: null,
    matricExample: null,
    afterSubmitMessage: null,
  },
  footer: "Powered by Qverse Technologies",
  steps: [],
  consent: null,
}

describe("the form is served", () => {
  it("hands back the payload under the envelope's data key", async () => {
    const fetcher = vi.fn().mockResolvedValue(ok(OPEN))

    await expect(fetchStudentForm(BASE, "kasu", fetcher)).resolves.toEqual({
      ok: true,
      form: OPEN,
    })
  })

  /**
   * THE THINNEST VALID ANSWER IS ONE KEY. `publicView()` returns
   * `['state' => NOT_PUBLISHED]` and nothing else, so an envelope check that
   * demanded a school or a brand would reject the state the student most needs
   * to be told about.
   */
  it("accepts the one-key answer an unpublished form gives", async () => {
    const fetcher = vi.fn().mockResolvedValue(ok({ state: "NOT_PUBLISHED" }))

    await expect(fetchStudentForm(BASE, "kasu", fetcher)).resolves.toEqual({
      ok: true,
      form: { state: "NOT_PUBLISHED" },
    })
  })
})

describe("the address carries no form", () => {
  it("reads a 404 as no form rather than as a failure", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: () => Promise.resolve({}),
    })

    await expect(fetchStudentForm(BASE, "kasu", fetcher)).resolves.toEqual({
      ok: false,
      reason: "not-found",
    })
  })
})

describe("the read did not work", () => {
  it("reads a server error as unreadable", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({}),
    })

    await expect(fetchStudentForm(BASE, "kasu", fetcher)).resolves.toEqual({
      ok: false,
      reason: "unreadable",
    })
  })

  it("reads a thrown fetch as unreadable", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"))

    await expect(fetchStudentForm(BASE, "kasu", fetcher)).resolves.toEqual({
      ok: false,
      reason: "unreadable",
    })
  })

  it("reads a body that is not a form as unreadable", async () => {
    for (const data of [undefined, null, "OPEN", 7, {}, { state: 2 }]) {
      const fetcher = vi.fn().mockResolvedValue(ok(data))

      await expect(fetchStudentForm(BASE, "kasu", fetcher)).resolves.toEqual({
        ok: false,
        reason: "unreadable",
      })
    }
  })

  /**
   * AND A BODY THAT IS NOT JSON AT ALL — a proxy's HTML error page answers 200
   * with a body `json()` rejects on, which is the case the try/catch is really
   * there for.
   */
  it("reads an unparseable body as unreadable", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.reject(new SyntaxError("Unexpected token <")),
    })

    await expect(fetchStudentForm(BASE, "kasu", fetcher)).resolves.toEqual({
      ok: false,
      reason: "unreadable",
    })
  })
})

describe("the request it makes", () => {
  it("asks the singular public path for this slug", async () => {
    const fetcher = vi.fn().mockResolvedValue(ok(OPEN))

    await fetchStudentForm(BASE, "kasu", fetcher)

    expect(fetcher.mock.calls[0][0]).toBe(
      "https://kasu.qhub.localhost/api/registration-form/kasu"
    )
  })

  /**
   * THE SLUG IS ENCODED. It reaches the path from `/tenant/public` rather than
   * from the URL bar, so it is whatever is in the column — and a slug is only
   * constrained for institutions onboarded under the current rule.
   */
  it("encodes the slug into the path", async () => {
    const fetcher = vi.fn().mockResolvedValue(ok(OPEN))

    await fetchStudentForm(BASE, "fed poly/2", fetcher)

    expect(fetcher.mock.calls[0][0]).toBe(
      "https://kasu.qhub.localhost/api/registration-form/fed%20poly%2F2"
    )
  })

  /**
   * THE WHOLE URL, COMPOSED WITH THE REAL RESOLVER.
   *
   * THE OTHER TESTS HAND IN A BASE URL, so none of them can catch the one
   * thing most likely to be wrong: the prefix. `resolveApiBaseUrl` appends
   * `/api/v1` and `routes/api.php` mounts the public group as
   * `v1` → `registration-form`, so the path is `/api/v1/registration-form/…`
   * — and a client that assumed `/api` would 404 on every form.
   */
  it("asks the versioned API prefix the routes are mounted under", async () => {
    const fetcher = vi.fn().mockResolvedValue(ok(OPEN))

    await fetchStudentForm(
      resolveApiBaseUrl("kasu.qhub.localhost"),
      "kasu",
      fetcher
    )

    expect(fetcher.mock.calls[0][0]).toContain("/api/v1/registration-form/kasu")
  })

  /**
   * AND ASKS FOR IT UNCACHED, which is load-bearing rather than tidy: the
   * three not-open notices are decided from the server's clock against the
   * form's dates, so a cached answer holds a form shut past the minute it
   * opened. Exactly the defect the two dates were just fixed for, reintroduced
   * one layer up.
   */
  it("never serves a stale answer about an open window", async () => {
    const fetcher = vi.fn().mockResolvedValue(ok(OPEN))

    await fetchStudentForm(BASE, "kasu", fetcher)

    expect(fetcher.mock.calls[0][1]).toMatchObject({ next: { revalidate: 0 } })
  })
})
