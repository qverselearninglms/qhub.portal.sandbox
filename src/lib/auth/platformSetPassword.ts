/**
 * The words on the console's set-password card, by the purpose of the link.
 *
 * Invitations and resets land on the same page with the same token shape, so
 * the page cannot tell them apart from the token. The reset email adds
 * `&purpose=RESET` to the link; the invitation link carries no purpose.
 *
 * The value only picks words, so a tampered or missing purpose is harmless:
 * anything other than exactly "RESET" keeps the invitation's words. The title,
 * sub-line and button always come from the same branch, so the card never
 * mixes a reset title with activation copy.
 */

/** Bundle 60 SET-PASSWORD ruling (README37:1185). */
export const PLATFORM_RESET_TITLE = "Choose a new password"

/** The set-password card title (MI37:138). */
export const PLATFORM_WELCOME_TITLE = "Welcome to QHub"

/** Bundle 62 ruling 11, RESET sub-line (README38:1350-1351). */
export const PLATFORM_RESET_SUBLINE =
  "Choose a new password for your QHub staff account."

/** Bundle 62 ruling 11, RESET button (README38:1351-1352). */
export const PLATFORM_RESET_BUTTON = "Set new password"

/**
 * The page's activation sub-line, kept for invitations only (bundle 62 ruling
 * 11: "Activation copy shows only for INVITE purpose").
 */
export const PLATFORM_INVITE_SUBLINE =
  "Set your password to activate the account your admin created."

/** The page's activation button label, kept for invitations only. */
export const PLATFORM_INVITE_BUTTON = "Set password"

export type PlatformSetPasswordCopy = {
  title: string
  subline: string
  button: string
}

const RESET_COPY: PlatformSetPasswordCopy = {
  title: PLATFORM_RESET_TITLE,
  subline: PLATFORM_RESET_SUBLINE,
  button: PLATFORM_RESET_BUTTON,
}

const INVITE_COPY: PlatformSetPasswordCopy = {
  title: PLATFORM_WELCOME_TITLE,
  subline: PLATFORM_INVITE_SUBLINE,
  button: PLATFORM_INVITE_BUTTON,
}

export function platformSetPasswordCopy(
  purpose: string | null
): PlatformSetPasswordCopy {
  return purpose === "RESET" ? RESET_COPY : INVITE_COPY
}

export function platformSetPasswordTitle(purpose: string | null): string {
  return platformSetPasswordCopy(purpose).title
}
