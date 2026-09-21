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

  /** Before the first poll answers there is no run to read at all. */
  it("holds the shape while the first poll is in flight", () => {
    expect(provisioningFailedTitle(undefined)).toBe(
      "Provisioning failed at step 1 of 10"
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
})
