import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { MESSAGES_POLL_MS } from "@/services/messagesApi"

/**
 * An open inbox re-reads itself, and a message that arrives elsewhere lights
 * the bell.
 *
 * Neither messages query polled. The only thing that re-read either inbox was
 * a mutation's own `.refetch()`, so two people in a conversation each saw
 * their own side of it until one of them reloaded the page — and a lecturer
 * marking a script never learned a student had written at all, because
 * nothing dispatched a notice either. The API half of that is
 * MessageService::send raising an IN_APP notification; this is the half that
 * makes it visible without a remount.
 *
 * WHAT POLLS WHAT, and why they are not the same read:
 *
 *  - the BELL polls from every screen. It is the cross-screen signal, and it
 *    is the cheap read — twenty rows, capped server-side.
 *  - the INBOX polls only while it is on screen. GET /messages returns every
 *    thread with every message body, unpaginated and unlimited, so a poll
 *    that ran from everywhere would put the whole of a student's
 *    correspondence on a fifteen-second loop for the sake of a badge the bell
 *    already covers.
 *
 * A SOURCE SCAN, and the reason is worth stating rather than apologising for:
 * both options are written inline in a page component, not in a hook, so
 * there is no function a test can CALL to read the options back — which is
 * what `use-platform-audit-live.test.ts` does with its identity `useQuery`.
 * What a scan can establish is that each seam reaches for the right condition
 * and the right constant, and that is what a reverted change would lose. The
 * cadence itself is asserted properly, below, because it is a real export.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const LEARN = read("src/app/(learn)/learn/page.tsx")
const PORTAL = read("src/app/(portal)/portal/page.tsx")

describe("the cadence", () => {
  it("is the estate's number for attention counts", () => {
    // `use-nav-counts` and the platform bell both poll at fifteen seconds. A
    // conversation somebody is looking at is the same class of thing, and a
    // second number for it would be a second thing to keep in step.
    expect(MESSAGES_POLL_MS).toBe(15_000)
  })
})

describe("the student app", () => {
  it("asks for the inbox only when the school has the module", () => {
    // The LITERAL "msgs", not the view being shown: the badge has to read
    // from every screen, and `learnViewOpens(view, flags)` would answer "is
    // the inbox open" instead of "does this school have Messaging".
    expect(LEARN).toContain(
      'enabled: signedIn && learnViewOpens("msgs", flags)'
    )
  })

  it("polls the inbox only while it is on screen", () => {
    expect(LEARN).toContain(
      'const inboxPolls = view === "msgs" && overlay === null'
    )
    expect(LEARN).toContain(
      "refetchInterval: inboxPolls ? MESSAGES_POLL_MS : false"
    )
  })

  it("polls the inbox on the same condition that renders it", () => {
    /*
     * THE DISCRIMINATING PAIR. A poll gated on `view === "msgs"` alone passes
     * every other case here and polls behind a lesson overlay, which hides
     * the card while `view` is still "msgs" — a read nobody can see, on a
     * loop. The render branch's own condition is the definition of "on
     * screen", so the two are asserted against each other rather than each
     * against a remembered string.
     */
    expect(LEARN).toContain(
      '{overlay === null && view === "msgs" && learnViewOpens(view, flags) && ('
    )
    expect(LEARN).toContain('view === "msgs" && overlay === null')
  })

  it("polls the bell from everywhere, and not in a background tab", () => {
    const bell = LEARN.slice(
      LEARN.indexOf("const notificationsQuery = useQuery({")
    ).slice(0, 700)

    expect(bell).toContain("refetchInterval: MESSAGES_POLL_MS")
    expect(bell).toContain("refetchIntervalInBackground: false")
  })

  it("leaves the badge expression alone", () => {
    // One query feeds the badge and the list, so one refresh moves both. The
    // expression is pinned by badges.test.ts as well; it is restated here
    // because a poll that ALSO re-pointed the badge at a second query would
    // reintroduce the drift this shape exists to prevent.
    expect(LEARN).toContain("msgs: messagesQuery.data?.unread ?? 0")
  })
})

