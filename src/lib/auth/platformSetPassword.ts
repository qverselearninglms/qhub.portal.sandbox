import { signIn } from "next-auth/react"

import { envelopeMessage, errorStatus } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import type { MfaEnrolment } from "@/modules/platform-settings/types"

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
 *
 * The canvas line names the address the link identified (MI43:139). Nothing
 * reads that address from the token yet, so the sentence without it stays.
 */
export const PLATFORM_INVITE_SUBLINE =
  "Set your password to activate the account your admin created."

/** The activation button (MI43:143). The walk ends signed in (D15a). */
export const PLATFORM_INVITE_BUTTON = "Set password & sign in"

/**
 * The line under the password on the activation card (MI43:142).
 *
 * Invitations only: a reset is for an account that normally has its
 * authenticator already, and bundle 60 D15a has those skip enrolment. One
 * that still has none is walked into enrolment all the same, on the
 * server's answer rather than this line.
 */
export const PLATFORM_ENROL_NEXT_LINE =
  "You'll enrol an authenticator app next — QHub staff accounts require MFA."

export type PlatformSetPasswordCopy = {
  title: string
  subline: string
  button: string
  /** Shown under the password only when enrolment follows. */
  enrolNext: string | null
}

const RESET_COPY: PlatformSetPasswordCopy = {
  title: PLATFORM_RESET_TITLE,
  subline: PLATFORM_RESET_SUBLINE,
  button: PLATFORM_RESET_BUTTON,
  enrolNext: null,
}

const INVITE_COPY: PlatformSetPasswordCopy = {
  title: PLATFORM_WELCOME_TITLE,
  subline: PLATFORM_INVITE_SUBLINE,
  button: PLATFORM_INVITE_BUTTON,
  enrolNext: PLATFORM_ENROL_NEXT_LINE,
}

export function platformSetPasswordCopy(
  purpose: string | null
): PlatformSetPasswordCopy {
  return purpose === "RESET" ? RESET_COPY : INVITE_COPY
}

export function platformSetPasswordTitle(purpose: string | null): string {
  return platformSetPasswordCopy(purpose).title
}

// --- Authenticator enrolment (D15a) ---------------------------------------
//
// Setting a password on an account with no authenticator does not open the
// console. The API answers with a ten-minute enrolment token instead, and the
// card walks into "Enrol your authenticator" (MI43:113-128), then "Your
// recovery codes" (MI43:129-136), then the console.

/** "Enrol your authenticator" step (MI43:114-127). */
export const PLATFORM_ENROL_TITLE = "Enrol your authenticator"
export const PLATFORM_ENROL_SUBLINE =
  "Your password is set. QHub staff accounts require a second factor — the console does not open without it. Scan with any authenticator app:"
/**
 * The same sub-line for the walk that starts at sign-in, where no password was
 * just set. Only the opening "Your password is set. " is withheld, because on
 * that path it is false; the rest is the drawn sentence, unchanged. No sign-in
 * variant is drawn (README43:1260-1261 says only "staff-card treatments"), and
 * the rule is to withhold what would be false rather than invent wording.
 */
export const PLATFORM_ENROL_SUBLINE_SIGNIN =
  "QHub staff accounts require a second factor — the console does not open without it. Scan with any authenticator app:"
export const PLATFORM_ENROL_MANUAL_LABEL =
  "Can't scan? Enter this secret by hand:"
/**
 * B144 §G6's prompt — "Enter the 6-digit code from your authenticator app." —
 * on the one console MFA box whose canvas slot holds that exact sentence.
 *
 * THE CANVAS MOVED, AND §G6 CONFIRMS WHERE IT LANDED. MI43:125 drew "Enter
 * the 6-digit code it shows, once:", which is what this shipped. The same
 * slot in bundle 144's canvas (MI144:127) draws §G6's sentence instead, so
 * two independent sources agree and B144's header outranks the older canvas.
 *
 * WHAT IT DROPS, so the loss is recorded rather than discovered: "it shows",
 * which named the app the reader had just scanned a code into, and "once",
 * which said this verification happens one time. The step's own title
 * ("Enrol your authenticator") and sub-line carry the enrolling state, and
 * the walk ends at the recovery step, so neither word was load-bearing.
 *
 * IT IS NOT APPLIED TO THE OTHER THREE BOXES. The sign-in challenge
 * (MI144:151) and the compute challenge (MI144:3297) are drawn with their own
 * longer lines, which §G6 does not quote and this bundle did not withdraw —
 * and the Settings box reuses the enrolment walk's wording through its own
 * surface. A prompt ruling that quotes one canvas slot corrects that slot.
 */
