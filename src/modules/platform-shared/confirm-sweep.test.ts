import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * One shared confirm, and every consequential console action routed through
 * it (README:68-74, product rule #3 — "enforced").
 *
 * The rule is the kind that decays quietly: nobody removes a beat, somebody
 * adds a control next to one. That is exactly how the estate health panel's
 * Resume shipped without a beat while its sibling Suspend, three lines above
 * it, awaited one — and while the same tenant-resume WAS confirmed in the
 * drawer. So the sweep is a standing source scan rather than a one-off audit:
 * it reads every `.mutate(` and `.mutateAsync(` site in the ten console module
 * files and insists that each one is either gated by a confirm or written down
 * below with the reason it takes none. A new mutation reds this file until it
 * is classified.
 *
 * Both call shapes are read because both are written in this codebase — the
 * awaited `.mutateAsync(` form carries destructive actions elsewhere in the
 * tree (feature-registry's delete, for one) — and a scan that only saw
 * `.mutate(` would let the next console action written that way past the one
 * guarantee this file exists to give.
 *
 * A source scan is the only form available — the suite is node-only, with no
 * React plugin (see vitest.config.ts) — and it is also the right form: what
 * decays is the shape of the code, not a rendered pixel.
 */

const ROOT = process.cwd()

/**
 * The ten console module files the sweep covers — the union of the two halves
 * the audit was originally split into. Every consequential action the ruling
 * enumerates lives in one of them.
 */
const CONSOLE_MODULES = [
  "src/modules/tickets/components/TicketQueueTable.tsx",
  "src/modules/platform-ops-overview/components/OperationsPage.tsx",
  "src/modules/announcements/components/PlatformAnnouncementsShell.tsx",
  "src/modules/platform-reports/components/ReportsPage.tsx",
  "src/modules/platform-team/components/RolesView.tsx",
  "src/modules/billing/components/ChangePlanDialog.tsx",
  "src/modules/platform-settings/components/SettingsPage.tsx",
  "src/modules/institutions/drawer/InstitutionDrawer.tsx",
  "src/modules/institutions/drawer/MaintenanceTab.tsx",
  "src/modules/billing/components/SubscriptionsTable.tsx",
]

const source = (rel: string): string =>
  readFileSync(path.join(ROOT, rel), "utf8")

/**
 * A mutation call and its receiver — `clear.mutate(`, `deleteMutation
 * .mutateAsync(`. One regex, so the scan, the beat walk and the printed name
 * can never disagree about what counts as a mutation.
 */
const MUTATION = /(\w+\.mutate(?:Async)?)\(/

/** Net curly braces a line opens. */
const opens = (text: string): number =>
  (text.match(/\{/g) ?? []).length - (text.match(/\}/g) ?? []).length

/**
 * A `.then(` / `.catch(` / `.finally(` continuation, which is the same
 * statement as the call it is chained onto: `void confirm(…)` on one line and
 * `).then((ok) => {` on the next is one beat, not two scopes.
 */
const CHAINED = /^\s*\)?\s*\.(then|catch|finally)\(/

/** A line that opens a function body — the edge of the handler. */
const HANDLER_OPENER = /=>|\bfunction\b/

/** Enough to reach the top of any handler in these files; a bound, not a rule. */
const MAX_WALK = 40

/**
 * The handler a mutation sits in — the lines an asking could be written on.
 *
 * A fixed window of lines was the obvious first shape and it is the wrong
 * one: the estate panel's ungated Resume sat three lines under its sibling
 * Suspend's `await confirm(…)`, so any window wide enough to hold a real
 * handler also let a neighbour's beat stand in for the missing one. The walk
 * instead climbs out of the mutation's own scope and stops at the function
 * that opened it. `if (ok) {` is not that boundary, so a beat may sit above
 * the branch it guards; a `.then(` continuation is not one either.
 */
function handlerText(lines: string[], i: number): string {
  const line = lines[i]!
  const head = line.slice(0, MUTATION.exec(line)!.index)

  // A handler written entirely on its own line — `onResume={() => …mutate(…)}`
  // — has room for nothing before the mutation, so it is its own answer.
  if (opens(head) > 0 && HANDLER_OPENER.test(head)) return head

  const collected = [head]
  let depth = 0

  for (let j = i - 1; j >= 0 && i - j <= MAX_WALK; j--) {
    const text = lines[j]!

    collected.unshift(text)
    depth += opens(text)

    if (depth > 0) {
      if (HANDLER_OPENER.test(text) && !CHAINED.test(text)) break

      depth = 0
    }
  }

  return collected.join("\n")
}

/**
 * Same-file helpers that do the asking on a caller's behalf.
 *
 * Three beats are written this way — `requestCancel`, `requestPlanChange`,
 * `signOutEverywhereHandler` — so that the answer, not the click, is what
 * reaches the mutation, and so the beat is provable without a DOM. Their
 * callers read as `const id = await requestCancel(s, confirm)`, which is a
 * beat even though the word `confirm(` is a function away.
 */
function confirmGatedHelpers(text: string): string[] {
  const names: string[] = []

  for (const match of text.matchAll(/^(?:export )?async function (\w+)\(/gm)) {
    const end = text.indexOf("\n}", match.index)
    const body = text.slice(match.index, end === -1 ? text.length : end)

    if (/\bconfirm\(/.test(body)) names.push(match[1]!)
  }

  return names
}

type Site = { file: string; call: string }

/** Every mutation site in a file, in source order, with its beat verdict. */
function mutationSites(rel: string): Array<Site & { gated: boolean }> {
  const text = source(rel)
  const lines = text.split("\n")
  const helpers = confirmGatedHelpers(text)

  return lines.flatMap((line, i) => {
    if (!MUTATION.test(line)) return []

    const handler = handlerText(lines, i)
    const gated =
      /\bconfirm\(/.test(handler) ||
      helpers.some((name) => new RegExp(`\\b${name}\\(`).test(handler))

    // The mutation itself — `clear.mutate`, `invitation.mutate` — rather than
    // the whole line, which carries styling that reflows under prettier.
    const call = MUTATION.exec(line)![1]!

    return [{ file: rel, call, gated }]
  })
}

/**
 * The consequential actions, named by the ruling itself (README:70-74), and
 * the asking each one must route through.
 *
 * Tenant resume is the one addition the ruling does not enumerate: the canvas
 * draws its beat in the drawer (MI:6478-6484), it has shipped there since
 * wave 2, and it is the pair of a suspend that IS enumerated — so both
 * surfaces ask before reopening the same portal through the same endpoint,
 * and both ask with the same words rather than two wordings of one reopening.
 * The health row is drawn reopening straight away (MI:5029-5030); that is the
 * divergence this sweep closes, on the side of asking.
 */
const BEATS: Array<{ action: string; file: string; asks: RegExp }> = [
  {
    action: "suspend tenant (drawer)",
    file: "src/modules/institutions/drawer/InstitutionDrawer.tsx",
    asks: /confirm\(\s*suspendConfirm\(/,
  },
  {
    action: "suspend tenant (estate health panel)",
    file: "src/modules/platform-ops-overview/components/OperationsPage.tsx",
    asks: /confirm\(\s*suspendConfirm\(/,
  },
  {
    action: "resume tenant (drawer)",
    file: "src/modules/institutions/drawer/InstitutionDrawer.tsx",
    asks: /confirm\(\s*resumeConfirm\(/,
  },
  {
    action: "resume tenant (estate health panel)",
    file: "src/modules/platform-ops-overview/components/OperationsPage.tsx",
    asks: /confirm\(\s*resumeConfirm\(/,
  },
  {
    action: "archive tenant",
    file: "src/modules/institutions/drawer/InstitutionDrawer.tsx",
    asks: /confirm\(\s*archiveConfirm\(/,
  },
  {
    action: "offboard tenant",
    file: "src/modules/institutions/drawer/InstitutionDrawer.tsx",
    asks: /confirm\(\s*offboardRequest\(/,
  },
  {
    action: "delete role",
    file: "src/modules/platform-team/components/RolesView.tsx",
    asks: /confirm\(\s*deleteRoleConfirm\(/,
  },
  {
    action: "delete report",
    file: "src/modules/platform-reports/components/ReportsPage.tsx",
    asks: /confirm\(\s*deleteReportConfirm\(/,
  },
  {
    action: "delete announcement",
    file: "src/modules/announcements/components/PlatformAnnouncementsShell.tsx",
    asks: /confirm\(\s*deleteConfirm\(/,
  },
  {
    action: "cancel a scheduled announcement",
    file: "src/modules/announcements/components/PlatformAnnouncementsShell.tsx",
    asks: /confirm\(\s*cancelConfirm\(/,
  },
  {
    action: "send-now a scheduled announcement",
    file: "src/modules/announcements/components/PlatformAnnouncementsShell.tsx",
    asks: /confirm\(\s*sendNowConfirm\(/,
  },
  {
    action: "acknowledge an anomaly",
    file: "src/modules/platform-ops-overview/components/OperationsPage.tsx",
    asks: /confirm\(\s*acknowledgeConfirm\(/,
  },
  {
    action: "bulk resolve",
    file: "src/modules/tickets/components/TicketQueueTable.tsx",
    asks: /confirm\(\s*resolveConfirm\(/,
  },
  {
    action: "change plan",
    file: "src/modules/billing/components/ChangePlanDialog.tsx",
    asks: /confirm\(\s*planChangeConfirm\(/,
  },
  {
    action: "cancel subscription",
    file: "src/modules/billing/components/SubscriptionsTable.tsx",
    asks: /confirm\(\s*cancelConfirm\(/,
  },
  {
    action: "close portal for maintenance",
    file: "src/modules/institutions/drawer/MaintenanceTab.tsx",
    asks: /confirm\(\s*closePortalConfirm\(/,
  },
  {
    // Its body — "Every session except this one ends immediately…"
    // (SettingsPage.tsx:620-625, drawn at MI:6481-6485) — was the one claim in
    // this sweep left open to verification, and it matches the mechanism it
    // describes. PlatformAccountSecurityService::signOutEverywhere
    // (app/Modules/Platform/Services/PlatformAccountSecurityService.php:1249-
    // 1267) runs revokeAllSessions($user, $keepRefreshToken) and then
    // reissueKept(...) inside one central-connection transaction: the calling
    // session is deliberately kept and re-paired, every other one ends. The
    // route is app/Http/Controllers/Api/Platform/PlatformSettingsController
    // .php:222-230, which passes the caller's own refresh token through.
    // Verified and closed — not an open question.
    action: "sign out everywhere",
    file: "src/modules/platform-settings/components/SettingsPage.tsx",
    asks: /confirm\(\s*signOutEverywhereConfirm\b/,
  },
]

/**
 * The mutations that deliberately take no beat, in source order per file,
 * each with the reason it takes none.
 *
 * Two reasons recur, and they are different reasons. The first is direction:
 * the action undoes rather than does — it ends an outage, hands work to
 * yourself, runs a report again — and re-doing it is one click away, so an
 * asking would be ceremony. The second is that the action is simply not one
 * the ruling calls consequential (README:70-74 enumerates them): the
 * operator's own account settings, and the dialogs whose own filled-in form
 * and primary button are already the beat.
 */
const NO_BEAT: Record<
  string,
  Array<{ call: string; control: string; why: string }>
> = {
  "src/modules/tickets/components/TicketQueueTable.tsx": [
    {
      call: "bulk.mutate",
      control: "Assign to me",
      why: "the harmless direction — it takes the selected tickets onto your own queue, and un-assigning is the next click",
    },
  ],
  "src/modules/platform-reports/components/ReportsPage.tsx": [
    {
      call: "rerun.mutate",
      control: "Re-run",
      why: "the harmless direction — a finished run is re-run into a new run; the original row and its file are untouched",
    },
    {
      call: "toggle.mutate",
      control: "Pause / Resume (schedule)",
      why: "not among the consequential actions the ruling enumerates: a schedule pauses and resumes with the same button, and nothing is produced or destroyed either way",
    },
  ],
  "src/modules/platform-team/components/RolesView.tsx": [
    {
      call: "create.mutate",
      control: "Create and open matrix",
      why: "the dialog is the beat — a named draft and a primary button, and the role it creates holds no permissions yet",
    },
    {
      call: "save.mutate",
      control: "Save changes (permission matrix)",
      why: "the matrix is the beat — the draft is edited box by box and saved deliberately, and saving it again is how it is undone",
    },
    {
      call: "update.mutate",
      control: "Remove {person} from {role}",
      why: "not among the consequential actions the ruling enumerates: role membership is edited in place and re-added from the same row",
    },
    {
      call: "update.mutate",
      control: "the role picked from the assign menu",
      why: "not among the consequential actions the ruling enumerates: role membership is edited in place and removed from the same row",
    },
    {
      call: "invitation.mutate",
      control: "Resend",
      why: "the harmless direction — it sends the same invitation again; nothing about the account changes",
    },
    {
      call: "invitation.mutate",
      control: "Revoke",
      why: "not among the consequential actions the ruling enumerates: an unaccepted invitation is re-sent from this same row, and no session or data is behind it",
    },
  ],
  "src/modules/platform-settings/components/SettingsPage.tsx": [
    {
      call: "change.mutate",
      control: "Change password",
      why: "the operator's own account, and the form is the beat — the current password is typed in to reach it",
    },
    {
      call: "begin.mutate",
      control: "Enrol now / Re-enrol device",
      why: "the operator's own account, and beginning an enrolment changes nothing until the code is verified",
    },
    {
      call: "confirm.mutate",
      control: "Verify & enrol",
      why: "the operator's own account, and the typed six-digit code is the beat",
    },
    {
      call: "endSession.mutate",
      control: "End session",
      why: "ends ONE session, not the estate of them — the sign-out-everywhere above it is the enumerated action and it asks",
    },
    {
      call: "setPref.mutate",
      control: "a notification preference toggle",
      why: "the operator's own account: a toggle that flips back",
    },
  ],
  "src/modules/institutions/drawer/MaintenanceTab.tsx": [
    {
      call: "clear.mutate",
      control: "Cancel window",
      why: "the harmless direction — it drops a window that has not closed the portal yet",
    },
    {
      call: "clear.mutate",
      control: "Reopen now",
      why: "the harmless direction, and drawn acting straight away (MI:7161-7163) — it ends an outage rather than starting one",
    },
    {
      call: "schedule.mutate",
      control: "Schedule window",
      why: "the form is the beat — a message and a start are typed in, the portal does not close until the window starts, and Cancel window sits beside it",
    },
  ],
}

describe("the shared confirm covers every consequential console action", () => {
  it.each(BEATS)("$action asks first", ({ file, asks }) => {
    expect(source(file)).toMatch(asks)
  })

  it("leaves no mutation unclassified", () => {
    const ungated = CONSOLE_MODULES.flatMap((rel) =>
      mutationSites(rel)
        .filter((site) => !site.gated)
        .map(({ file, call }) => ({ file, call }))
    )
    const written = CONSOLE_MODULES.flatMap((rel) =>
      (NO_BEAT[rel] ?? []).map(({ call }) => ({ file: rel, call }))
    )

    expect(ungated).toEqual(written)
  })

  it("reads a mutation in every file it claims to cover", () => {
    for (const rel of CONSOLE_MODULES) {
      expect(mutationSites(rel).length).toBeGreaterThan(0)
    }
  })

  it("writes down why each ungated mutation takes no beat", () => {
    for (const entries of Object.values(NO_BEAT)) {
      for (const { control, why } of entries) {
        expect(control.length).toBeGreaterThan(0)
        expect(why.length).toBeGreaterThan(0)
      }
    }
  })
})

/**
 * The words a `resumeConfirm` factory asks with, read out of the source.
 *
 * Two surfaces reopen a tenant and each writes the question out, so what has
 * to be pinned is that they write the SAME question. Reading the literals
 * rather than importing the factories keeps this suite node-only and keeps the
 * page's own module graph out of it.
 */
function resumeWords(rel: string): Record<string, string> {
  const text = source(rel)
  const at = text.indexOf("export function resumeConfirm(")

  expect(at, `${rel} exports resumeConfirm`).toBeGreaterThan(-1)

  const end = text.indexOf("\n}", at)
  const fn = text.slice(at, end === -1 ? text.length : end)

  return {
    title: /title: (`[^`]*`)/.exec(fn)![1]!,
    body: /body: ("[^"]*")/.exec(fn)![1]!,
    label: /label: ("[^"]*")/.exec(fn)![1]!,
  }
}

describe("the estate health panel asks before it reopens a portal", () => {
  const OPERATIONS =
    "src/modules/platform-ops-overview/components/OperationsPage.tsx"
  const DRAWER = "src/modules/institutions/drawer/InstitutionDrawer.tsx"

  it("asks with resumeConfirm before resuming", () => {
    expect(source(OPERATIONS)).toMatch(
      /const ok = await confirm\(resumeConfirm\(r\.name\)\)\s*\n\s*\n\s*if \(ok\) lifecycle\.mutate\(\{ id: r\.id, action: "resume" \}\)/
    )
  })

  it("asks in the drawer's own words, character for character", () => {
    expect(resumeWords(OPERATIONS)).toEqual(resumeWords(DRAWER))
  })

  it("keeps the drawer's component graph out of this route", () => {
    // Importing the beat from InstitutionDrawer.tsx was the first shape and it
    // is the wrong one: that file pulls its whole tab graph behind it, and
    // InfrastructureTab -> use-platform-settings -> backendAuth calls
    // apiClient.setRefreshHandler at module scope, which reds both of this
    // page's suites (OperationsPage.test.ts, OperationsPage.health-panel
    // .test.ts) at import time. The words are duplicated deliberately and the
    // assertion above holds them equal; NoteDialog and EscalateDialog, which
    // this page does import from the same folder, are leaves and stay.
    expect(source(OPERATIONS)).not.toMatch(
      /from "@\/modules\/institutions\/drawer\/InstitutionDrawer"/
    )
  })
})

describe("reopening a portal keeps its drawn absence of a beat", () => {
  const MAINTENANCE = "src/modules/institutions/drawer/MaintenanceTab.tsx"

  it("acts straight away, as drawn", () => {
    const text = source(MAINTENANCE)

    expect(text).toContain("Reopening takes no confirmation beat")
    expect(text).toContain("MI:7161-7163")
    expect(text).toMatch(/onClick=\{\(\) => clear\.mutate\(\)\}/)
  })
})

/**
 * B144 §G9 — "focus on Cancel", for the one request that asks for it.
 *
 * READ OFF THE SOURCE because `ConfirmProvider` is a provider plus a portal
 * and this suite has no DOM; `autoFocus` is a React attribute whose effect
 * only exists in a browser. What a source scan CAN hold is the half that
 * matters: which button carries it, and that the default did not move.
 *
 * THE DEFAULT NOT MOVING IS THE WHOLE RISK. This is the one dialog for the
 * entire console — announcements cancel, offboarding erase, suspend, the
 * storage quota — and `ConfirmProvider` states the contract out loud at the
 * affirmative button: "In every other confirm the affirmative button holds
 * focus, so Enter means 'do it'." Flipping that globally would silently
 * re-point Enter on every destructive dialog in the product, in the opposite
 * direction from the one §G9 asked for.
 */
describe("B144 §G9 — the opt-in Cancel focus", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-shared/ConfirmProvider.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

  it("gives both buttons a focus rule, and they are opposites", () => {
    expect(code).toContain("autoFocus={focusCancel && field === undefined}")
    expect(code).toContain("autoFocus={!focusCancel && field === undefined}")
  })

  it("defaults to the affirmative, so Enter still means do it", () => {
    /*
     * `focusCancel` is read as `=== true`, so an absent flag is false and
     * every request written before §G9 keeps the focus it had.
     */
    expect(code).toContain("const focusCancel = request?.focusCancel === true")
  })

  it("is asked for by exactly one request today", () => {
    const callers = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/platform-programmes/components/ProgrammesTab.tsx"
      ),
      "utf8"
    )

    expect(callers).toContain("focusCancel: true")

    /*
     * AND BY NOTHING ELSE. §G9 rules it for the delete-draft confirm; a
     * second caller adopting it is a decision, not a detail, and this is
     * where it gets noticed.
     */
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((entry) => {
        const full = path.join(dir, entry)

        if (statSync(full).isDirectory()) return walk(full)

        return (full.endsWith(".ts") || full.endsWith(".tsx")) &&
          !/\.test\.tsx?$/.test(full)
          ? [full]
          : []
      })

    const all = walk(path.join(process.cwd(), "src"))
      .filter((f) => readFileSync(f, "utf8").includes("focusCancel: true"))
      .map((f) => path.relative(process.cwd(), f))

    expect(all).toEqual([
      "src/modules/platform-programmes/components/ProgrammesTab.tsx",
    ])
  })
})
