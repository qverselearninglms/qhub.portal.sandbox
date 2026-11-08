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
  inFlightCount,
  pausedHours,
  pillFor,
  provisioningRows,
  provisioningRunDot,
  provisioningRunLine,
  reAlertLine,
  resumePromptState,
  rolloutLabel,
  signedPct,
} from "@/modules/platform-ops-overview/components/OperationsPage"
import { ROLLOUT } from "@/modules/platform-ops-overview/components/LogUpgradeDialog"
import type {
  Upgrade,
  UsageAnomaly,
} from "@/modules/platform-ops-overview/types"
import type { EstateInstitution } from "@/modules/platform-observability/types"
import type { ProvisioningRunSummary } from "@/modules/institutions/services/provisioningRuns.service"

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

/** A pill's colour pair without its word, for comparing one chip to another. */
function tone(pill: { c: string; bg: string }): { c: string; bg: string } {
  return { c: pill.c, bg: pill.bg }
}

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
    expect(INCIDENT_STATUS.IDENTIFIED).toEqual({ label: "Identified", ...SOFT })
  })

  it("gives an identified incident the accent chip, not the resolved one", () => {
    // Bundle 67 ruling 15 (README:1490-1491) overturns decision D-02: a cause
    // that is known with the fix still coming reads accent. Neither the chip a
    // closed incident wears nor the warn one Monitoring wears — an incident
    // somebody has diagnosed is still open, and it is no longer a hunt.
    expect(INCIDENT_STATUS.IDENTIFIED).toEqual({ label: "Identified", ...SOFT })
    expect(tone(INCIDENT_STATUS.IDENTIFIED)).toEqual(SOFT)
    expect(tone(INCIDENT_STATUS.IDENTIFIED)).not.toEqual(
      tone(INCIDENT_STATUS.RESOLVED)
    )
    expect(tone(INCIDENT_STATUS.IDENTIFIED)).not.toEqual(
      tone(INCIDENT_STATUS.MONITORING)
    )
  })

  it("writes the upgrade statuses as words", () => {
    expect(UPGRADE_STATUS.SCHEDULED).toEqual({ label: "Scheduled", ...WARN })
    expect(UPGRADE_STATUS.ROLLING_OUT).toEqual({
      label: "Rolling out",
      ...SOFT,
    })
    expect(UPGRADE_STATUS.COMPLETE).toEqual({ label: "Complete", ...MUTED })
    expect(UPGRADE_STATUS.ROLLED_BACK).toEqual({
      label: "Rolled back",
      ...WARN,
    })
  })

  it("gives a reversed rollout the warn chip, not the failure red", () => {
    // The other half of ruling 15 (README:1490-1491), against the same D-02:
    // a rollout that was reversed is not the red this console keeps for a
    // thing that broke.
    expect(UPGRADE_STATUS.ROLLED_BACK).toEqual({
      label: "Rolled back",
      ...WARN,
    })
    expect(tone(UPGRADE_STATUS.ROLLED_BACK)).toEqual(WARN)
    expect(tone(UPGRADE_STATUS.ROLLED_BACK)).not.toEqual(NEG)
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

  it("no longer carries a chip for a run stopped for a credential", () => {
    // Bundle 67 ruling 26 (README:1512-1514) draws that state as a dot and a
    // sentence, overturning decision D-29's pill — and a paused run no longer
    // reaches this table at all, because it is read off the runs endpoint and
    // rendered by RunRow.
    expect(PROVISIONING_STATUS.PAUSED_AWAITING_CREDENTIAL).toBeUndefined()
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

/**
 * The Provisioning tab's two ruled rows (bundle 67 ruling 26, README:1512-1514).
 *
 * It overturns decision D-29, which gave both states a pill on the shape every
 * other table here uses. Neither state was reachable honestly before: a paused
 * run arrived from the estate list as an ordinary build in flight wearing a
 * label this console had invented for it, and a timed-out run — whose tenant
 * record is deleted when the pause expires — arrived not at all.
 */
function run(
  over: Partial<ProvisioningRunSummary> = {}
): ProvisioningRunSummary {
  return {
    id: 11,
    tenantId: 4,
    status: "PAUSED_AWAITING_CREDENTIAL",
    name: "Lagos Model College",
    slug: "lagosmodel",
    owner: "T. Banda",
    environment: "shared",
    startedAt: "2026-08-26T06:10:00.000Z",
    pausedAt: "2026-08-26T06:12:00.000Z",
    pauseExpiresAt: "2026-09-02T06:12:00.000Z",
    finishedAt: null,
    awaitingCredential: true,
    timedOut: false,
    error: null,
    answers: null,
    answersKeptUntil: null,
    ...over,
  }
}

function lapsed(
  over: Partial<ProvisioningRunSummary> = {}
): ProvisioningRunSummary {
  return run({
    id: 7,
    tenantId: null,
    status: "TIMED_OUT",
    pausedAt: "2026-08-12T09:00:00.000Z",
    pauseExpiresAt: "2026-08-19T09:00:00.000Z",
    finishedAt: "2026-08-19T09:00:00.000Z",
    awaitingCredential: false,
    timedOut: true,
    answers: { name: "Kaduna Poly" },
    answersKeptUntil: "2026-09-18T09:00:00.000Z",
    ...over,
  })
}

function estate(over: Partial<EstateInstitution> = {}): EstateInstitution {
  return {
    id: 9,
    name: "Kwame Nkrumah UST",
    slug: "knust",
    domain: null,
    ownerName: null,
    status: "PROVISIONING",
    plan: null,
    programCategories: [],
    health: "OK",
    issues: 0,
    openIssue: null,
    contactEmail: null,
    students: 0,
    lecturers: 0,
    programs: 0,
    activity24h: 0,
    capturedAt: null,
    healthScore: null,
    modules: [],
    integrations: {},
    storage: { usedBytes: 0, quotaBytes: null },
    ...over,
  }
}

const NOW = new Date("2026-08-26T20:12:00.000Z")

describe("the paused provisioning row", () => {
  it("writes the ruled line with the hours counted off pausedAt", () => {
    expect(provisioningRunLine(run(), NOW)).toBe(
      "PAUSED · waiting for credential · 14h"
    )
    expect(pausedHours(run(), NOW)).toBe(14)
  })

  it("wears the amber dot, not a chip", () => {
    expect(provisioningRunDot(run())).toBe("var(--warn)")
    expect(SOURCE).toContain("PAUSED · waiting for credential")
    expect(CODE).toContain('const RESUME_RUN = "Resume"')
  })

  it("drops only the hours clause when there is no clock to count from", () => {
    // The rest of the sentence is still true. "· 0h" on a run that has been
    // waiting since yesterday would not be.
    expect(provisioningRunLine(run({ pausedAt: null }), NOW)).toBe(
      "PAUSED · waiting for credential"
    )
    expect(provisioningRunLine(run({ pausedAt: "not a date" }), NOW)).toBe(
      "PAUSED · waiting for credential"
    )
    expect(
      provisioningRunLine(run({ pausedAt: "2026-08-27T06:00:00.000Z" }), NOW)
    ).toBe("PAUSED · waiting for credential")
  })

  it("offers Resume, and reaches the credential through the drawn block", () => {
    // README:1716-1719: the credential is supplied once, through a masked
    // prompt, "from the Provisioning tab". That prompt is the drawn block's
    // own — re-drawing it beside this table would be a second place a database
    // password exists in a browser, which is the one thing its copy promises
    // it is not.
    expect(CODE).toContain("{RESUME_RUN}")
    expect(CODE).toContain("<ProvisioningPanel")
    expect(CODE).not.toContain('type="password"')
  })

  it("names no database password anywhere on this surface", () => {
    // The invented label ruling 26 replaces: lifted off the wizard's panel
    // because the row was undrawn, and never a designed string.
    expect(SOURCE).not.toContain("Waiting for the database password")
  })
})

describe("the timed-out provisioning row", () => {
  it("writes the ruled line and offers the ruled way back", () => {
    expect(provisioningRunLine(lapsed(), NOW)).toBe(
      "TIMED OUT · cleaned up · answers kept 30 days"
    )
    expect(CODE).toContain('const START_AGAIN = "Start again (prefilled)"')
    expect(CODE).toContain("{START_AGAIN}")
  })

  it("is muted rather than amber, and never red", () => {
    // D-29 gave it the neg pill. Nothing went wrong: nobody came.
    expect(provisioningRunDot(lapsed())).toBe("var(--txt3)")
    expect(provisioningRunDot(lapsed())).not.toBe("var(--neg)")
  })

  it("keeps the row when the kept answers have been pruned", () => {
    // Expiry deletes the tenant and then the answers, so both names go null.
    // The row still says an onboarding timed out on that date.
    const pruned = lapsed({ name: null, slug: null, answers: null })

    expect(provisioningRunLine(pruned, NOW)).toBe(
      "TIMED OUT · cleaned up · answers kept 30 days"
    )
    expect(provisioningRows([], [pruned])).toEqual([
      { kind: "run", run: pruned },
    ])
  })
})

describe("where the Provisioning tab's rows come from", () => {
  it("reads the runs endpoint, so a timed-out run appears at all", () => {
    // Its tenant record was removed when the pause expired, so it is in no
    // list of institutions — before this it could not be shown.
    expect(provisioningRows([], [lapsed()])).toEqual([
      { kind: "run", run: lapsed() },
    ])
    expect(CODE).toContain("provisioningRunsService.list()")
    expect(CODE).toContain("useProvisioningRuns()")
  })

  it("no longer builds the tab out of the estate list alone", () => {
    expect(CODE).not.toContain(
      '(overview?.institutions ?? []).filter( (i) => i.status === "PROVISIONING" )'
    )
    expect(CODE).toContain(
      "provisioningRows( overview?.institutions ?? [], runs?.data ?? [] )"
    )
  })

  it("keeps the builds in flight, which the runs endpoint never returns", () => {
    // PlatformProvisioningRunsController::index answers with PAUSED and
    // TIMED_OUT only. Swapping one source for the other would empty the tab
    // of every queued and running build on it.
    expect(provisioningRows([estate()], [])).toEqual([
      { kind: "tenant", id: 9, name: "Kwame Nkrumah UST", slug: "knust" },
    ])
  })

  it("shows a paused run once, as the run rather than as its tenant", () => {
    // A paused run's tenant is still PROVISIONING, so it is in both sources —
    // and the tenant row is the one that cannot say what the run waits for.
    const rows = provisioningRows(
      [estate({ id: 4, name: "Lagos Model" })],
      [run()]
    )

    expect(rows).toEqual([{ kind: "run", run: run() }])
  })

  it("puts what can be acted on first and the finished last", () => {
    const rows = provisioningRows([estate()], [run(), lapsed()])

    expect(rows.map((r) => (r.kind === "run" ? r.run.id : r.id))).toEqual([
      11, 9, 7,
    ])
  })

  it("leaves the estate's other institutions out of the tab", () => {
    expect(provisioningRows([estate({ status: "ACTIVE" })], [])).toEqual([])
  })

  it("counts only what is still in flight, so the drawn footer stays true", () => {
    // The footer and the tab badge both read "onboardings in flight"
    // (MI:6000). A timed-out run is listed and is not one.
    const rows = provisioningRows([estate()], [run(), lapsed()])

    expect(rows).toHaveLength(3)
    expect(inFlightCount(rows)).toBe(2)
    expect(CODE).toContain(
      '`${inFlight} ${inFlight === 1 ? "onboarding" : "onboardings"} in flight`'
    )
  })
})

describe("a paused run reaching the tab the long way round", () => {
  it("still wears the ruled sentence when the runs endpoint is refused", () => {
    // /platform/provisioning-runs takes institutions.create; a reader with
    // only institutions.read gets the tenant row instead. Left on the pill
    // map, that row printed the stored PAUSED_AWAITING_CREDENTIAL at them in
    // the neutral tone a finished run wears.
    expect(CODE).toContain(
      'const paused = data?.status === "PAUSED_AWAITING_CREDENTIAL"'
    )
    expect(CODE).toContain('<StateCell dot="var(--warn)">{PAUSED_ROW_LINE}')
    expect(CODE).toContain("{!paused && (")
    expect(pillFor(PROVISIONING_STATUS, "PAUSED_AWAITING_CREDENTIAL")).toEqual({
      label: "PAUSED_AWAITING_CREDENTIAL",
      ...MUTED,
    })
  })
})

describe("Resume, and the credential prompt it opens", () => {
  /** When the control was pressed, and when the progress in hand was fetched. */
  const CLICK = 1_800_000_000_000
  const ANSWERED = CLICK + 400
  const LAST_PROMPT = CLICK - 90_000

  it("opens on the click rather than on the round trip", () => {
    expect(resumePromptState(CLICK, undefined, 0)).toEqual({
      open: true,
      resumed: false,
    })
  })

  it("stays open while the run is still waiting on a person", () => {
    expect(resumePromptState(CLICK, true, ANSWERED)).toEqual({
      open: true,
      resumed: false,
    })
  })

  it("closes itself when the run stops waiting, and says that it did", () => {
    // RESUMED and CLOSED are not one fact: the block comes off screen, and
    // the row it sits under has to hear that the run is no longer paused.
    expect(resumePromptState(CLICK, false, ANSWERED)).toEqual({
      open: false,
      resumed: true,
    })
  })

  it("is shut, and nothing else, before anyone presses Resume", () => {
    expect(resumePromptState(null, false, ANSWERED)).toEqual({
      open: false,
      resumed: false,
    })
  })

  it("opens again on the next click, after it has closed itself", () => {
    // The bug this pins: held as a boolean, the flag survived the self-close,
    // and the control asked for the value it already had — an update React
    // drops, so Resume opened nothing ever again. A moment is never the
    // moment already there.
    expect(resumePromptState(ANSWERED + 1, false, ANSWERED)).toEqual({
      open: true,
      resumed: false,
    })
    expect(CODE).toContain("setOpenedAt(open ? null : Date.now())")
    expect(CODE).not.toContain("setPrompting")
  })

  it("is not shut a second time by the reading that shut it last time", () => {
    // That reading is still cached under the run's key. If the list refetch
    // failed and left the row on screen, the next Resume is answered by it
    // before its own fetch lands — and on a bare "awaitingCredential is
    // false" the block would shut on it. Same dead control, longer way round.
    expect(resumePromptState(CLICK, false, LAST_PROMPT)).toEqual({
      open: true,
      resumed: false,
    })
  })

  it("drops the row it just resumed instead of leaving it saying PAUSED", () => {
    // The runs list is read once a minute and polls nothing (staleTime
    // 60_000, no refetchInterval), and useResumeProvisioning invalidates the
    // progress key alone — so without this the operator who supplied the
    // credential is still being told the build is waiting for it.
    expect(CODE).toContain("if (!resumed) return")
    expect(CODE).toContain(
      "void queryClient.invalidateQueries({ queryKey: provisioningRunKeys.list() })"
    )
  })
})