export const PLATFORM_ENROL_CODE_LABEL =
  "Enter the 6-digit code from your authenticator app."
export const PLATFORM_ENROL_CODE_PLACEHOLDER = "000000"
export const PLATFORM_ENROL_VERIFY_BUTTON = "VERIFY & CONTINUE"

/** "Your recovery codes" step (MI43:130-135). */
export const PLATFORM_RECOVERY_TITLE = "Your recovery codes"

/**
 * B144 §G6's enrolled sentence, which REPLACES MI43:130-135's warning.
 *
 * The shipped line was "Shown once — never again, to anyone, including us.
 * Each works one time if you lose the authenticator." §G6 words the state in
 * one sentence instead, and it adds something the warning did not say: that
 * the authenticator is now added. The drawn title stays; this is the body.
 *
 * WHAT §G6 DROPS, so the loss is recorded rather than discovered: "to anyone,
 * including us" — which "won't be shown again" covers — and "if you lose the
 * authenticator", which is what a recovery code is for.
 */
export const PLATFORM_RECOVERY_WARNING =
  "Authenticator added. Save these recovery codes — each works once, and they won't be shown again."
export const PLATFORM_RECOVERY_DONE_BUTTON =
  "I'VE SAVED THEM — OPEN THE CONSOLE"

/**
 * The API's refusal for an enrolment that cannot go on (typed
 * MFA_ENROLMENT_TOKEN_INVALID), used when a failure carried no words of its
 * own. Signing in again starts a fresh enrolment, or asks for the code if
 * the confirm did land, so it is the right next step either way.
 */
export const PLATFORM_ENROLMENT_REFUSED =
  "That enrolment is no longer valid. Sign in again to start it."

/**
 * B144 §G6's wrong-code sentence, for every surface that reports one.
 *
 * It replaces two different sentences for one refusal — the sign-in step's
 * "That code is not right. Check your authenticator and try the next one."
 * and the Settings hook's "That code is not right. Try the next one." — and
 * it names the commonest cause, which neither of those did: an authenticator
 * whose clock has drifted produces a code that is genuinely right for the
 * wrong second, and "try the next one" sends the reader round a loop that
 * cannot end.
 *
 * ALSO THE ONE OPEN EXCEPTION B144 §A1 LEFT. The Settings hook's copy was the
 * single console toast still composing its own fallback, left there because
 * §A1's "Something went wrong on our side" would misreport a mistyped code
 * and no bundle had worded it. §G6 words it, so the exception closes.
 */
export const PLATFORM_MFA_CODE_REFUSED =
  "That code didn't work. Check your phone's clock and try again."

/**
 * The accessible name on every console MFA code box — the canvas's own, and
 * the only `aria-label` in `Marketing Intelligence.dc.html`
 * (`aria-label="Authenticator code"`), which B144 §G6's last clause asks for.
 *
 * It replaces two spellings of the same thing: "Six-digit authenticator code"
 * on the sign-in step and "Six-digit code from your authenticator" in
 * Settings. The digit count is in the visible prompt, where a sighted reader
 * has it too; repeating it in the name only makes the name longer to hear.
 */
export const PLATFORM_MFA_CODE_NAME = "Authenticator code"

/** Digits only, at most six (MI43:6429). */
export const enrolmentCodeInput = (raw: string): string =>
  raw.replace(/[^0-9]/g, "").slice(0, 6)

/** The verify button acts only on a whole code (MI43:6430). */
export const enrolmentCodeComplete = (code: string): boolean =>
  /^[0-9]{6}$/.test(code)

type ResetPasswordResponse = {
  message?: string
  mfaEnrolmentRequired?: boolean
  enrolmentToken?: string
}

export type PlatformEnrolmentConfirmation = {
  accessToken: string
  refreshToken: string
  user: { email: string }
  recoveryCodes: string[]
}

/** Where the walk goes after the password is set. */
export type PlatformPasswordSetResult =
  | { next: "signin" }
  | ({ next: "enrol"; enrolmentToken: string } & PlatformEnrolmentStart)

