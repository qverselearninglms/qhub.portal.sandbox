/**
 * The session-timeout policy and its rule engine — the ported `sxVals`.
 *
 * Design of record: bundle 46 README §"Bundle 71 (session timeout — the
 * ruling)" and §"Bundle 72 (session engine — built in all three canvases)".
 * The engine is drawn three times — "Marketing Intelligence.dc.html":4963-5009,
 * "Institution Portal.dc.html":2020-2066, "Student App.dc.html":1346-1392 —
 * and the three 47-line blocks are byte-identical apart from one line, the
 * localStorage/BroadcastChannel key. That sameness is the whole argument for
 * porting it once, here, rather than three times in three shells.
 *
 * This module is deliberately pure and clock-injected: every timing rule the
 * ruling states — the warning opening at idle-minus-two, the 2:00 countdown,
 * the cap measured from sign-in, the cap being named before idleness — is
 * decided by a function that takes `now` as an argument, so it is provable
 * without a browser and without timers. The listeners, the broadcast channel
 * and the 1s ticker that feed it live in ./useSessionTimeout.
 *
 * Four things the canvas gets away with and this port does not:
 *
 *  1. The countdown is DERIVED from a deadline, not decremented. The canvas
 *     decrements a counter on a 1s interval; browsers throttle timers in a
 *     backgrounded tab to about one tick a minute, so a tab backgrounded at
 *     1:55 comes back showing 1:5x while real idleness is long past the
 *     policy. Here the deadline is `lastActivityAt + idleMinutes`, and both
 *     the warning and the expiry are read off it, so a throttled or stalled
 *     ticker can only ever be late to notice — never wrong about the time.
 *  2. Cap before idle, exactly as the canvas ticker orders them (its cap
 *     branch returns before the idle branch can open a warning). A session
 *     that is both over its cap and idle is named by the cap.
 *  3. The absolute cap has NO warning, and neither has the student's 30-day
 *     refresh window. That is the ruling, not an omission: the canvas expires
 *     straight to the banner in both cases. Do not add one here — it would be
 *     an undrawn state.
 *  4. Session start is reset on sign-out as well as sign-in. The canvas's
 *     avatar/header sign-out handler leaves `_sxAt` stamped, so a second
 *     session in the same tab would measure its cap from the first sign-in
 *     and could be cut short within minutes. `disarmSession` closes that.
 */

/** The three apps the ruling gives numbers to. */
export type SessionApp = "console" | "portal" | "student"

/**
 * Why a session ended. Exactly the canvas's three reasons, and all three are
 * decided here: `idle`, `cap` and — since the client keeps the student's
 * 30-day window too — `refresh`. `refresh` also arrives the other way, from the
 * server refusing to rotate a refresh token (see ./store,
 * `sessionEndReasonFromCode`); the two paths name the same ending, and which
 * one gets there first is only a matter of who notices the date sooner.
 */
export type SessionEndReason = "idle" | "cap" | "refresh"

export interface SessionPolicy {
  /** One string serves as both the localStorage key and the channel name. */
  readonly key: string
  /** Minutes of idleness before sign-out. 0 = no idle timeout at all. */
  readonly idleMinutes: number
  /** Hours from sign-in before sign-out. 0 = no absolute cap. */
  readonly capHours: number
  /**
   * Days from sign-in before the refresh window closes. 0 = no such rule.
   *
   * Drawn as `pol.refreshDays` — MI:4991 · IP:2024 · SA:1350, each reading
   * `const REFRESH_DAYS = pol.refreshDays || 0` — and given a number by
   * exactly one app: the student's 30 (SA:1511).
   */
  readonly refreshDays: number
  /** The sentence in the warning body that names the policy and the why. */
  readonly why: string
  /** The expired-banner title for an app with no idle timeout (student). */
  readonly expTitle: string | null
}

/** Drawn: "Marketing Intelligence.dc.html":6702. */
export const CONSOLE_SESSION_WHY =
  "Console sessions end after 30 minutes idle and 8 hours total — staff accounts can erase institutions, so the console signs out first."

/** Drawn: "Institution Portal.dc.html":2330. */
export const PORTAL_SESSION_WHY =
  "Portal sessions end after 60 minutes idle and 12 hours total, so a shared registry PC doesn't stay signed in."

/**
 * Drawn: "Student App.dc.html":1503 (`expTitle`).
 *
 * Also the title an app WITH an idle timeout shows when the server refused to
 * rotate its refresh token — see `sessionExpiredTitle`.
 */
export const SESSION_ENDED_TITLE = "Your session ended — please sign in again"

