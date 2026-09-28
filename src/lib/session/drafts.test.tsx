// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  clearSessionDraft,
  readKeptSessionDrafts,
  readSessionDrafts,
  resetKeptSessionDrafts,
  resetSessionDrafts,
  seedSessionDrafts,
  setSessionDraft,
  takeScopedSessionDraft,
  useSessionDraft,
} from "@/lib/session/drafts"

/**
 * The register a composer leaves its text in, so an expiry can keep it.
 *
 * This is the half that makes the warning's drawn sentence true — "Anything
 * you'd saved stays saved; open drafts are kept on this device." The engine's
 * side of it (that an expiry actually reads this) is pinned in
 * useSessionTimeout.test.tsx; what is proved here is that a mounted composer is
 * registered, a closed one is not, and one app's drafts never reach another's.
 */

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
}

const unmount = async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
}

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  resetSessionDrafts("console")
  resetSessionDrafts("portal")
  resetSessionDrafts("student")
})

afterEach(() => {
  resetSessionDrafts("console")
  resetSessionDrafts("portal")
  resetSessionDrafts("student")
})

/** A composer, reduced to the one line the real ones add. */
const Composer = ({ value }: { value: string }) => {
  useSessionDraft("console", "tDraft", value)

  return null
}

describe("the register itself", () => {
  it("holds what a composer named, under the drawn key", () => {
    setSessionDraft("console", "nkTitle", "Reconcile UNILAG's invoices")
    setSessionDraft("console", "nkBody", "What done looks like")

    expect(readSessionDrafts("console")).toEqual({
      nkTitle: "Reconcile UNILAG's invoices",
      nkBody: "What done looks like",
    })
  })

  /* An empty composer is nothing to keep, and a banner promising it kept one
     would be the falsehood this whole mechanism exists to avoid. */
  it("holds nothing for an empty field", () => {
    setSessionDraft("console", "tDraft", "typed")
    setSessionDraft("console", "tDraft", "")

    expect(readSessionDrafts("console")).toEqual({})
  })

  it("forgets one on request", () => {
    setSessionDraft("console", "tDraft", "typed")
    clearSessionDraft("console", "tDraft")

    expect(readSessionDrafts("console")).toEqual({})
  })

  it("keeps each app's drafts to itself", () => {
    setSessionDraft("console", "tDraft", "a console reply")
    setSessionDraft("portal", "msgDraft", "a portal message")

    expect(readSessionDrafts("console")).toEqual({ tDraft: "a console reply" })
    expect(readSessionDrafts("portal")).toEqual({
      msgDraft: "a portal message",
    })
    expect(readSessionDrafts("student")).toEqual({})
  })

  it("hands back a copy, not the live register", () => {
    setSessionDraft("console", "tDraft", "typed")
    const read = readSessionDrafts("console")
    setSessionDraft("console", "tDraft", "typed some more")

    expect(read).toEqual({ tDraft: "typed" })
  })
})

describe("a composer's one line", () => {
  it("registers what is in the field right now", async () => {
    await mount(<Composer value="a half-typed reply" />)

    expect(readSessionDrafts("console")).toEqual({
      tDraft: "a half-typed reply",
    })

    await unmount()
  })

  it("keeps up with the typing", async () => {
    await mount(<Composer value="a half" />)
    await act(async () => {
      root.render(<Composer value="a half-typed reply" />)
    })

    expect(readSessionDrafts("console")).toEqual({
      tDraft: "a half-typed reply",
    })

    await unmount()
  })

  /* Closed, cancelled or submitted: there is no longer an open draft, and the
     expiry must not promise one was kept. */
  it("offers nothing once the composer has gone", async () => {
    await mount(<Composer value="a half-typed reply" />)
    await unmount()

    expect(readSessionDrafts("console")).toEqual({})
  })

  it("offers nothing while the field is empty", async () => {
    await mount(<Composer value="" />)

    expect(readSessionDrafts("console")).toEqual({})

    await unmount()
  })
})

describe("what a restore left waiting for its composer", () => {
  /**
   * The live autosave has to write down every draft this device is keeping, and
   * between a restore and the moment the owning card is opened these are kept
   * HERE and nowhere else. So the engine can read them — the only reader, and
   * the reason this exists (see ./useSessionTimeout's `openDrafts`).
   */
  beforeEach(() => {
    resetKeptSessionDrafts("portal")
  })

  it("is what the shell seeded and no composer has claimed", () => {
    seedSessionDrafts("portal", { "msgDraft:t-4": "The mark was released on" })

    expect(readKeptSessionDrafts("portal")).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })
  })

  it("no longer offers one the composer has taken", () => {
    seedSessionDrafts("portal", { "msgDraft:t-4": "The mark was released on" })
    takeScopedSessionDraft("portal", "msgDraft")

    // Now the open registry holds it instead, which is what the autosave reads
    // second — so the word is written down exactly once either way.
    expect(readKeptSessionDrafts("portal")).toEqual({})
  })

  it("keeps the apps apart, as the open half does", () => {
    seedSessionDrafts("portal", { "msgDraft:t-4": "The mark was released on" })

    expect(readKeptSessionDrafts("console")).toEqual({})
    expect(readKeptSessionDrafts("student")).toEqual({})
  })

  /*
   * The open half needs no such call in production — a composer registers from an
   * effect and drops on unmount, so signing out empties it by unmounting the
   * shell. This half has no owner to do that, so the engine empties it at every
   * session boundary: it is module state, per page instance and not per session,
   * and both shipped shells sign out with no reload. Left behind, what a restore
   * handed one account and no card ever claimed is what the NEXT account's
   * autosave writes down as theirs (../session/useSessionTimeout).
   */
  it("is emptied on demand, which is what a session boundary does", () => {
    seedSessionDrafts("portal", { "msgDraft:t-4": "The mark was released on" })

    resetKeptSessionDrafts("portal")

    expect(readKeptSessionDrafts("portal")).toEqual({})
    expect(takeScopedSessionDraft("portal", "msgDraft")).toBeNull()
  })
})
