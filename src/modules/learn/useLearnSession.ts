"use client"

import { useEffect, useState } from "react"

import { fetchCurrentUser, hasStoredAccessToken } from "@/lib/auth/backendAuth"
import {
  toLearnSession,
  type BackendMe,
  type LearnSession,
} from "@/modules/learn/session"

/**
 * THE STUDENT'S SESSION, REBUILT FROM A BEARER THAT OUTLIVED THE PAGE.
 *
 * Lifted verbatim out of `src/app/(learn)/learn/page.tsx`, where it was an
 * inline effect, because S10.9 adds a SECOND page — `/learn/live/[sessionId]`
 * — and B125 §1 requires it to "re-establish the session with the same auth
 * bootstrap the big page uses". Two copies of this would be two answers to
 * "is this student signed in", and they would drift at the first fix.
 *
 * ===================================================================
 * THREE STATES, NOT TWO
 * ===================================================================
 * "checking" is the moment before we know: a bearer may have survived the page
 * in localStorage, and asking who it belongs to takes a request. It used to be
 * absent on the big page, so the answer defaulted to "signed out" and every
 * refresh threw the student back to the sign-in screen while the API would
 * have answered them perfectly well.
 *
 * That matters more on a deep link than it did on the list. A student tapping
 * "Dr. Adebayo started Lecture 6" arrives here cold, and a route that decided
 * "signed out" before asking would bounce them to sign-in holding a token that
 * works.
 *
 * Null is the settled no; the object is the settled yes.
 */
export type LearnSessionState = LearnSession | null | "checking"

export function useLearnSession(): LearnSessionState {
  const [session, setSession] = useState<LearnSessionState>("checking")

  useEffect(() => {
    let cancelled = false

    const resolve = async (): Promise<LearnSession | null> => {
      // No token means signed out without spending a request — the ordinary
      // first visit.
      if (!hasStoredAccessToken()) return null

      const me = await fetchCurrentUser<BackendMe>()

      /*
       * Re-read the token rather than trusting the one we started with:
       * AuthSessionBridge clears it on an unauthenticated NextAuth status, and
       * it can do so while this request is in flight. Committing a session on
       * a token that has since been cleared would sign the student into an app
       * whose very next request is a 401.
       *
       * `toLearnSession` re-applies the STUDENT gate the sign-in form applies:
       * the two apps share an origin and a token store, so the bearer sitting
       * here may belong to a lecturer who signed into the staff portal in
       * another tab.
       */
      return hasStoredAccessToken() ? toLearnSession(me) : null
    }

    /*
     * Any failure settles on null — an expired token, a revoked one, a 500.
     * The interceptor has already had its go at refreshing by the time this
     * rejects.
     *
     * One settle, in a callback rather than in the effect body: every branch
     * ends at the same setState, so there is no cascading render and no path
     * that leaves the session on "checking".
     */
    void resolve()
      .catch(() => null)
      .then((next) => {
        if (!cancelled) setSession(next)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return session
}
