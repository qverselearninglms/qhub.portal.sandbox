import {
  getStoredRefreshToken,
  storeAccessToken,
  storeRefreshToken,
} from "@/lib/auth/backendAuth"
import apiClient from "@/lib/clients/apiClient"
import type { NotificationKind } from "@/modules/platform-notifications/types"
import type {
  MfaEnrolment,
  MfaStatus,
  NotificationPreferences,
  PlatformSession,
} from "@/modules/platform-settings/types"

const AUTH = { access_token: true } as const

export const platformSettingsKeys = {
  all: ["platform", "settings"] as const,
  mfa: () => [...platformSettingsKeys.all, "mfa"] as const,
  sessions: () => [...platformSettingsKeys.all, "sessions"] as const,
  notifications: () => [...platformSettingsKeys.all, "notifications"] as const,
}

export type ChangePasswordResult = {
  message: string
  /** The pair this browser's session continues on; null when none was kept. */
  tokens: { accessToken: string; refreshToken: string } | null
}

export const platformSettingsService = {
  /**
   * Change the password and stay signed in on this browser.
   *
   * The change ends every session's tokens at once, this browser's included,
   * and hands a fresh pair to the one session named as the one to keep. So
   * this browser's refresh token goes with the request, and the pair that comes
   * back is stored before anything else is sent: the tokens this request was
   * made with are already refused.
   */
  changePassword: async (payload: {
    currentPassword: string
    password: string
    passwordConfirmation: string
  }): Promise<ChangePasswordResult> => {
    const response = await apiClient.post<{
      data: {
        otherSessionsEnded: number
        accessToken?: string
        refreshToken?: string
      }
      message: string
    }>(
      "/platform/settings/password",
      {
        currentPassword: payload.currentPassword,
        password: payload.password,
        password_confirmation: payload.passwordConfirmation,
        keepRefreshToken: getStoredRefreshToken(),
      },
      AUTH
    )

    const { accessToken, refreshToken } = response.data
    const tokens =
      accessToken && refreshToken ? { accessToken, refreshToken } : null

    if (tokens) {
      storeAccessToken(tokens.accessToken)
      storeRefreshToken(tokens.refreshToken)
    }

    return { message: response.message, tokens }
  },

  mfaStatus: async (): Promise<MfaStatus> =>
    (await apiClient.get<{ data: MfaStatus }>("/platform/settings/mfa", AUTH))
      .data,

  beginMfa: async (): Promise<MfaEnrolment> =>
    (
      await apiClient.post<{ data: MfaEnrolment }>(
        "/platform/settings/mfa/begin",
        {},
        AUTH
      )
    ).data,

  /** Returns the recovery codes. Shown once — they are stored only as hashes. */
  confirmMfa: async (code: string): Promise<string[]> =>
    (
      await apiClient.post<{ data: { recoveryCodes: string[] } }>(
        "/platform/settings/mfa/confirm",
        { code },
        AUTH
      )
    ).data.recoveryCodes,

  /**
   * POST rather than DELETE: the password travels in the body, and a DELETE
   * body is dropped by enough proxies that relying on it would fail in
   * production and nowhere else.
   */
  disableMfa: async (currentPassword: string): Promise<void> => {
    await apiClient.post(
      "/platform/settings/mfa/disable",
      { currentPassword },
      AUTH
    )
  },

  sessions: async (): Promise<PlatformSession[]> =>
    (
      await apiClient.get<{ data: PlatformSession[] }>(
        "/platform/settings/sessions",
        AUTH
      )
    ).data,

  endSession: async (id: number): Promise<void> => {
    await apiClient.delete(`/platform/settings/sessions/${id}`, AUTH)
  },

  signOutEverywhere: async (): Promise<number> =>
    (
      await apiClient.post<{ data: { sessionsEnded: number } }>(
        "/platform/settings/sessions/sign-out-everywhere",
        {},
        AUTH
      )
    ).data.sessionsEnded,

  notificationPreferences: async (): Promise<NotificationPreferences> =>
    (
      await apiClient.get<{ data: NotificationPreferences }>(
        "/platform/settings/notifications",
        AUTH
      )
    ).data,

  setNotificationPreference: async (
    kind: NotificationKind,
    enabled: boolean
  ): Promise<void> => {
    await apiClient.put(
      "/platform/settings/notifications",
      { kind, enabled },
      AUTH
    )
  },
}
