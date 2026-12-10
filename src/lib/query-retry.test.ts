import { readFileSync } from "node:fs"
import path from "node:path"

import { AxiosError, AxiosHeaders } from "axios"
import { describe, expect, it } from "vitest"

import { retryUnlessAuthRejected } from "./query-retry"

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8")

/** An error shaped the way the client throws one, so status resolution is real. */
const refusal = (status: number) =>
  new AxiosError("refused", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "",
    data: {},
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

describe("retrying a failed query", () => {
  it("refuses to retry a 401, however early the failure", () => {
    // The bell's poll produced four requests per tick on a lapsed session:
    // one plus the default three. This is the case that cost.
    expect(retryUnlessAuthRejected(0, refusal(401))).toBe(false)
    expect(retryUnlessAuthRejected(2, refusal(401))).toBe(false)
  })

  it("refuses to retry a 403", () => {
    expect(retryUnlessAuthRejected(0, refusal(403))).toBe(false)
  })

  it("still retries what retrying can fix", () => {
    // Control: the predicate is narrowed, not switched off. A 500 and a
    // network error keep the default three attempts.
    expect(retryUnlessAuthRejected(0, refusal(500))).toBe(true)
    expect(retryUnlessAuthRejected(2, refusal(503))).toBe(true)
    expect(retryUnlessAuthRejected(0, new Error("network"))).toBe(true)
  })

  it("stops at the default count rather than retrying forever", () => {
    expect(retryUnlessAuthRejected(3, refusal(500))).toBe(false)
  })

  it("is what the QueryClient actually uses", () => {
    // A tested predicate the provider does not call would prove nothing.
    const providers = read("src/providers/Providers.tsx")

    expect(providers).toContain("retry: retryUnlessAuthRejected")
    expect(providers).not.toMatch(/\/\/ retry:/)
  })
})

describe("the portal reads the session refusal", () => {
  const portal = read("src/app/(portal)/portal/page.tsx")

  /*
   * Every other link existed: the portal sets this tab's session app, the
   * refresh path writes a session-end record for it, and PortalSignIn mounts
   * the banner. Only the consumer was missing, so the record was written and
   * never read and the shell stayed signed-in with a dead bearer.
   */
  it("registers an onUnauthorized handler, as /learn does", () => {
    expect(portal).toContain("onUnauthorized")
    expect(read("src/app/(learn)/learn/page.tsx")).toContain("onUnauthorized")
  })

  it("ends the session when a refusal was recorded", () => {
    expect(portal).toMatch(/readSessionEnd\("portal"\)/)
    expect(portal).toContain("endPortalSession()")
  })

  it("does NOT sign anybody out on a 401 that recorded no refusal", () => {
    // A wrong password at sign-in 401s without ever trying to refresh, so it
    // leaves no record. Dropping this guard would sign people out for
    // mistyping their password.
    expect(portal).toMatch(/if \(refused === null\) return/)
  })

  it("keeps the handler registered across renders", () => {
    // As a plain arrow, the teardown was a new function every render, so the
    // effect cleared and re-registered the hook each time — and a refusal
    // arriving in that gap reached nothing.
    expect(portal).toContain("const endPortalSession = useCallback(")
  })
})
