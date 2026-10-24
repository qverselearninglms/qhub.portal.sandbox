"use client"

import { useQuery } from "@tanstack/react-query"
import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import {
  BroadcastLecture,
  LectureNotAvailable,
} from "@/modules/learn/components/BroadcastLecture"
import { useLearnSession } from "@/modules/learn/useLearnSession"
import { liveQueryOptions } from "@/services/liveApi"

/**
 * ONE LECTURE, AT ITS OWN ADDRESS — B125 §1, S10.9.
 *
 * ===================================================================
 * WHY A ROUTE AND NOT A SELECTED ID ON THE BIG PAGE
 * ===================================================================
 * The live surface is `view === "live"` state on a 2,861-line page, and
 * adding a selected-session id beside it would have been the smaller change.
 * B125 §1 rules it out, and the reason is in the notification copy: "the
 * notification 'Dr. Adebayo started Lecture 6. Tap to join.' and every
 * reminder must deep-link, so the state has to be linkable." A selected id
 * keeps the four states unaddressable and makes that notification
 * undeliverable.
 *
 * The list stays where it is. Tapping a lecture navigates here; Back returns.
 *
 * ===================================================================
 * THE SESSION IS RE-ESTABLISHED, NOT ASSUMED
 * ===================================================================
 * B125 §1: the route "re-establishes the session with the same auth bootstrap
 * the big page uses" — which is why that bootstrap moved into
 * `useLearnSession` rather than being written twice. A student arriving from a
 * push notification lands here cold, with nothing but a bearer in
 * localStorage.
 *
 * "checking" matters more here than on the list. Deciding "signed out" before
 * asking would bounce a student who is holding a token that works, and a deep
 * link is exactly where that happens.
 *
 * ===================================================================
 * ONE REFUSAL FOR THREE DIFFERENT NOS
 * ===================================================================
 * A lecture that does not exist, one for a course the student is not enrolled
 * on, and one belonging to another institution all answer the same page. That
 * is deliberate: the server already refuses the second with "That class is not
 * on your timetable" and a 403, and distinguishing them on the screen would
 * tell a student which uuids are real. B125 §1 gives one sentence for all
 * three, with a way back.
 */
export default function BroadcastLecturePage() {
  const params = useParams<{ sessionId: string }>()
  const router = useRouter()
  const session = useLearnSession()
  const signedIn = session !== "checking" && session !== null

  /*
   * The clock the view is derived against. Thirty seconds, matching the big
   * page's own tick (page.tsx:561) — the states it decides turn on minutes,
   * not seconds, and B126 §3's attendance window is fifteen minutes wide.
   */
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)

    return () => clearInterval(id)
  }, [])

  const lectureQuery = useQuery({
    ...liveQueryOptions.one(params.sessionId),
    enabled: signedIn,
    // A refusal is not worth retrying: a lecture that is not on your timetable
    // will not become yours on a second ask, and retrying a 403 three times
    // delays the refusal page by as many round trips.
    retry: false,
  })

  /*
   * Signed out sends them to sign in and BACK HERE, which is what makes a
   * push notification work for a student whose session has lapsed. Done in an
   * effect rather than during render: a redirect from a render body runs
   * before the session has settled from "checking".
   */
  useEffect(() => {
    if (session === null) {
      const next = encodeURIComponent(`/learn/live/${params.sessionId}`)

      router.replace(`/learn?next=${next}`)
    }
  }, [session, params.sessionId, router])

  const backToList = () => router.push("/learn")

  if (session === "checking" || (signedIn && lectureQuery.isPending)) {
    // Deliberately bare. The canvas draws no loading state for this screen,
    // and inventing one would be a surface nobody designed; the request is a
    // single read and the states it resolves into are all drawn.
    return null
  }

  if (session === null) return null

  if (lectureQuery.isError || lectureQuery.data === undefined) {
    return <LectureNotAvailable onBack={backToList} />
  }

  return (
    <BroadcastLecture
      session={lectureQuery.data}
      now={now}
      onBack={backToList}
    />
  )
}
