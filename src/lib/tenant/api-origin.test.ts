import { afterEach, describe, expect, it, vi } from "vitest"

import { resolveEngineBaseUrl } from "@/lib/tenant/api-origin"

/**
 * The engine is a SIBLING of /api/v1, not a child, and in local development it
 * is on a different port from Laravel. Getting either wrong sends every exam
 * request to the wrong service — or, worse, to another institution's.
 */
describe("where the exam engine lives", () => {
  afterEach(() => vi.unstubAllGlobals())

  const browserAt = (href: string) => {
    const url = new URL(href)
    vi.stubGlobal("window", {
      location: { hostname: url.hostname, protocol: url.protocol },
    })
  }

  it("is relative in the browser, so the tenant's own Host header goes with it", () => {
    // The whole of multi-tenancy on this path: a relative URL means the
    // browser sends unilag.qhub.ng, and the engine resolves the institution
    // from exactly that.
    browserAt("https://unilag.qhub.ng/learn")

    expect(resolveEngineBaseUrl()).toBe("/exam")
  })

  it("keeps the institution's hostname when asked for an absolute one", () => {
    expect(resolveEngineBaseUrl("unilag.qhub.ng")).toBe(
      "https://unilag.qhub.ng/exam"
    )
  })

  it("falls back to the path rather than guessing a host on the server", () => {
    expect(resolveEngineBaseUrl()).toBe("/exam")
  })
})
