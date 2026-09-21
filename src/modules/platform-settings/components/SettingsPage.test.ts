import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The console's own account screen, pinned where it is easy to get wrong.
 *
 * Three things are proved here, all of them copy or consequence rather than
 * layout: that MFA can no longer be turned off from this screen and says what
 * is enrolled instead of "On" (G34), that signing out everywhere takes the
 * shared confirm beat and says what it actually ends (G35), and that every
 * notification kind has a row saying what it delivers (G37).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const state = vi.hoisted(() => ({
  mfa: {
    data: undefined as
      | {
          enabled: boolean
          enrolledAt: string | null
          recoveryCodesRemaining: number
        }
      | undefined,
    isLoading: false,
  },
}))

vi.mock("@/modules/platform-settings/hooks/use-platform-settings", () => {
  const mutation = () => ({ mutate: vi.fn(), isPending: false })

  return {
    useMfaStatus: () => state.mfa,
    useBeginMfa: mutation,
    useConfirmMfa: mutation,
    useChangePassword: mutation,
    useEndSession: mutation,
    useSetNotificationPreference: mutation,
    useSignOutEverywhere: mutation,
    usePlatformSessions: () => ({ data: [], isLoading: false }),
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

import { NOTIFICATION_KINDS } from "@/modules/platform-notifications/types"
import {
  NOTIFICATION_PREFERENCE_ROWS,
  SettingsPage,
  mfaStatusLine,
  signOutEverywhereConfirm,
  signOutEverywhereHandler,
} from "@/modules/platform-settings/components/SettingsPage"

/** Enrolled on 2 Aug, in Lagos, with codes issued in the same breath. */
const ENROLLED = {
  enabled: true,
  enrolledAt: "2026-08-02T09:20:00Z",
  recoveryCodesRemaining: 10,
}

const NOT_ENROLLED = {
  enabled: false,
  enrolledAt: null,
  recoveryCodesRemaining: 0,
}

function markup(mfa: typeof ENROLLED | typeof NOT_ENROLLED): string {
  state.mfa = { data: mfa, isLoading: false }

  return renderToStaticMarkup(createElement(SettingsPage))
}

describe("MFA status and actions (G34, MI:6461-6463)", () => {
  it("reads as the canvas draws it in both states", () => {
    expect(mfaStatusLine(ENROLLED)).toBe(
      "Enrolled · authenticator app · recovery codes issued 2 Aug"
    )
    expect(mfaStatusLine(NOT_ENROLLED)).toBe(
      "Not enrolled — QHub staff accounts require MFA"
    )
  })

  it("marks an unstamped enrolment unmeasured rather than guessing a day", () => {
    expect(mfaStatusLine({ ...ENROLLED, enrolledAt: null })).toBe(
      "Enrolled · authenticator app · recovery codes issued —"
    )
  })

  it("reads as not enrolled while the status is unknown", () => {
    // An error leaves the query with no data. Claiming enrolment nobody can
    // see would be the dangerous way round.
    expect(mfaStatusLine(undefined)).toBe(
      "Not enrolled — QHub staff accounts require MFA"
    )
  })

  it("offers Re-enrol device when enrolled and Enrol now when not", () => {
    expect(markup(ENROLLED)).toContain("Re-enrol device")
    expect(markup(ENROLLED)).toContain(
      "Enrolled · authenticator app · recovery codes issued 2 Aug"
    )

    expect(markup(NOT_ENROLLED)).toContain("Enrol now")
    expect(markup(NOT_ENROLLED)).toContain(
      "Not enrolled — QHub staff accounts require MFA"
    )
  })

  it("draws no turn-off control in either state", () => {
    // QHub staff accounts require MFA and the disable routes now refuse, so a
    // control that offers it is a button the backend answers with a 403.
    for (const status of [ENROLLED, NOT_ENROLLED]) {
      const html = markup(status)

      expect(html).not.toMatch(/Turn off|Turn it off/)
      expect(html).not.toContain("Your password")
    }
  })

  it("keeps the required-for-staff line on both states", () => {
    for (const status of [ENROLLED, NOT_ENROLLED]) {
      expect(markup(status)).toContain(
        "MFA is required for QHub staff. The audit log&#x27;s MFA policy scan flags accounts without it — enrolment here clears the flag."
      )
    }
  })

  it("leaves the module no way to call the refused disable routes", () => {
    // Removing the control is half of it. The mutation behind it answered
    // success with "Two-factor authentication is off." — a sentence the API
    // now makes impossible — so the call itself goes too, or the next screen
    // that wants an MFA control finds one ready to wire.
    for (const file of [
      "src/modules/platform-settings/services/platform-settings.service.ts",
      "src/modules/platform-settings/hooks/use-platform-settings.ts",
    ]) {
      const code = readFileSync(path.resolve(process.cwd(), file), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

      expect(code, file).not.toMatch(/disableMfa|mfa\/disable/i)
    }
  })
})

describe("Sign out everywhere (G35, MI:6481-6485)", () => {
  it("carries the drawn confirm copy, verbatim", () => {
    expect(signOutEverywhereConfirm).toEqual({
      title: "Sign out everywhere?",
      body: "Every session except this one ends immediately — other devices land on the sign-in screen mid-task. Use this if you suspect a device is compromised.",
      label: "Sign out everywhere",
      danger: true,
    })
  })

  it("ends nothing when the beat is cancelled", async () => {
    const signOutAll = vi.fn()
    const confirm = vi.fn(async () => false)

    await signOutEverywhereHandler(confirm, signOutAll)

    expect(confirm).toHaveBeenCalledWith(signOutEverywhereConfirm)
    expect(signOutAll).not.toHaveBeenCalled()
  })

  it("ends the other sessions once the beat is taken", async () => {
    const signOutAll = vi.fn()

    await signOutEverywhereHandler(
      vi.fn(async () => true),
      signOutAll
    )

    expect(signOutAll).toHaveBeenCalledTimes(1)
  })

  it("refuses a second run while the first request is still out", async () => {
    // Two overlapping requests both carry the refresh token read at send
    // time: the later cutoff revokes the pair the earlier one re-issued and
    // stored, and returns none of its own, so the browser ends up holding
    // revoked tokens — signed out of the console by the button that promises
    // "every session except this one".
    const signOutAll = vi.fn()
    const confirm = vi.fn(async () => true)

    await signOutEverywhereHandler(confirm, signOutAll, true)

    expect(confirm).not.toHaveBeenCalled()
    expect(signOutAll).not.toHaveBeenCalled()
  })

  it("wires the button through the gate, not straight at the mutation", () => {
    // The gate above is only worth anything if the screen goes through it.
    // With no DOM in this suite there is no click to fire, so the wiring is
    // pinned the same way the disable removal is: in the source itself.
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/platform-settings/components/SettingsPage.tsx"
      ),
      "utf8"
    )

    expect(code).toMatch(
      /onClick=\{\(\) =>\s*void signOutEverywhereHandler\(\s*confirm,\s*\(\) => signOutAll\.mutate\(\),\s*signOutAll\.isPending,?\s*\)\s*\}/
    )
    expect(code).toContain("disabled={signOutAll.isPending}")

    expect(code).not.toMatch(/onClick=\{\(\) =>\s*signOutAll\.mutate\(\)/)
    expect(code).not.toMatch(/onClick=\{signOutAll\.mutate\}/)
  })

  it("no longer warns inline that this session ends too", () => {
    // The inline warn box said the opposite of what the shared beat promises.
    expect(markup(ENROLLED)).not.toContain(
      "This ends every session including this one"
    )
  })
})

describe("Notification preferences (G37, MI:6487-6492)", () => {
  it("keys the five drawn labels to the kinds they deliver", () => {
    expect(NOTIFICATION_PREFERENCE_ROWS.slice(0, 5)).toEqual([
      {
        kind: "task",
        label: "Tasks assigned to me, acceptances, ticked steps",
      },
      { kind: "ticket", label: "Ticket assignments across the team" },
      { kind: "incident", label: "Incidents opened and resolved" },
      { kind: "billing", label: "Overdue invoices and subscription changes" },
      { kind: "report", label: "Reports ready and scheduled runs" },
    ])
  })

  it("covers every kind the bell can ring, each exactly once", () => {
    const kinds = NOTIFICATION_PREFERENCE_ROWS.map((r) => r.kind)

    expect([...kinds].sort()).toEqual([...NOTIFICATION_KINDS].sort())
    expect(new Set(kinds).size).toBe(kinds.length)
  })

  it("draws a row and a switch for each, labelled by what it delivers", () => {
    const html = markup(ENROLLED)

    for (const { label } of NOTIFICATION_PREFERENCE_ROWS) {
      expect(html).toContain(`aria-label="${label}"`)
      expect(html).toContain(`>${label}</span>`)
    }
  })

  it("keeps the mute-the-bell caveat", () => {
    expect(markup(ENROLLED)).toContain(
      "These mute the bell, not the record — assignments stay visible to everyone in the queues by design."
    )
  })
})