describe("the staff portal", () => {
  it("asks for the inbox only when the school has the module", () => {
    expect(PORTAL).toContain(
      'enabled: role !== null && !admin && portalViewOpens("msgs", flags)'
    )
  })

  it("polls the inbox only while it is on screen", () => {
    expect(PORTAL).toContain('const inboxPolls = view === "msgs" && !admin')
    expect(PORTAL).toContain(
      "refetchInterval: inboxPolls ? MESSAGES_POLL_MS : false"
    )
  })

  it("gates the view branch too, not just the query", () => {
    expect(PORTAL).toContain(
      '{view === "msgs" && !admin && portalViewOpens(view, flags) && ('
    )
  })

  it("polls the bell from everywhere, and not in a background tab", () => {
    const bell = PORTAL.slice(
      PORTAL.indexOf("const notificationsQuery = useQuery({")
    ).slice(0, 700)

    expect(bell).toContain("refetchInterval: MESSAGES_POLL_MS")
    expect(bell).toContain("refetchIntervalInBackground: false")
  })

  it("leaves the badge expression alone", () => {
    expect(PORTAL).toContain("msgs: unreadThreads(messagesQuery.data?.threads)")
  })
})

describe("what must NOT have happened", () => {
  it("does not poll the recipients list", () => {
    /*
     * Who you MAY write to changes when a registration does, not while
     * somebody is typing — and the composer reads it once when it opens. A
     * poll here would be a second unpaginated read per cycle for a list that
     * does not move, which is the kind of thing that gets added by symmetry
     * with the inbox rather than for a reason.
     */
    /*
     * THE ANCHOR IS ASSERTED BEFORE THE SLICE IS READ, and that is not
     * belt-and-braces. `indexOf` answers -1 when it finds nothing, and
     * `slice(-1)` is the LAST CHARACTER of the file — so a renamed query
     * would leave this case reading one byte and passing, reporting that
     * recipients does not poll because it could not find recipients at all.
     * Every negative assertion over a slice has that hole; the positive ones
     * above do not, because an empty slice fails them.
     */
    const at = LEARN.indexOf("const recipientsQuery = useQuery({")

    expect(at).toBeGreaterThan(-1)

    const recipients = LEARN.slice(at, at + 320)

    expect(recipients).not.toContain("refetchInterval")
  })

  it("does not reach for window.setInterval in either page", () => {
    // react-query owns the cadence. A hand-rolled timer in a component is
    // what the React Compiler lint refuses here and what every polling
    // precedent in this repo avoids.
    for (const page of [LEARN, PORTAL]) {
      expect(page).not.toContain("setInterval(() => void messagesQuery")
    }
  })
})

describe("answering an office thread", () => {
  /*
   * OFFICE THREADS REACH THIS INBOX AND THE REPLY WAS BROKEN FOR THEM.
   *
   * The server serves an office thread to anybody holding the office, so a
   * registrar already sees a student's question here. The reply called
   * `send(thread.offeringId, thread.counterpartId, body)` — the verb that
   * OPENS a conversation, which has to name a course — and an office
   * conversation has no course, so the answer was refused with a sentence
   * about courses on a screen with no course on it.
   *
   * A SCAN, for the reason the file already gives: the mutation is written
   * inline in the page component, so there is no function to call. What a
   * scan can hold is that the seam reaches for the thread-scoped verb, which
   * is exactly what a revert would undo.
   */
  it("replies by thread, not by offering and counterpart", () => {
    expect(PORTAL).toContain("messagesApi.reply(v.threadId, v.body)")
  })

  it("no longer composes the reply from an offering", () => {
    // The discriminating half: the old call named BOTH, and either one left
    // behind would mean the office case still cannot be answered.
    expect(PORTAL).not.toContain(
      "messagesApi.send(thread.offeringId, thread.counterpartId"
    )
  })
})
