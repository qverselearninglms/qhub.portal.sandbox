// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  clearSessionDraft,
  readSessionDrafts,
  resetSessionDrafts,
  setSessionDraft,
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
