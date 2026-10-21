import { beforeEach, describe, expect, it, vi } from "vitest"

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

import {
  registrationFormKeys,
  registrationFormService,
} from "@/modules/registration-form/services/registration-form.service"

const AUTH = { access_token: true }

beforeEach(() => {
  get.mockReset()
})

/**
 * S9A.1's three reads.
 *
 * THE PATHS CARRY NO TENANT, which is the fact worth pinning: these are
 * tenant-host routes, so the host the portal is on decides whose form this
 * is. A `/platform/tenants/{id}/…` path would reach a route that does not
 * exist, and `ResolveTenant` unbinds the tenant connection on the platform
 * host anyway.
 */
describe("the draft read", () => {
  it("asks the tenant-host route, with the bearer", async () => {
    get.mockResolvedValue({
      data: { draft: {}, palette: [], lockedFields: [], checklist: [] },
    })

    await registrationFormService.draft()

    expect(get).toHaveBeenCalledWith("/registration-forms/draft", AUTH)
  })

  it("never asks a platform path", async () => {
    get.mockResolvedValue({
      data: { draft: {}, palette: [], lockedFields: [], checklist: [] },
    })

    await registrationFormService.draft()

    expect(get.mock.calls[0]?.[0]).not.toContain("/platform")
    expect(get.mock.calls[0]?.[0]).not.toContain("tenants")
  })

  it("unwraps the envelope and keeps all four parts", async () => {
    const payload = {
      draft: { slug: "kasu" },
      palette: [{ type: "SHORT_ANSWER" }],
      lockedFields: [{ key: "full_name" }],
      checklist: [{ code: "NO_STEPS", severity: "block" }],
    }

    get.mockResolvedValue({ data: payload })

    await expect(registrationFormService.draft()).resolves.toEqual(payload)
  })
})

describe("the versions read", () => {
  it("asks the versions route", async () => {
    get.mockResolvedValue({ data: [], meta: { publicUrl: "x" } })

    await registrationFormService.versions()

    expect(get).toHaveBeenCalledWith("/registration-forms/versions", AUTH)
  })

  /**
   * THE LIVE VERSION IS THE FIRST ROW. The endpoint orders by version
   * descending and decides its own `isLive` the same way, so taking the first
   * row's version matches the server rather than re-ranking the list here.
   */
  it("reads the live version off the first row", async () => {
    get.mockResolvedValue({
      data: [{ version: 5 }, { version: 4 }, { version: 3 }],
      meta: { publicUrl: "https://kasu.qhub.qverselearning.org/register" },
    })

    await expect(registrationFormService.versions()).resolves.toEqual({
      liveVersion: 5,
      publicUrl: "https://kasu.qhub.qverselearning.org/register",
    })
  })

  /** Nothing published is zero, not undefined — the chip keys on a number. */
  it("answers zero when nothing has been published", async () => {
    get.mockResolvedValue({ data: [], meta: { publicUrl: "" } })

    await expect(registrationFormService.versions()).resolves.toMatchObject({
      liveVersion: 0,
    })
  })

  /**
   * ONLY `meta` IS MAPPED THROUGH. The endpoint also returns the recent
   * version list, which S9A.9 draws; the shell must not come to depend on a
   * shape it does not use.
   */
  it("keeps nothing but the version number and the address", async () => {
    get.mockResolvedValue({
      data: [{ version: 2, isLive: true, publishedAt: "2026-10-01" }],
      meta: { publicUrl: "https://a.test/register", total: 9, limit: 5 },
    })

    const answer = await registrationFormService.versions()

    expect(Object.keys(answer).sort()).toEqual(["liveVersion", "publicUrl"])
  })

  /**
   * THE ADDRESS IS THE SERVER'S, WHOLE. It is built from
   * `Tenant::hostLabel()`, so a client that composed it from a slug would be
   * wrong for every institution whose slug needs normalising.
   */
  it("passes the server's address through untouched", async () => {
    get.mockResolvedValue({
      data: [{ version: 1 }],
      meta: { publicUrl: "https://fed-poly.qhub.qverselearning.org/register" },
    })

    await expect(registrationFormService.versions()).resolves.toMatchObject({
      publicUrl: "https://fed-poly.qhub.qverselearning.org/register",
    })
  })
})

describe("the admission-list count", () => {
  it("asks the admission-list route and keeps only the total", async () => {
    get.mockResolvedValue({
      data: [{ matric: "A" }, { matric: "B" }],
      meta: { total: 92, registered: 7, limit: 50 },
    })

    await expect(registrationFormService.admissionListCount()).resolves.toBe(92)
    expect(get).toHaveBeenCalledWith("/registration-forms/admission-list", AUTH)
  })

  /**
   * `meta.total` AND NOT THE ROW COUNT. The endpoint caps the roll it
   * returns, so counting `data` would under-report every school with more
   * students than the cap — which is every real one.
   */
  it("counts the table and not the page", async () => {
    get.mockResolvedValue({
      data: [{ matric: "A" }, { matric: "B" }],
      meta: { total: 1840, limit: 50 },
    })

    await expect(registrationFormService.admissionListCount()).resolves.toBe(
      1840
    )
  })

  it("answers zero when the meta is missing a total", async () => {
    get.mockResolvedValue({ data: [], meta: {} })

    await expect(registrationFormService.admissionListCount()).resolves.toBe(0)
  })
})

describe("the cache keys", () => {
  it("share one root so the module can be invalidated whole", () => {
    expect(registrationFormKeys.draft()[0]).toBe("registration-form")
    expect(registrationFormKeys.versions()[0]).toBe("registration-form")
    expect(registrationFormKeys.admissionListCount()[0]).toBe(
      "registration-form"
    )
  })

  it("keeps the three reads apart", () => {
    const keys = [
      registrationFormKeys.draft(),
      registrationFormKeys.versions(),
      registrationFormKeys.admissionListCount(),
    ].map((k) => JSON.stringify(k))

    expect(new Set(keys).size).toBe(3)
  })

  /**
   * NO TENANT IN THE KEY. The request cannot vary by tenant — the host
   * decides — so a tenant id here would be a second source of truth for
   * something that has only one.
   */
  it("carries no tenant id", () => {
    expect(JSON.stringify(registrationFormKeys.draft())).not.toMatch(/\d/)
  })
})
