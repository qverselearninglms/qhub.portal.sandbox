import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { provisioningFailedTitle } from "@/modules/institutions/components/ProvisioningPanel"
import type { ProvisioningProgress } from "@/modules/institutions/types"

/** A run stopped at `failedAt`, with only the fields the title reads set. */
function failedRun(
  failedAt: string | null,
  completed = 6,
  total = 11
): ProvisioningProgress {
  return {
    status: "FAILED",
    completed,
    total,
    percent: Math.round((completed / total) * 100),
    steps: [
      { key: "tenant", label: "Tenant record", done: true },
      { key: "database", label: "Database", done: true },
      { key: "migrations", label: "Schema migrations", done: true },
      { key: "calendar", label: "Academic calendar", done: true },
      { key: "structure", label: "Structural nodes", done: true },
      { key: "branding", label: "Branding", done: true },
      { key: "admin", label: "Primary admin invitation", done: false },
    ],
    failedAt,
    error: "SQLSTATE[HY000] [2002] Connection refused",
    awaitingCredential: false,
    pauseExpiresAt: null,
    timedOut: false,
  }
}

describe("the failed state's title", () => {
  it("names the step it stopped in, not just its number (MI:3550)", () => {
    expect(provisioningFailedTitle(failedRun("admin"))).toBe(
      "Provisioning failed at step 7 of 11 — Primary admin invitation"
    )
  })

  it("counts the step after the last one that finished", () => {
    expect(provisioningFailedTitle(failedRun("database", 1, 11))).toBe(
      "Provisioning failed at step 2 of 11 — Database"
    )
  })

  /*
   * The dash earns its place by having something after it. A run that never
   * recorded a step — a worker killed between two of them — has no label to
   * name, and "… of 11 — " would read as a label that failed to load rather
   * than as a run that never named one.
   */
  it("leaves the dash off a run that named no step", () => {
    expect(provisioningFailedTitle(failedRun(null))).toBe(
      "Provisioning failed at step 7 of 11"
    )
  })

  it("leaves it off a step the run's own list does not carry", () => {
    expect(provisioningFailedTitle(failedRun("certificates"))).toBe(
      "Provisioning failed at step 7 of 11"
    )
  })

  /**
   * Before the first poll answers there is no run to read at all — so there
   * is no total either, and the title must not invent one.
   *
   * THIS ASSERTION USED TO LOCK A FALSEHOOD IN PLACE: it required
   * "step 1 of 10" while the server's catalogue held eleven steps, so the one
   * test covering the no-data path was pinning a denominator nothing else
   * agreed with. A fallback the test asserts and the server never supplies
   * cannot be caught by any amount of searching — it agrees with itself.
   */
  it("prints no denominator while the first poll is in flight", () => {
    expect(provisioningFailedTitle(undefined)).toBe(
      "Provisioning failed at step 1"
    )
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * panel. The title is tested directly above; these guard the copy and the one
 * wiring decision that live in the markup — that the drawn strings are the
 * ones shipped, and that the second button is wired to the prop the dialog
 * passes rather than to the one beside it.
 */
describe("the panel's lifted copy", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/institutions/components/ProvisioningPanel.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  /* Q23: the credential prompt says "stored encrypted", never "vault". */
  it("says stored encrypted, never vault (MI:3536)", () => {
    expect(code).toContain('"Store encrypted & resume"')
    expect(code).not.toMatch(/vault/i)
  })

  it("offers Retry as-is beside Back to the form (MI:3555)", () => {
    expect(code).toContain("Retry as-is")
    expect(code).toMatch(/onClick=\{onRetry\}/)
  })

  /* Bundle 24: straight quotes stay straight. */
  it("keeps the timed-out line's apostrophe straight", () => {
    expect(code).toContain("the form&apos;s answers are kept for 30")
    expect(code).not.toContain("&rsquo;")
  })

  /** JSX wraps the drawn sentences; the sentences are what is asserted. */
  const flat = code.replace(/\s+/g, " ")

  describe("the paused state (MI:3527-3538)", () => {
    it("names the state and the step it stopped in", () => {
      expect(flat).toContain("PAUSED · WAITING FOR CREDENTIAL")
      expect(flat).toContain(
        "· the tenant record exists, nothing else has been built"
      )
    })

    it("says where the password goes, in the drawn words", () => {
      expect(flat).toContain("The job needs the database password for")
      expect(flat).toContain(
        "It is entered once, stored encrypted on the tenant record, and never shown again — this prompt is the only place it ever exists in a browser. (A dedicated secret manager is on the roadmap; until then this is an encrypted column, and we say so.)"
      )
    })

    it("collects it in the drawn input and resubmits it from the drawn button", () => {
      expect(flat).toContain('placeholder="Database password"')
      expect(flat).toContain('type="password"')
      // The one place the secret is accepted: straight to the resume
      // mutation, with the field cleared the moment the API has it.
      expect(flat).toMatch(
        /resume\.mutate\(password, \{ onSuccess: \(\) => setPassword\(""\) \}\)/
      )
    })

    it("keeps the drawn reassurance about closing the window", () => {
      expect(flat).toContain(
        "Safe to close — the run stays paused for <b>7 days</b>; anyone with the onboarding permission can supply the credential from the Provisioning tab. After 7 days the run times out and the tenant record is cleaned up — nothing half-provisioned is left in the estate."
      )
    })
  })

  describe("the timed-out state (MI:3539-3545, README:1562-1566)", () => {
    it("ships the drawn pill and its line", () => {
      expect(flat).toContain("TIMED OUT · CLEANED UP")
      expect(flat).toContain(
        "Paused 7 days with no credential — the tenant record was removed. Start the wizard again; the form&apos;s answers are kept for 30 days and prefill."
      )
    })

    /*
     * The canvas draws the state inside the paused block, under a caption
     * saying where it will be found. Drawn once, so it is built once and
     * shown in both places rather than given a second treatment.
     */
    it("forecasts it inside the paused block, under the drawn caption", () => {
      expect(flat).toContain(
        "IF THE RUN TIMES OUT — WHAT THE PROVISIONING TAB SHOWS"
      )
      expect(flat).toContain("<TimedOutBlock forecast />")
      expect(code.match(/TIMED OUT · CLEANED UP/g)).toHaveLength(1)
    })

    /* The caption is a forecast, and false over a run that already lapsed. */
    it("drops the caption once the run has actually timed out", () => {
      expect(flat).toContain("{timedOut && <TimedOutBlock forecast={false} />}")
      expect(flat).toContain("{forecast && (")
    })
  })
})
