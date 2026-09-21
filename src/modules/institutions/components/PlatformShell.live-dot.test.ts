import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it } from "vitest"

import {
  NAV,
  auditLiveDotStyle,
} from "@/modules/institutions/components/PlatformShell"
import {
  AUDIT_LIVE_DOT_COLOR,
  auditFeedStatus,
  useAuditLiveStore,
} from "@/modules/platform-team/store/audit-live"

/**
 * The Audit log nav item's live dot (MI:247).
 *
 * The dot and the audit page's LIVE / PAUSED pill are the same fact drawn
 * twice, and the nav is a sibling of the page rather than its parent — so the
 * fact sits in a store both of them read. What is proved here is the nav half:
 * which item wears a dot, the geometry the canvas draws it at, and that its
 * colour is the store's answer rather than anything the shell decides for
 * itself. The store's own reasoning — paused is not lost — is proved next to
 * the store.
 */

/** The colour the nav dot paints at, for whatever the shared store now says. */
function dotColour(): string {
  return AUDIT_LIVE_DOT_COLOR[auditFeedStatus(useAuditLiveStore.getState())]
}

describe("which nav item carries a live dot", () => {
  it("is the Audit log, and only the Audit log", () => {
    const withDot = NAV.filter((item) => item.liveDot)

    expect(withDot.map((item) => item.href)).toEqual(["/platform/audit"])
    expect(withDot.map((item) => item.label)).toEqual(["Audit log"])
  })

  it("never asks one item to carry a dot and a badge", () => {
    // Both are drawn with margin-left:auto, so an item holding both would put
    // the count and the dot in the same place.
    expect(NAV.filter((item) => item.liveDot && item.badge)).toEqual([])
  })
})

describe("the dot the nav draws", () => {
  beforeEach(() => {
    useAuditLiveStore.setState({ live: true, connected: true })
  })

  it("is the drawn 7px circle, pushed to the end of the row", () => {
    expect(auditLiveDotStyle("var(--accent)")).toEqual({
      marginLeft: "auto",
      width: 7,
      height: 7,
      borderRadius: 999,
      background: "var(--accent)",
    })
  })

  it("opens in the accent, because the feed opens live", () => {
    expect(auditLiveDotStyle(dotColour()).background).toBe("var(--accent)")
  })

  it("greys out when the poll stops coming back, and returns when it does", () => {
    useAuditLiveStore.getState().setConnected(false)

    expect(auditLiveDotStyle(dotColour()).background).toBe("var(--txt4)")

    useAuditLiveStore.getState().setConnected(true)

    expect(auditLiveDotStyle(dotColour()).background).toBe("var(--accent)")
  })

  it("goes amber while the operator has the stream paused", () => {
    useAuditLiveStore.getState().toggleLive()
    useAuditLiveStore.getState().setConnected(false)

    // Paused, not lost: nothing is polling, so no connection has dropped.
    expect(auditLiveDotStyle(dotColour()).background).toBe("var(--warn)")
  })
})

describe("how the shell wires the dot up", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/institutions/components/PlatformShell.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("renders the dot only on an item that declares one", () => {
    expect(code).toMatch(/\{item\.liveDot && <AuditLiveDot \/>\}/)
  })

  it("reads its colour from the shared feed store", () => {
    expect(code).toMatch(
      /import \{ useAuditLiveDotColor \} from "@\/modules\/platform-team\/store\/audit-live"/
    )
    expect(code).toMatch(/const color = useAuditLiveDotColor\(\)/)
    expect(code).toMatch(/style=\{auditLiveDotStyle\(color\)\}/)
  })

  it("subscribes one span rather than the whole nav", () => {
    // The hook is called in AuditLiveDot and nowhere else — NavLink itself
    // never touches the store, so a feed dropping re-renders the dot alone and
    // leaves the other nine items and their badges where they are.
    expect(code).toMatch(
      /function AuditLiveDot\(\)[\s\S]*?useAuditLiveDotColor\(\)/
    )
    expect(code.match(/useAuditLiveDotColor\(\)/g)).toHaveLength(1)
  })

  it("keeps the dot out of the nav item's accessible name", () => {
    expect(code).toMatch(
      /<span\s+aria-hidden="true"\s+style=\{auditLiveDotStyle\(color\)\}/
    )
  })
})
