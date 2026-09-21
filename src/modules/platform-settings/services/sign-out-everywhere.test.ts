import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Signing every OTHER device out.
 *
 * The beat the operator reads promises "Every session except this one ends
 * immediately" (MI:6482). The API keeps that promise only for a client that
 * names the session it is sitting in: the cutoff ends every token on the
 * account, this browser's included, and a fresh pair comes back only for the
 * session named as the one to keep. A request that names none, or that drops
 * the pair it gets back, signs the operator out of the console they went to
 * precisely because they suspect another device — the one screen that must
 * survive the click.
 */
const { post, stored } = vi.hoisted(() => ({
  post: vi.fn(),
  stored: {
    refreshToken: null as string | null,
    accessWrites: [] as (string | null)[],
    refreshWrites: [] as (string | null)[],
  },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: { post } }))

vi.mock("@/lib/auth/backendAuth", () => ({
  getStoredRefreshToken: () => stored.refreshToken,
  storeAccessToken: (token: string | null) => stored.accessWrites.push(token),
  storeRefreshToken: (token: string | null) => stored.refreshWrites.push(token),
}))

import { platformSettingsService } from "@/modules/platform-settings/services/platform-settings.service"

describe("platformSettingsService.signOutEverywhere", () => {
  beforeEach(() => {
    post.mockReset()
    stored.refreshToken = "this-browser"
    stored.accessWrites = []
    stored.refreshWrites = []
  })

  it("names this browser's session as the one to keep", async () => {
    post.mockResolvedValue({
      data: { sessionsEnded: 2 },
      message: "All other sessions signed out.",
    })

    await platformSettingsService.signOutEverywhere()

    expect(post).toHaveBeenCalledWith(
      "/platform/settings/sessions/sign-out-everywhere",
      { keepRefreshToken: "this-browser" },
      { access_token: true }
    )
  })

  it("stores the pair the kept session continues on, and hands it back", async () => {
    post.mockResolvedValue({
      data: {
        sessionsEnded: 2,
        accessToken: "new-access",
        refreshToken: "new-refresh",
      },
      message: "All other sessions signed out.",
    })

    const result = await platformSettingsService.signOutEverywhere()

    expect(stored.accessWrites).toEqual(["new-access"])
    expect(stored.refreshWrites).toEqual(["new-refresh"])
    expect(result).toEqual({
      sessionsEnded: 2,
      tokens: { accessToken: "new-access", refreshToken: "new-refresh" },
      message: "All other sessions signed out.",
    })
  })

  it("stores nothing when no session was kept", async () => {
    // No refresh token on this browser, so there was nothing to keep and the
    // API sends no pair back. Writing an empty one would not sign the person
    // back in; it would only wipe what storage holds.
    stored.refreshToken = null
    post.mockResolvedValue({
      data: { sessionsEnded: 3 },
      message: "Signed out everywhere. You will need to sign in again.",
    })

    const result = await platformSettingsService.signOutEverywhere()

    expect(post.mock.calls[0][1]).toEqual({ keepRefreshToken: null })
    expect(stored.accessWrites).toEqual([])
    expect(stored.refreshWrites).toEqual([])
    expect(result.tokens).toBeNull()
    expect(result.message).toBe(
      "Signed out everywhere. You will need to sign in again."
    )
  })
})