/** Enrolment begun, or why it could not be. Exactly one is set. */
export type PlatformEnrolmentStart = {
  enrolment: MfaEnrolment | null
  error: string | null
}

export type PlatformEnrolmentVerifyResult =
  | { ok: true; recoveryCodes: string[]; sessionOpened: boolean }
  | {
      ok: false
      error: string
      /** A wrong code leaves the token open. Anything else ends this walk. */
      retry: boolean
    }

// None of these carry a bearer: the enrolment token travels in the body and
// is no session. No refresh either, so a refused token cannot set off a
// refresh of whatever this browser holds.
const NO_SESSION = { skipAuthRefresh: true } as const

/**
 * Spend a reset or invitation token, then begin enrolment when the answer
 * asks for it.
 *
 * The server decides, not the purpose on the link: an invitation, or a reset
 * on an account that still has no authenticator, comes back with an
 * enrolment token; an account that has one goes to sign in, where it is
 * asked for its code (bundle 60 D15a).
 */
export async function setPasswordAndStartEnrolment(payload: {
  token: string
  password: string
  passwordConfirmation: string
}): Promise<PlatformPasswordSetResult> {
  const response = await apiClient.post<ResetPasswordResponse>(
    "/platform/auth/reset-password",
    {
      token: payload.token,
      password: payload.password,
      password_confirmation: payload.passwordConfirmation,
    },
    NO_SESSION
  )

  const enrolmentToken =
    response?.mfaEnrolmentRequired === true &&
    typeof response.enrolmentToken === "string" &&
    response.enrolmentToken !== ""
      ? response.enrolmentToken
      : null

  if (enrolmentToken === null) {
    return { next: "signin" }
  }

  return {
    next: "enrol",
    enrolmentToken,
    ...(await startPlatformEnrolment(enrolmentToken)),
  }
}

/**
 * Begin enrolment on an enrolment token: the secret, grouped for typing, and
 * the otpauth URI the QR is drawn from.
 *
 * Called once per token, from the step that received it, never from an
 * effect: each call makes a new secret, and a second call would leave the
 * QR on screen naming a secret the server has already replaced.
 */
export async function startPlatformEnrolment(
  enrolmentToken: string
): Promise<PlatformEnrolmentStart> {
  try {
    const response = await apiClient.post<{ data: MfaEnrolment }>(
      "/platform/mfa/enrol/begin",
      { enrolmentToken },
      NO_SESSION
    )

    return { enrolment: response.data, error: null }
  } catch (error) {
    return {
      enrolment: null,
      error: envelopeMessage(error, PLATFORM_ENROLMENT_REFUSED),
    }
  }
}

/**
 * Confirm the code, then open the console session.
 *
 * The confirm arms MFA and hands back the recovery codes, beside a token
 * pair. That pair cannot become this browser's session from here, so it is
 * ended and the console is signed in to the way every console session is:
 * the address, the password just set and the code just proved.
 */
export async function verifyPlatformEnrolment(input: {
  enrolmentToken: string
  code: string
  password: string
}): Promise<PlatformEnrolmentVerifyResult> {
  let confirmation: PlatformEnrolmentConfirmation

  try {
    confirmation = await apiClient.post<PlatformEnrolmentConfirmation>(
      "/platform/mfa/enrol/confirm",
      { enrolmentToken: input.enrolmentToken, code: input.code },
      NO_SESSION
    )
  } catch (error) {
    return {
      ok: false,
      error: envelopeMessage(error, PLATFORM_ENROLMENT_REFUSED),
      retry: errorStatus(error) === 422,
    }
  }

  const sessionOpened = await openPlatformConsoleSession({
    confirmation,
    password: input.password,
    code: input.code,
  })

  return {
    ok: true,
    recoveryCodes: Array.isArray(confirmation.recoveryCodes)
      ? confirmation.recoveryCodes
      : [],
    sessionOpened,
  }
}

/**
 * Sign this browser in to the console after enrolment.
 *
 * A console session is a NextAuth session, and the only way one is made is
 * the platform-credentials sign-in, so the pair the confirm issued is ended
 * first rather than left open and unheld, and the sign-in runs at once,
 * while the code just confirmed is still inside its window.
 *
 * That sends the same code a second time, which works only because the API's
 * Totp::verify keeps no record of codes already used. If it ever refuses a
 * replay, this returns false and the person signs in from the console's
 * sign-in with their next code. The lasting fix is a provider in
 * lib/auth/options.ts that adopts the confirm's pair (checked with
 * GET /platform/auth/me) instead of signing in again.
 *
 * Logout revokes every refresh token the account holds. That is harmless
 * here: setting the password moments ago already signed out every other
 * session on the account.
 *
 * False when no session came of it. Nothing here stops the recovery codes
 * showing: they exist once, and the console's own sign-in is still there.
 */
