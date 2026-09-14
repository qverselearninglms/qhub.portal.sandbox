/**
 * The title of the console's set-password card, by the purpose of the link.
 *
 * Invitations and resets land on the same page with the same token shape, so
 * the page cannot tell them apart from the token. The reset email adds
 * `&purpose=RESET` to the link; the invitation link carries no purpose.
 *
 * The value only picks a title, so a tampered or missing purpose is harmless:
 * anything other than exactly "RESET" keeps the invitation's title.
 */

/** Bundle 60 SET-PASSWORD ruling (README37:1185). */
export const PLATFORM_RESET_TITLE = "Choose a new password"

/** The set-password card title (MI37:138). */
export const PLATFORM_WELCOME_TITLE = "Welcome to QHub"

export function platformSetPasswordTitle(purpose: string | null): string {
  return purpose === "RESET" ? PLATFORM_RESET_TITLE : PLATFORM_WELCOME_TITLE
}
