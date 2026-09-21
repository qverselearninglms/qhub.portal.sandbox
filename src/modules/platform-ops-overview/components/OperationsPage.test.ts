import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * Systems Overview as the draft draws it (MI:569-584, MI:5333-5364,
 * MI:5844-5854).
 *
 * Two things had drifted. Every table printed the word its API stores —
 * "SEV1", "INVESTIGATING", "ROLLING_OUT", "QUEUED", "FLEET_WIDE" — and the
 * chip behind it was toned by guessing from the letters, which put
 * Investigating in the warn colour the draft reserves for Monitoring. And an
 * anomaly read "Open" where the canvas says "New", showed one magnitude where
 * a re-alert draws two, named the previous acknowledger by login with no date
 * against it, and acknowledged on a single click — with no beat for an action
 * that stops the alerting and writes somebody's name against the judgement.
 *
 * Pure functions and maps only — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

import {
  INCIDENT_STATUS,
  PROVISIONING_STATUS,
  ROLLOUT_SCOPE_LABEL,
  SEVERITY_LABEL,
  UPGRADE_STATUS,
  acknowledgeConfirm,
  anomalyMagnitude,
  anomalyStatus,
  pillFor,
  reAlertLine,
  rolloutLabel,
  signedPct,
} from "@/modules/platform-ops-overview/components/OperationsPage"
import { ROLLOUT } from "@/modules/platform-ops-overview/components/LogUpgradeDialog"
import type {
  Upgrade,
  UsageAnomaly,
} from "@/modules/platform-ops-overview/types"

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-ops-overview/components/OperationsPage.tsx"
  ),
  "utf8"
)

/** The source without its comments, so prose about a bug is not the bug. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\s+/g, " ")

const NEG = { c: "var(--neg)", bg: "var(--neg-bg)" }
const WARN = { c: "var(--warn)", bg: "var(--warn-bg)" }
const GOOD = { c: "var(--accent)", bg: "var(--good-bg)" }
const SOFT = { c: "var(--accent)", bg: "var(--accent-soft)" }
const MUTED = { c: "var(--txt3)", bg: "var(--panel)" }

function anomaly(over: Partial<UsageAnomaly> = {}): UsageAnomaly {
  return {
    id: 1,
    institution: "Kwame Nkrumah UST",
    tenantId: 4,
    metric: "Failed sign-ins per hour",
    baseline: 40,
    observed: 164,
    deviationPct: 310,
    likelyCause: "Credential stuffing suspected",
    detectedAt: "2026-08-26T06:10:00.000Z",
    acknowledgedAt: null,
    acknowledgedBy: null,
    reAlertedAt: null,
    acknowledgedDeviationPct: null,
    previouslyAcknowledgedBy: null,
    previouslyAcknowledgedAt: null,
    ...over,
  }
}

/** The canvas's x5: acknowledged at +140%, back at +310% (MI:5352). */
function reAlerted(over: Partial<UsageAnomaly> = {}): UsageAnomaly {
  return anomaly({
    reAlertedAt: "2026-08-26T06:10:00.000Z",
    acknowledgedDeviationPct: 140,
    previouslyAcknowledgedBy: "T. Banda",
    previouslyAcknowledgedAt: "2026-08-24T07:15:00.000Z",
    ...over,
  })
}

function upgrade(over: Partial<Upgrade> = {}): Upgrade {
  return {
    id: 1,
    title: "Video transcoding pipeline v2",
    component: "Media",
    version: "v2.0.0",
    rolloutScope: "FLEET_WIDE",
    status: "SCHEDULED",
    scheduledFor: "2026-09-01T01:00:00.000Z",
    startedAt: null,
    completedAt: null,
    loggedBy: null,
    institutions: [],
    ...over,
  }
}

