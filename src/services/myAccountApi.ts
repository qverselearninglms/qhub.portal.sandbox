import apiClient, { createApiQueryOptions } from "@/lib/clients/apiClient"

/**
 * THE READER'S OWN ACCOUNT — the four `/me` routes B219 §31's shared Settings
 * is built on, and nothing else.
 *
 * ===================================================================
 * WHY THESE FOUR AND NOT A ROLE'S SETTINGS CLIENT
 * ===================================================================
 * §31 rules "one shared account Settings for every role: profile, password
 * and sign-in, notifications", and the three things it names are the three
 * things a bearer can ask about ITSELF. None of the four paths below carries
 * an identifier: the account is resolved from the token inside the API, so a
 * bursary officer and a student reach the same routes and each gets their own
 * row. That is what makes one screen for eleven roles correct rather than a
 * convenience — there is no per-role request to make.
 *
 * FINANCE SETTINGS ARE NOT HERE, which §31 says in as many words: "a bursary's
 * Settings is that same screen. Finance settings live in Fees & contract, not
 * Settings." So this client cannot address a fee path, the same guarantee
 * `myAccommodationApi` makes about the staff tree — the cheapest way to keep a
 * screen off a surface is for the file it imports to contain none of it.
 *
 * ===================================================================
 * THE NOTIFICATION SCREEN IS DESCRIBED BY THE SERVER, NOT BY THIS CLIENT
 * ===================================================================
 * `GET /me/notification-settings` serves the groups, their labels, each row's
 * label and description, the quiet-hours options and the school's timezone.
 * The client renders what it is handed and holds no catalogue of its own —
 * `NotificationSettingsController`'s own note is that the label table was
 * duplicated for one role and "that is one place too many for drawn copy".
 * A second copy over here would be the third.
 *
 * ===================================================================
 * THE PATCH IS SPARSE AND MUST STAY SPARSE
 * ===================================================================
 * `categories` is a map of key to boolean and a key the body omits keeps what
 * it had. Sending the whole set on every flip is what makes two screens open
 * on two devices overwrite each other's switches, which the controller
 * documents at its `update`. So `setCategory` sends ONE key.
 */

const AUTH = { access_token: true }

/** A role as `/me` serves it — the id and the name, nothing else. */
export type WireMyRole = {
  id: number
  name: string
}

/**
 * The account behind the bearer.
 *
 * ONLY THE FIELDS SETTINGS DRAWS. `/me` serves a great deal more — permissions,
 * spaces, the portal shells, the student profile — and every one of those is
 * read somewhere else by something that already knows what it means. A reader
 * that redeclared them here would be a second, staler description of the same
 * response.
 */
export type WireMyAccount = {
  id: number
  email: string
  username: string | null
  firstName: string | null
  middleName: string | null
  lastName: string | null
  phoneNumber: string | null
  avatar: string | null
  isVerified: boolean
  lastLoginAt: string | null
  roles: WireMyRole[]
}

/** One switch: the key the PATCH names, and the copy the server draws. */
export type WireNotificationRow = {
  key: string
  label: string
  description: string
  enabled: boolean
}

/** A titled block of switches, as the server groups them for this role. */
export type WireNotificationGroup = {
  label: string
  items: WireNotificationRow[]
}

export type WireNotificationSettings = {
  groups: WireNotificationGroup[]
  quietHours: string
  quietOptions: string[]
  /**
   * The SCHOOL's zone, not the device's — ruling 4.6, which the controller
   * quotes: "a student on holiday in another country still has their school's
   * quiet hours." The screen says so out loud.
   */
  timezone: string
}

export const myAccountKeys = {
  account: ["me", "account"] as const,
  notifications: ["me", "notification-settings"] as const,
}

export const myAccountApi = {
  account: async (): Promise<WireMyAccount> =>
    (await apiClient.get<{ data: WireMyAccount }>("/me", AUTH)).data,

  notifications: async (): Promise<WireNotificationSettings> =>
    (
      await apiClient.get<{ data: WireNotificationSettings }>(
        "/me/notification-settings",
        AUTH
      )
    ).data,

  /**
   * Change the password. The two refusals are the server's copy — "That isn't
   * your current password." (CURRENT_PASSWORD_WRONG) and "That is already your
   * password. Choose a different one." (PASSWORD_UNCHANGED) — so the screen
   * shows the message it is given rather than wording either itself.
   */
  changePassword: async (body: {
    currentPassword: string
    newPassword: string
  }): Promise<void> => {
    await apiClient.post<{ message?: string }, typeof body>(
      "/me/password",
      body,
      AUTH
    )
  },

  /** ONE key per call — see the file docblock on why this is not a whole set. */
  setCategory: async (key: string, enabled: boolean): Promise<void> => {
    await apiClient.patch<
      { data: WireNotificationSettings },
      { categories: Record<string, boolean> }
    >("/me/notification-settings", { categories: { [key]: enabled } }, AUTH)
  },

  setQuietHours: async (quietHours: string): Promise<void> => {
    await apiClient.patch<
      { data: WireNotificationSettings },
      { quietHours: string }
    >("/me/notification-settings", { quietHours }, AUTH)
  },
}

export const myAccountQueries = {
  account: () =>
    createApiQueryOptions({
      queryKey: myAccountKeys.account,
      queryFn: async () => await myAccountApi.account(),
    }),

  notifications: () =>
    createApiQueryOptions({
      queryKey: myAccountKeys.notifications,
      queryFn: async () => await myAccountApi.notifications(),
    }),
}