export async function openPlatformConsoleSession(input: {
  confirmation: PlatformEnrolmentConfirmation
  password: string
  code: string
}): Promise<boolean> {
  try {
    await apiClient.post(
      "/platform/auth/logout",
      {},
      {
        headers: { Authorization: `Bearer ${input.confirmation.accessToken}` },
        skipAuthRefresh: true,
      }
    )
  } catch {
    // It expires on its own. Not a reason to keep the person out.
  }

  try {
    const result = await signIn("platform-credentials", {
      identifier: input.confirmation.user?.email ?? "",
      password: input.password,
      mfaCode: input.code,
      redirect: false,
    })

    return result?.ok === true
  } catch {
    return false
  }
}

/** Past the recovery codes: the console, or its sign-in when no session opened. */
export const platformConsoleDestination = (sessionOpened: boolean): string =>
  sessionOpened ? "/platform" : "/platform/signin"

// --- The walk's decisions --------------------------------------------------
//
// The page and the enrolment step only wire these up. Which face the card
// shows, when the code may be sent, and when the walk may leave the page are
// all decided here, where they can be tested without a DOM.

/** Which face the set-password card shows. */
export type SetPasswordCardStage = "form" | "set" | "enrol"

/** An answer that walks the card into enrolment. */
export type PlatformEnrolmentHandoff = Extract<
  PlatformPasswordSetResult,
  { next: "enrol" }
>

/** True only when the server's answer asked for enrolment. */
export const isEnrolmentHandoff = (
  done: PlatformPasswordSetResult | null
): done is PlatformEnrolmentHandoff => done?.next === "enrol"

/**
 * The form until the password is set. Then enrolment when the server asked
 * for it, and otherwise the "Your password is set" card with its way to sign
 * in.
 */
export const setPasswordCardStage = (
  done: PlatformPasswordSetResult | null
): SetPasswordCardStage =>
  done === null ? "form" : isEnrolmentHandoff(done) ? "enrol" : "set"

/**
 * Where the enrolment walk stands.
 *
 * It carries no destination on purpose: the walk leaves the page only from
 * `acknowledgeRecoveryCodes`, so the codes are always seen first.
 */
export type PlatformEnrolmentStep =
  | {
      stage: "enrol"
      /** The enrolment cannot go on; the way back is to sign in. */
      ended: boolean
      error: string | null
    }
  | { stage: "codes"; recoveryCodes: string[]; sessionOpened: boolean }

/** The first step: open when enrolment began, ended with why when it did not. */
export const enrolmentStepFromStart = (
  start: PlatformEnrolmentStart
): PlatformEnrolmentStep => ({
  stage: "enrol",
  ended: start.enrolment === null,
  error: start.error,
})

/**
 * Where a confirm leaves the walk: the recovery codes when it landed.
 * Otherwise the step stays, and stays open only after a wrong code.
 */
export const enrolmentAfterVerify = (
  result: PlatformEnrolmentVerifyResult
): PlatformEnrolmentStep =>
  result.ok
    ? {
        stage: "codes",
        recoveryCodes: result.recoveryCodes,
        sessionOpened: result.sessionOpened,
      }
    : { stage: "enrol", ended: !result.retry, error: result.error }

/** VERIFY & CONTINUE acts on a whole code, in an open step, one at a time. */
export const enrolmentCanVerify = (
  step: PlatformEnrolmentStep,
  code: string,
  busy: boolean
): boolean =>
  step.stage === "enrol" && !step.ended && !busy && enrolmentCodeComplete(code)

/**
 * The only way the walk leaves the page: the recovery codes, acknowledged.
 * The console when a session opened, its sign-in when none did.
 */
export function acknowledgeRecoveryCodes(
  router: { replace: (href: string) => void; refresh: () => void },
  sessionOpened: boolean
): void {
  router.replace(platformConsoleDestination(sessionOpened))
  if (sessionOpened) router.refresh()
}