/**
 * One table, keyed by app, with the ruled numbers. The keys are the ruled
 * `qv-sx-{app}` names (MI:4965 · IP:2022 · SA:1348).
 *
 * The student app is `0 / 0` on idleness and on the cap, on purpose: phones;
 * friction outweighs the risk, and sign out stays one tap away.
 *
 * Its 30 days, though, ARE a client rule as well as a server one —
 * `refreshDays: 30`, drawn at SA:1511 and enforced by `sessionTick` below. The
 * server stays the authority: it issues the refresh token with the 30-day
 * lifetime and refuses to rotate it once that has passed, and nothing on this
 * side can extend it. The client rule is a courtesy that gets there first, and
 * getting there first is what lets the banner NAME the ending — "Your session
 * ended — please sign in again" — instead of leaving a phone to discover it as
 * a failed request some minutes later.
 *
 * An earlier version of this docblock argued the opposite: that the 30 days
 * was the server's window, "not a client rule, which is why no number for it
 * appears here". That argument is withdrawn deliberately, and this paragraph
 * is here so nobody reads the number as a slip.
 */
export const SESSION_POLICIES: Record<SessionApp, SessionPolicy> = {
  console: {
    key: "qv-sx-console",
    idleMinutes: 30,
    capHours: 8,
    refreshDays: 0,
    why: CONSOLE_SESSION_WHY,
    expTitle: null,
  },
  portal: {
    key: "qv-sx-portal",
    idleMinutes: 60,
    capHours: 12,
    refreshDays: 0,
    why: PORTAL_SESSION_WHY,
    expTitle: null,
  },
  student: {
    key: "qv-sx-student",
    idleMinutes: 0,
    capHours: 0,
    refreshDays: 30,
    why: "",
    expTitle: SESSION_ENDED_TITLE,
  },
}

export const sessionPolicy = (app: SessionApp): SessionPolicy =>
  SESSION_POLICIES[app]

/**
 * Whether this app's engine has anything to enforce on a clock — and so
 * whether the one-second ticker runs at all.
 *
 * True for all three apps. The student has no idle timeout and no cap, but it
 * does have the 30-day refresh window, and a rule nothing ticks is a rule
 * nothing enforces.
 */
export const sessionArms = (policy: SessionPolicy): boolean =>
  policy.idleMinutes > 0 || policy.capHours > 0 || policy.refreshDays > 0

/**
 * Whether this app watches the pointer and the keyboard — the activity
 * listeners, and with them the "Still there?" warning.
 *
 * Deliberately NOT the same question as `sessionArms`, which is why they are
 * two functions. The student app ticks and watches nothing: the ruling gives
 * it no idle timeout, so there is nothing a pointer could postpone and no
 * warning to open. Answer both with one predicate and you get either a phone
 * with an idle dialog it was ruled out of, or 30 days nothing enforces.
 */
export const sessionWatchesActivity = (policy: SessionPolicy): boolean =>
  policy.idleMinutes > 0

/**
 * Whether this app's session start has to be written down (./store,
 * `sessionStartKey`) — true wherever a rule is measured from sign-in rather
 * than from the last pointer.
 *
 * The cap is one such rule; the student's 30 days is the other, and it is the
 * one that needs the stamp most: 30 days is a great many reloads, and a start
 * held only in this hook's refs would be re-stamped by every one of them.
 */
export const sessionKeepsStart = (policy: SessionPolicy): boolean =>
  policy.capHours > 0 || policy.refreshDays > 0

/* ------------------------------------------------------------------ copy -- */

/** Drawn: MI:190 · IP:208 · SA:164. A straight ASCII apostrophe. */
export const SESSION_WARNING_TITLE = "Still there? You'll be signed out soon"

/** Drawn: MI:193 · IP:211 · SA:167 (the secondary action). */
export const SESSION_WARNING_SIGN_OUT = "Sign out now"

/** Drawn: MI:194 · IP:212 · SA:168 (the primary action). */
export const SESSION_WARNING_STAY = "Stay signed in"

/** Drawn: MI:5007's fallback when the screen has no name. */
export const SESSION_WHERE_FALLBACK = "the screen you were on"

/** The countdown the warning opens on: 2:00, as drawn. */
export const SESSION_WARNING_SECONDS = 120

/**
 * The warning body. Drawn: MI:5000 · IP:2057 · SA:1383.
 *
 * Empty for the student app, whose `idleMinutes` is 0 — the modal never opens
 * there, so it has no body.
 */
export const sessionWarningBody = (policy: SessionPolicy): string =>
  policy.idleMinutes
    ? "You've been inactive for " +
      (policy.idleMinutes - 2) +
      " minutes. " +
      policy.why +
      " Anything you'd saved stays saved; open drafts are kept on this device."
    : ""

/**
 * The expired banner's title. Drawn: MI:5006 · IP:2063 · SA:1389.
 *
 * The canvas branches on `cap`, then on `pol.idle`, falling through to the
 * student's `expTitle` — because in-canvas the console and the portal can only
 * ever end for `idle` or `cap`. In production they have a third way to end: the
 * server refusing to rotate a refresh token, which arrives as `refresh`. Read
 * the canvas's branch literally and that would title itself "You were signed
 * out after 30 minutes idle" over a session that ended for a quite different
 * reason. So `refresh` takes the generic sentence the student app already
 * draws for exactly that case — a drawn string for a drawn reason, rather than
 * a true-looking false one.
 */
