import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * What a session row says about where it was opened from (G36).
 *
 * The canvas draws "Lagos, NG · 10.0.4.2" beside "Active now"
 * (MI:6474-6476); the console shipped only the address and the time. The
 * location is now resolved once, where the refresh token is written, and it
 * is the one part of the line that can be unknown — GeoLite2 is a licensed
 * file an operator installs, and a session opened from a private address can
 * never be placed at all. So the proof that matters here is the collapse: no
 * "Unknown", no orphan separator, just the address and the time the row
 * already stood on.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const state = vi.hoisted(() => ({
  sessions: [] as unknown[],
}))

vi.mock("@/modules/platform-settings/hooks/use-platform-settings", () => {
  const mutation = () => ({ mutate: vi.fn(), isPending: false })

  return {
    useMfaStatus: () => ({ data: undefined, isLoading: false }),
    useBeginMfa: mutation,
    useConfirmMfa: mutation,
    useChangePassword: mutation,
    useEndSession: mutation,
    useSetNotificationPreference: mutation,
    useSignOutEverywhere: mutation,
    usePlatformSessions: () => ({ data: state.sessions, isLoading: false }),
    useNotificationPreferences: () => ({ data: undefined, isLoading: false }),
  }
})

vi.mock("next-auth/react", () => ({
  useSession: () => ({
    data: {
      user: {
        username: "A. Rivera",
        email: "a.rivera@qhub.io",
        roles: ["OWNER"],
      },
    },
  }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,") },
}))

import {
  SettingsPage,
  sessionMetaLine,
} from "@/modules/platform-settings/components/SettingsPage"
import type { PlatformSession } from "@/modules/platform-settings/types"

/** 19 Sep 2026, 09:20 UTC — 10:20 on the Lagos wall clock. */
const LAST_ACTIVE = "2026-09-19T09:20:00Z"

const PLACED: PlatformSession = {
  id: 2,
  device: "Chrome on Windows",
  location: "Lagos, NG",
  ipAddress: "197.210.44.12",
  lastActive: LAST_ACTIVE,
  createdAt: LAST_ACTIVE,
  isCurrent: false,
}

function markup(sessions: PlatformSession[]): string {
  state.sessions = sessions

  return renderToStaticMarkup(createElement(SettingsPage))
}

describe("Session location (G36, MI:6474-6476)", () => {
  it("reads location · IP · last active when the address was placed", () => {
    expect(sessionMetaLine(PLACED)).toBe(
      "Lagos, NG · 197.210.44.12 · 19 Sep · 10:20"
    )
  })

  it("collapses the location when it is unknown", () => {
    // Not "Unknown", and not a line that opens on its own separator: the row
    // simply says what it knows.
    const line = sessionMetaLine({ ...PLACED, location: null })

    expect(line).toBe("197.210.44.12 · 19 Sep · 10:20")
    expect(line).not.toMatch(/unknown/i)
    expect(line.startsWith("·")).toBe(false)
  })

  it("collapses a location the database answered with blank", () => {
    // A stored empty string is the same silence as a missing one, and it is
    // the shape that would otherwise leave " · 197.210.44.12" on the screen.
    expect(sessionMetaLine({ ...PLACED, location: "  " })).toBe(
      "197.210.44.12 · 19 Sep · 10:20"
    )
  })

  it("collapses a location an older API did not send at all", () => {
    // The console can be a deploy ahead of the API that grew the column.
    expect(
      sessionMetaLine({
        ipAddress: "197.210.44.12",
        lastActive: LAST_ACTIVE,
      })
    ).toBe("197.210.44.12 · 19 Sep · 10:20")
  })

  it("keeps the shipped fallbacks for an address and a time it lacks", () => {
    // Only the location collapses. A session with no address at all is the
    // one an operator most wants to notice, so it keeps saying so.
    expect(
      sessionMetaLine({ ...PLACED, ipAddress: null, lastActive: null })
    ).toBe("Lagos, NG · unknown IP · never used")

    expect(
      sessionMetaLine({
        ...PLACED,
        location: null,
        ipAddress: null,
        lastActive: null,
      })
    ).toBe("unknown IP · never used")
  })

  it("draws the line on the row, under the device", () => {
    // The builder is only worth anything if the screen goes through it.
    const html = markup([
      PLACED,
      {
        ...PLACED,
        id: 3,
        device: "Safari on iPhone",
        location: null,
        ipAddress: "197.210.61.80",
      },
    ])

    expect(html).toContain("Chrome on Windows")
    expect(html).toContain("Lagos, NG · 197.210.44.12 · 19 Sep · 10:20")

    expect(html).toContain("Safari on iPhone")
    expect(html).toContain("197.210.61.80 · 19 Sep · 10:20")
    expect(html).not.toContain("· 197.210.61.80")
  })

  it("leaves the empty and current-device states as they were", () => {
    expect(markup([])).toContain("No other sessions.")

    const html = markup([{ ...PLACED, id: 1, isCurrent: true }])

    expect(html).toContain("THIS DEVICE")
    expect(html).toContain("Lagos, NG · 197.210.44.12 · 19 Sep · 10:20")
  })
})