describe("anomaly status", () => {
  it("calls an unacknowledged anomaly New, not Open", () => {
    expect(anomalyStatus(anomaly())).toEqual({ label: "New", ...WARN })
    expect(CODE).not.toContain('"Open"')
  })

  it("mutes an acknowledged one and reddens a re-alert", () => {
    expect(
      anomalyStatus(anomaly({ acknowledgedAt: "2026-08-24T07:15:00Z" }))
    ).toEqual({ label: "Acknowledged", ...MUTED })

    expect(anomalyStatus(reAlerted())).toEqual({ label: "Re-alerted", ...NEG })
  })

  it("keeps Re-alerted even though the server cleared the acknowledgement", () => {
    // A re-alert nulls acknowledged_at, so "acknowledged_at is null" alone
    // would report it as never-seen.
    expect(anomalyStatus(reAlerted({ acknowledgedAt: null })).label).toBe(
      "Re-alerted"
    )
  })

  it("calls an acknowledged re-alert Acknowledged, not Re-alerted", () => {
    // acknowledgeAnomaly() writes acknowledged_at and leaves re_alerted_at
    // standing, and the presenter emits it unconditionally, so this row
    // really does arrive carrying both. Reading the re-alert first left it
    // red for good — and its Acknowledge button on, 409ing on the next click.
    expect(
      anomalyStatus(reAlerted({ acknowledgedAt: "2026-08-26T08:00:00Z" }))
    ).toEqual({ label: "Acknowledged", ...MUTED })
  })

  it("drops the sub-line and the button on that same row", () => {
    // MI:5360 blanks prevAck on acknowledge; MI:5847 offers the button on
    // New and Re-alerted only.
    expect(CODE).toContain(
      "anomaly.reAlertedAt !== null && anomaly.acknowledgedAt === null"
    )
    expect(CODE).toContain("canManage && anomaly.acknowledgedAt === null && (")
    expect(CODE).not.toContain("(anomaly.acknowledgedAt === null || reAlerted)")
  })

  it("counts both footer figures by status, not by the timestamps", () => {
    expect(CODE).toContain(
      'const newCount = all.filter((a) => anomalyStatus(a).label === "New").length'
    )

    // The raw column never falls once it is set, so counting re-alerts by it
    // would keep reporting one after it had been dealt with (MI:5862 counts
    // by status).
    expect(CODE).toContain('(a) => anomalyStatus(a).label === "Re-alerted"')
    expect(CODE).not.toContain("all.filter((a) => a.reAlertedAt !== null)")
  })
})

describe("the magnitude cell", () => {
  it("keeps the sign, because a collapse is not a spike", () => {
    expect(signedPct(310)).toBe("+310%")
    expect(signedPct(-62)).toBe("-62%")
    expect(signedPct(0)).toBe("0%")
  })

  it("carries both magnitudes on a re-alert, as the canvas writes them", () => {
    expect(anomalyMagnitude(reAlerted())).toBe(
      "+310% · was +140% when acknowledged"
    )
  })

  it("shows one magnitude when nothing was acknowledged before", () => {
    expect(anomalyMagnitude(anomaly({ deviationPct: 180 }))).toBe("+180%")
  })

  it("signs the previous magnitude too", () => {
    expect(
      anomalyMagnitude(
        reAlerted({ deviationPct: -80, acknowledgedDeviationPct: -40 })
      )
    ).toBe("-80% · was -40% when acknowledged")
  })
})

describe("the re-alert line", () => {
  it("names the acknowledger, dates it day-first and gives the magnitude", () => {
    expect(reAlertLine(reAlerted())).toBe(
      "Came back worse · Acknowledged by T. Banda · 24 Aug, at +140%"
    )
  })

  it("says only what it knows when the acknowledger is gone", () => {
    expect(
      reAlertLine(
        reAlerted({
          previouslyAcknowledgedBy: null,
          previouslyAcknowledgedAt: null,
        })
      )
    ).toBe("Came back worse · previously acknowledged · at +140%")
  })

  it("never reads like a first sighting", () => {
    expect(reAlertLine(reAlerted())).toContain("Came back worse")
  })
})

describe("the acknowledge beat", () => {
  it("asks in the draft's words", () => {
    expect(acknowledgeConfirm(reAlerted())).toEqual({
      title: "Acknowledge this anomaly?",
      body:
        "“Failed sign-ins per hour” at Kwame Nkrumah UST (+310% · was +140% " +
        "when acknowledged) stops alerting. Acknowledging records your name " +
        "against it — it means “seen and judged expected”, not “fixed”. It " +
        "re-alerts if the deviation doubles.",
      label: "Acknowledge",
    })
  })

  it("routes the button through the shared confirm, not straight to the API", () => {
    expect(CODE).toContain("if (await confirm(acknowledgeConfirm(anomaly)))")
    expect(CODE).not.toContain("onClick={() => acknowledge.mutate(anomaly.id)}")
  })
})