export const sessionExpiredTitle = (
  policy: SessionPolicy,
  reason: SessionEndReason | null
): string => {
  if (reason === "cap" && policy.capHours) {
    return "Your session reached its " + policy.capHours + "-hour limit"
  }

  if (reason === "idle" && policy.idleMinutes) {
    return "You were signed out after " + policy.idleMinutes + " minutes idle"
  }

  return policy.expTitle ?? SESSION_ENDED_TITLE
}

/** The expired banner's body. Drawn: MI:5007 · IP:2064 · SA:1390. */
export const sessionExpiredBody = (
  where: string | null,
  reason: SessionEndReason | null
): string =>
  "Nothing you'd saved was lost. Sign in and you'll land back on " +
  (where || SESSION_WHERE_FALLBACK) +
  (reason ? " — with any open draft restored." : ".")

/** The countdown as M:SS — "2:00" down to "0:00". Drawn through `fmt`. */
export const formatSessionCountdown = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds))

  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0")
}

/* ---------------------------------------------------------------- engine -- */

export interface SessionEngine {
  /**
   * When this session began, as epoch ms — the instant the cap is measured
   * from. Null when no session is armed, which is also what makes every rule
   * below a no-op while signed out.
   */
  readonly signedInAt: number | null
  /** The last pointer, key or touch in ANY tab of this app, as epoch ms. */
  readonly lastActivityAt: number
  /** Set once a session has ended, so the same expiry cannot fire twice. */
  readonly endedReason: SessionEndReason | null
}

/** A disarmed engine: nothing to enforce until someone signs in. */
export const idleSession = (): SessionEngine => ({
  signedInAt: null,
  lastActivityAt: 0,
  endedReason: null,
})

/**
 * Sign-in: stamp the session start the cap is measured from, and count the
 * sign-in itself as activity.
 *
 * `startedAt` is that stamp, and it defaults to now — the ordinary sign-in.
 * It is passed separately when a session is RESUMED rather than begun: a
 * reload, or a shell remount, is not a new session, and the ruling measures the
 * cap from sign-in, so the resumed start has to be the original one while
 * idleness starts again from the reload itself. Idleness can only be measured
 * from now: nothing records the last pointer across a reload, and loading the
 * page is itself activity.
 */
export const armSession = (
  now: number,
  startedAt: number = now
): SessionEngine => ({
  signedInAt: startedAt,
  lastActivityAt: now,
  endedReason: null,
})

/**
 * Sign-out — deliberate or expired. Resets session start, which the canvas's
 * own sign-out handler does not (see the docblock's point 4).
 */
export const endSession = (reason: SessionEndReason | null): SessionEngine => ({
  signedInAt: null,
  lastActivityAt: 0,
  endedReason: reason,
})

/**
 * A pointer, key or touch — here or, over the channel, in another tab of the
 * same app. Never moves backwards, so an out-of-order message cannot age a
 * session, and is ignored while no session is armed.
 */
export const noteSessionActivity = (
  engine: SessionEngine,
  at: number
): SessionEngine =>
  engine.signedInAt === null
    ? engine
    : { ...engine, lastActivityAt: Math.max(engine.lastActivityAt, at) }

export type SessionTick =
  | { readonly kind: "none" }
  | { readonly kind: "warn"; readonly secondsLeft: number }
  | { readonly kind: "expired"; readonly reason: SessionEndReason }

/**
 * What this instant means for the session — the canvas ticker, as one pure
 * decision.
 *
 * Order is load-bearing, and it is the canvas's: cap, then the refresh
 * window, then idleness (MI:5022-5027 · IP:2055-2060 · SA:1381-1386, each
 * branch returning before the next can run). A session over more than one of
 * them is named by the earliest branch, so the cap wins over idleness and over
 * the refresh window. Neither the cap nor the refresh window gets a warning
 * before it — only the idle path does.
 */
export const sessionTick = (
  engine: SessionEngine,
  policy: SessionPolicy,
  now: number
): SessionTick => {
  const startedAt = engine.signedInAt
  if (startedAt === null) return { kind: "none" }

  if (policy.capHours && now - startedAt >= policy.capHours * 3600000) {
    return { kind: "expired", reason: "cap" }
  }

  if (policy.refreshDays && now - startedAt >= policy.refreshDays * 86400000) {
    return { kind: "expired", reason: "refresh" }
  }

  if (!policy.idleMinutes) return { kind: "none" }

  const deadline = engine.lastActivityAt + policy.idleMinutes * 60000
  if (now >= deadline) return { kind: "expired", reason: "idle" }

  const opensAt = deadline - SESSION_WARNING_SECONDS * 1000
  if (now >= opensAt) {
    return { kind: "warn", secondsLeft: Math.ceil((deadline - now) / 1000) }
  }

  return { kind: "none" }
}
