import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Changing a console password without signing yourself out.
 *
 * The API ends every session's tokens the moment a password changes, this
 * browser's too, and hands a fresh pair only to the session named as the one
 * to keep. A change that does not name this browser's session, or that drops
 * the pair it gets back, signs the person out on their very next request.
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

const change = () =>
  platformSettingsService.changePassword({
    currentPassword: "Password@123",
    password: "BrandNewPass1",
    passwordConfirmation: "BrandNewPass1",
  })

describe("platformSettingsService.changePassword", () => {
  beforeEach(() => {
    post.mockReset()
    stored.refreshToken = "old-refresh"
    stored.accessWrites = []
    stored.refreshWrites = []
  })

  it("names this browser's session as the one to keep", async () => {
    post.mockResolvedValue({
      data: { otherSessionsEnded: 0 },
      message: "Password changed.",
    })

    await change()

    expect(post).toHaveBeenCalledWith(
      "/platform/settings/password",
      {
        currentPassword: "Password@123",
        password: "BrandNewPass1",
        password_confirmation: "BrandNewPass1",
        keepRefreshToken: "old-refresh",
      },
      { access_token: true }
    )
  })

  it("stores the pair the kept session continues on, and hands it back", async () => {
    post.mockResolvedValue({
      data: {
        otherSessionsEnded: 1,
        accessToken: "new-access",
        refreshToken: "new-refresh",
      },
      message: "Password changed. 1 other session signed out.",
    })

    const result = await change()

    expect(stored.accessWrites).toEqual(["new-access"])
    expect(stored.refreshWrites).toEqual(["new-refresh"])
    expect(result).toEqual({
      message: "Password changed. 1 other session signed out.",
      tokens: { accessToken: "new-access", refreshToken: "new-refresh" },
    })
  })

  it("stores nothing when no session was kept", async () => {
    // No refresh token on this browser, so there was nothing to keep and the
    // API sends no pair. Writing an empty one would not sign the person back
    // in; it would only wipe what storage holds.
    stored.refreshToken = null
    post.mockResolvedValue({
      data: { otherSessionsEnded: 2 },
      message: "Password changed. 2 other sessions signed out.",
    })

    const result = await change()

    expect(post.mock.calls[0][1]).toMatchObject({ keepRefreshToken: null })
    expect(stored.accessWrites).toEqual([])
    expect(stored.refreshWrites).toEqual([])
    expect(result.tokens).toBeNull()
  })
})
