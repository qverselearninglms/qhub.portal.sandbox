// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ModuleFlagKey } from "@/lib/feature-flags/moduleGate"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"

/**
 * The admin rail, mounted, with and without the two flag-gated modules.
 *
 * `moduleGate.test.ts` proves the rule; this proves the SHELL OBEYS IT — that
 * the rail the browser gets is the filtered list and not `NAV_ADMIN`. The two
 * entries are in `NAV_ADMIN` whatever the flags say, because the crumb over
 * the isn't-enabled card is read from there, so a shell that forgot to filter
 * would draw both pills and no test of the helper would notice.
 *
 * README B75 GATING: "off → the menu item is REMOVED in the portal (admin)".
 * Removed, not greyed — so the assertions are over the pills that exist.
 *
 * THE ONE THING INJECTED is the surface map, by handing the REAL `visibleNav`
 * a map of this file's own. The app's map is a frozen constant and nothing
 * writes to it — not the app, not a test — so mounting the shell against a
 * built surface means passing the map, not assigning into a shared one. The
 * rule under test, that the rail is filtered at all and by what, is the real
 * implementation either way.
 */

const { built } = vi.hoisted(() => ({
  built: {
    payments: false,
    installments: false,
    accommodation: false,
    messaging: false,
    built_application_form: false,
  },
}))

vi.mock("@/lib/feature-flags/moduleGate", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/feature-flags/moduleGate")>()

  return {
    ...actual,
    visibleNav: <T,>(
      entries: readonly T[],
      flagOf: (entry: T) => ModuleFlagKey | null,
      flags: FeatureFlagMap | undefined
    ) => actual.visibleNav(entries, flagOf, flags, built),
  }
})

import { PortalShell } from "@/modules/portal/components/PortalShell"

let host: HTMLDivElement

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
})

afterEach(() => {
  host.remove()
  built.accommodation = false
  built.installments = false
})

/** The pills in the rail, by their words. */
function railLabels(flags: FeatureFlagMap | undefined): string[] {
  const root = createRoot(host)
  act(() => {
    root.render(
      <PortalShell
        role="admin"
        view="overview"
        onNavigate={() => {}}
        identity={{ chrome: null, name: "Bola Adeyemi" }}
        notices={[]}
        badges={{}}
        onSignOut={() => {}}
        sessionWarning={{
          sxWarnOn: false,
          sxLeft: "2:00",
          sxBody: "",
          sxStay: () => {},
          sxNow: () => {},
        }}
        flags={flags}
      >
        <div />
      </PortalShell>
    )
  })

  const rail = host.querySelector("nav")

  return [...(rail?.querySelectorAll("button") ?? [])].map((b) =>
    (b.textContent ?? "").trim()
  )
}

describe("the admin rail against the institution's flags", () => {
  it("draws neither pill while the school does not have the modules", () => {
    const labels = railLabels({ accommodation: false, installments: false })

    expect(labels).toContain("Billing")
    expect(labels).not.toContain("Accommodation")
    expect(labels).not.toContain("Instalments")
  })

  it("draws neither pill while the flags have not been read", () => {
    const labels = railLabels(undefined)

    expect(labels).toContain("Billing")
    expect(labels).not.toContain("Accommodation")
    expect(labels).not.toContain("Instalments")
  })

  it("draws a pill once the school has the module AND the screens exist", () => {
    built.accommodation = true

    const labels = railLabels({ accommodation: true, installments: true })

    expect(labels).toContain("Accommodation")
    // installments is on at this school too, and its screens are not built —
    // which is the half of the gate this case isolates.
    expect(labels).not.toContain("Instalments")
  })
})