describe("the drawn status maps", () => {
  it("hyphenates the severities", () => {
    expect(SEVERITY_LABEL).toEqual({
      SEV1: "SEV-1",
      SEV2: "SEV-2",
      SEV3: "SEV-3",
    })
  })

  it("tones an incident by its status, not by the letters in it", () => {
    expect(INCIDENT_STATUS.INVESTIGATING).toEqual({
      label: "Investigating",
      ...NEG,
    })
    expect(INCIDENT_STATUS.MONITORING).toEqual({
      label: "Monitoring",
      ...WARN,
    })
    expect(INCIDENT_STATUS.RESOLVED).toEqual({ label: "Resolved", ...GOOD })
    expect(INCIDENT_STATUS.IDENTIFIED).toEqual({ label: "Identified", ...WARN })
  })

  it("writes the upgrade statuses as words", () => {
    expect(UPGRADE_STATUS.SCHEDULED).toEqual({ label: "Scheduled", ...WARN })
    expect(UPGRADE_STATUS.ROLLING_OUT).toEqual({
      label: "Rolling out",
      ...SOFT,
    })
    expect(UPGRADE_STATUS.COMPLETE).toEqual({ label: "Complete", ...MUTED })
    expect(UPGRADE_STATUS.ROLLED_BACK).toEqual({ label: "Rolled back", ...NEG })
  })

  it("calls a build in flight In progress and a finished one Live", () => {
    expect(PROVISIONING_STATUS.QUEUED).toEqual({
      label: "In progress",
      ...WARN,
    })
    expect(PROVISIONING_STATUS.RUNNING).toEqual({
      label: "In progress",
      ...WARN,
    })
    expect(PROVISIONING_STATUS.SUCCEEDED).toEqual({ label: "Live", ...GOOD })
    expect(PROVISIONING_STATUS.FAILED).toEqual({ label: "Failed", ...NEG })
  })

  it("says what a run stopped for a credential is waiting on", () => {
    // TenantProvisioningRun::STATUS_PAUSED is reachable and undrawn. Without
    // a map entry pillFor would print PAUSED_AWAITING_CREDENTIAL verbatim —
    // the defect this slice exists to remove — and print it in the neutral
    // tone, so a run stopped dead would read like a finished one.
    expect(PROVISIONING_STATUS.PAUSED_AWAITING_CREDENTIAL).toEqual({
      label: "Waiting for the database password",
      ...WARN,
    })

    expect(
      pillFor(PROVISIONING_STATUS, "PAUSED_AWAITING_CREDENTIAL").label
    ).not.toContain("_")
  })

  it("gives a status nobody has drawn its own word and a neutral chip", () => {
    expect(pillFor(INCIDENT_STATUS, "POSTMORTEM")).toEqual({
      label: "POSTMORTEM",
      ...MUTED,
    })
  })

  it("prints no raw enum: every chip goes through a map", () => {
    expect(CODE).toContain("pillFor(INCIDENT_STATUS, incident.status)")
    expect(CODE).toContain("pillFor(UPGRADE_STATUS, upgrade.status)")
    expect(CODE).toContain(
      'pillFor(PROVISIONING_STATUS, data?.status ?? "QUEUED")'
    )
    expect(CODE).not.toContain("StatusPill label=")
  })
})

describe("the rollout column", () => {
  it("spells the scopes exactly as the Log upgrade dialog offers them", () => {
    expect(ROLLOUT.map((r) => r.label)).toEqual(
      ROLLOUT.map((r) => ROLLOUT_SCOPE_LABEL[r.key])
    )
  })

  it("writes a fleet-wide rollout as Fleet-wide", () => {
    expect(rolloutLabel(upgrade())).toBe("Fleet-wide")
  })

  it("writes a narrower rollout as how far it reaches", () => {
    expect(
      rolloutLabel(
        upgrade({
          rolloutScope: "COHORT",
          institutions: ["UNILAG", "ABU", "KNUST"],
        })
      )
    ).toBe("3 tenants")

    expect(
      rolloutLabel(
        upgrade({ rolloutScope: "SINGLE_TENANT", institutions: ["UNILAG"] })
      )
    ).toBe("1 tenant")
  })

  it("falls back to the scope's own name, then to the unmeasured dash", () => {
    expect(rolloutLabel(upgrade({ rolloutScope: "COHORT" }))).toBe("Cohort")
    expect(rolloutLabel(upgrade({ rolloutScope: null }))).toBe("—")
  })
})
