/**
 * The five schools this operator opened last — B106 §C1's "Recent".
 *
 * CLIENT-ONLY BY NECESSITY. There is no server-side "recently opened" fact
 * anywhere in the estate: no column, no endpoint, and nothing that writes
 * one. The canvas keeps the list in component state (`S.taRecent`,
 * Settlements.dc.html:281), which dies on remount — and a list captioned
 * "Recent" that empties every time the console reloads is not the thing
 * §C1 asks for. So it is stored, in the one place a browser has.
 *
 * SLUGS AND NOT IDS, because a slug is what the canvas remembers and what
 * the pool is matched on — and because an id means nothing if this ever
 * moves between environments.
 *
 * PER-BROWSER, NOT PER-ACCOUNT, and deliberately: there is no account id on
 * the client that is not also in the token, the list is an ordering
 * convenience rather than a fact about anybody, and a shared console machine
 * showing the last five schools ANYONE opened is the same information the
 * school list itself shows in full. It survives sign-out for the same
 * reason — nothing in it is private to a session.
 */
const KEY = "qhub.console.recentSchools"

/** §C1: "the 5 most recently opened". */
export const RECENT_CAP = 5

/**
 * Add a school to the front, newest first, deduped, capped.
 *
 * Pure, so the ordering rule is testable without a browser — which is also
 * what lets the component update state and storage from one answer.
 */
export function rememberSchool(
  remembered: readonly string[],
  slug: string
): string[] {
  return [slug, ...remembered.filter((each) => each !== slug)].slice(
    0,
    RECENT_CAP
  )
}

/**
 * EVERY ACCESS IS GUARDED. `localStorage` throws outright in a private
 * window with site data blocked, and is absent during SSR — and losing the
 * recents is survivable where throwing inside a render is not. The same
 * reasoning `src/lib/session/store.ts` gives for the same guard.
 */
export function readRecentSchools(): string[] {
  if (typeof window === "undefined") return []

  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]")

    if (!Array.isArray(stored)) return []

    return stored
      .filter((each): each is string => typeof each === "string")
      .slice(0, RECENT_CAP)
  } catch {
    return []
  }
}

export function writeRecentSchools(remembered: readonly string[]): void {
  if (typeof window === "undefined") return

  try {
    localStorage.setItem(KEY, JSON.stringify(remembered.slice(0, RECENT_CAP)))
  } catch {
    // Same reasoning as readRecentSchools: an ordering convenience is not
    // worth failing a press over.
  }
}
