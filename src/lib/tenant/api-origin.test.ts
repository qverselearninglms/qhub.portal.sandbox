import { afterEach, describe, expect, it, vi } from "vitest"

import {
  resolveApiBaseUrl,
  resolveEngineBaseUrl,
} from "@/lib/tenant/api-origin"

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

/**
 * Which scheme the SERVER calls the API with.
 *
 * It cannot read `window.location`, so it decides from the hostname. Getting
 * this wrong fails sign-in and nothing records why: on TLS, plain HTTP earns a
 * 301, a 301 turns the POST into a GET, and the route answers 405 without the
 * credentials ever reaching the handler.
 */
describe("the scheme the server calls the API with", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("is https for a deployed host, because plain HTTP there is a 301", () => {
    expect(resolveApiBaseUrl("unilag.qhub.ng")).toBe(
      "https://unilag.qhub.ng/api/v1"
    )
  })

  it("is http for local development, recognised by hostname not assumed", () => {
    expect(resolveApiBaseUrl("unilag.qhub.localhost")).toBe(
      "http://unilag.qhub.localhost/api/v1"
    )
  })

  it("is http anywhere when the deployment says it has no TLS", () => {
    // The sandbox: a non-local hostname with 443 closed. It cannot be told
    // apart from production by name — x.1.2.3.4.sslip.io looks deployed — so
    // it opts in explicitly.
    vi.stubEnv("API_INSECURE", "1")

    expect(resolveApiBaseUrl("platform.144.126.202.114.sslip.io")).toBe(
      "http://platform.144.126.202.114.sslip.io/api/v1"
    )
  })

  it("stays https unless that opt-in is exactly 1", () => {
    // A stray "true" or "yes" must not silently downgrade a real deployment.
    for (const value of ["", "0", "true", "yes"]) {
      vi.stubEnv("API_INSECURE", value)

      expect(resolveApiBaseUrl("unilag.qhub.ng")).toBe(
        "https://unilag.qhub.ng/api/v1"
      )
    }
  })
})
