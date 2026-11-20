import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Console dates are pinned day first on the Lagos clock, never the browser's
 * locale or zone (README bundle 63, ruling 8). The forms themselves live in
 * src/lib/datetime.ts and are tested there; this guards the other half — that
 * nothing the console renders formats a date any other way.
 *
 * "The console" is every file under src/app/(platform) and src/modules/
 * platform-*, and everything those import, followed through "@/…" and
 * relative imports — so the institution drawer, ticket queue, billing ledger
 * and announcements shell the console mounts from other modules are held to
 * it too, and so is anything the console starts importing later.
 *
 * A source scan cannot tell a Date's bare toLocaleString() from a number's,
 * so that one form is caught only where the line names a Date.
 */

const SRC = path.resolve(process.cwd(), "src")

/** What formats a date in the reader's locale or zone instead of Lagos's. */
const FORBIDDEN: Array<[string, RegExp]> = [
  ["toLocaleDateString", /\.toLocaleDateString\(/],
  ["toLocaleTimeString", /\.toLocaleTimeString\(/],
  ["toDateString", /\.toDateString\(/],
  ["Intl.DateTimeFormat", /Intl\.DateTimeFormat/],
  ["toLocaleString with a locale", /\.toLocaleString\(\s*(undefined|["'])/],
  ["a Date's toLocaleString", /\bDate\b[^\n;]*\.toLocaleString\(/],
  [
    "a local-zone Date getter",
    /\.get(Date|Day|Month|FullYear|Hours|Minutes|Seconds)\(\)/,
  ],
  ["a date library", /from ["'](date-fns|dayjs|moment)["'/]/],
  ["the UTC day as today", /\.toISOString\(\)\.slice\(0,\s*10\)/],
]

/**
 * Machine formats, not display — each line exactly as it stands, with why it
 * may stay.
 */
const ALLOWED: Array<{ file: string; line: string; why: string }> = [
  {
    file: "src/modules/platform-ops-overview/components/OperationsPage.tsx",
    line: "link.download = `tenant-health-${new Date().toISOString().slice(0, 10)}.csv`",
    why: "the tenant-health export's file name, not a date the page shows",
  },
  {
    file: "src/lib/datetime.ts",
    line: 'const parts = new Intl.DateTimeFormat("en-GB", {',
    why:
      "clockInZone: BOTH arguments this rule exists to catch are passed " +
      'explicitly — the locale is the literal "en-GB" and the zone is the ' +
      "session's own `timeZone`, never the reader's. The rule forbids " +
      "Intl.DateTimeFormat because it DEFAULTS to the browser's locale and " +
      "zone; this call defaults to neither. It renders the drawn broadcast " +
      'heading "STARTS 10:00 WAT", which has to be the wall clock where the ' +
      "university is: a student on a phone abroad must not be told the " +
      "lecture starts at their own ten o'clock.",
  },
  {
    file: "src/modules/platform-gateway/drawn.ts",
    line: 'const rate = (bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })',
    why:
      "gatewayFeeTerms: a RATE, not a date — 150 basis points rendered as " +
      '"1.5". The locale is passed for the same reason datetime.ts passes ' +
      "one: to stop the reader's own locale deciding. Omitting it is the " +
      "actual bug this rule is shaped against, because a console read in " +
      'de-DE would then render the ruled copy as "1,5%". B185 ask 5 ' +
      "requires the pair be formatted at render rather than stored as a " +
      "string, so there is no date-free form of this to reach for.",
  },
  {
    file: "src/modules/platform-gateway/drawn.ts",
    line: 'const cap = Math.round(capMinor / 100).toLocaleString("en-NG")',
    why:
      'gatewayFeeTerms: the CAP in naira, 200000 kobo rendered as "2,000" ' +
      "with its thousands separator. Same reasoning as the rate above, and " +
      "the separator is the visible half: without an explicit locale a " +
      'de-DE reader is shown "₦2.000", which is two naira. The sibling ' +
      "legacyNote:890 formats a payment count the same way and is NOT " +
      "listed here only because prettier split that call across lines, " +
      "where this line-based scan cannot see it — an accident of layout, " +
      "not a second rule.",
  },
]

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)

    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full)
  }

  return out
}

function resolveImport(spec: string, from: string): string | null {
  let base: string

  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2))
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec)
  else return null

  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const candidate = base + ext

    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }

  return null
}

/** Every source file the console is made of. */
function consoleFiles(): string[] {
  const entries = [
    ...walk(path.join(SRC, "app", "(platform)")),
    ...readdirSync(path.join(SRC, "modules"))
      .filter((name) => name.startsWith("platform-"))
      .flatMap((name) => walk(path.join(SRC, "modules", name))),
  ]
  const seen = new Set<string>()
  const queue = [...entries]

  while (queue.length > 0) {
    const file = queue.pop()!

    if (seen.has(file) || !/\.tsx?$/.test(file)) continue

    seen.add(file)

    const source = readFileSync(file, "utf8")

    for (const match of source.matchAll(
      /(?:from|import)\s*\(?\s*["']([^"']+)["']/g
    )) {
      const target = resolveImport(match[1]!, file)

      if (target !== null) queue.push(target)
    }
  }

  return [...seen].sort()
}

type Finding = { file: string; line: number; text: string; rule: string }

/**
 * A file's source with its comments blanked, LINE COUNT PRESERVED.
 *
 * This rule is about what the console RENDERS, and a comment renders nothing.
 * Every console fix for it is explained in a comment that quotes the form it
 * replaced — "a fixed +1 hour is Lagos today, and `.toISOString().slice(0,
 * 10)` is the form this rule catches" — so prose ABOUT a forbidden call read
 * as the call itself, and the only way to document a fix was to stop quoting
 * what was fixed. The institution drawer's two sibling guards
 * (`focus-ring.test.ts`, `apostrophe-sweep.test.ts`) already strip for exactly
 * this reason.
 *
 * Blanked rather than removed so a finding still names the line a reader can
 * open.
 */
function code(source: string): string[] {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
    .split("\n")
}

function findings(files: string[]): Finding[] {
  const out: Finding[] = []

  for (const file of files) {
    const rel = path.relative(process.cwd(), file)
    const lines = code(readFileSync(file, "utf8"))

    lines.forEach((text, i) => {
      for (const [rule, pattern] of FORBIDDEN) {
        if (pattern.test(text)) {
          out.push({ file: rel, line: i + 1, text: text.trim(), rule })
        }
      }
    })
  }

  return out
}

/**
 * The state a console datetime-local picker is bound to — `value={name}` on
 * the input — for every picker in a file.
 */
function pickerStates(source: string): string[] {
  const names: string[] = []

  for (const match of source.matchAll(/type="datetime-local"/g)) {
    const rest = source.slice(match.index, match.index + 200)
    const bound = /value=\{(\w+)\}/.exec(rest)

    if (bound !== null) names.push(bound[1]!)
  }

  return names
}

/**
 * Whether this file reads the picker on the Lagos clock — either where the
 * state is, `instantFromDatetimeLocalWat(scheduledFor)`, or one hand-off
 * later, `instantFromDatetimeLocalWat(form.scheduledFor)`, where a payload
 * builder in this same file is what the submit calls. The hand-off is still
 * this file's own code, and the reading is still the only way the typed value
 * leaves it; what the rule is against is a value that reaches the API without
 * ever being read on that clock.
 */
function readsOnTheWatClock(source: string, name: string): boolean {
  return new RegExp(
    `instantFromDatetimeLocalWat\\(\\s*(?:\\w+\\.)?${name}\\b`
  ).test(source)
}

/**
 * Where a picker's typed value may appear: its own state, its input, a check
 * for empty, the WAT reading, and — when this file reads it through a payload
 * builder of its own — the shorthand that hands it to that builder. Anything
 * else — `new Date(value)`, the value sent as-is — reads it in the browser's
 * or the server's zone.
 */
function strayPickerUses(source: string, name: string): string[] {
  const handedToABuilder = new RegExp(
    `instantFromDatetimeLocalWat\\(\\s*\\w+\\.${name}\\b`
  ).test(source)
  const allowed = [
    `const [${name},`,
    `value={${name}}`,
    `${name} === ""`,
    `${name} !== ""`,
    `instantFromDatetimeLocalWat(${name})`,
    ...(handedToABuilder ? [`${name},`, `${name}: string`] : []),
  ]
  const out: string[] = []

  source.split("\n").forEach((text, i) => {
    for (const m of text.matchAll(new RegExp(`\\b${name}\\b`, "g"))) {
      const at = m.index
      const before = text.slice(0, at)
      const after = text.slice(at + name.length)

      // Another object's field of the same name — `window.startsAt` — or a
      // payload key, `startsAt: …`, whose value is checked on its own.
      if (before.endsWith(".") || /^\??:/.test(after)) continue

      if (
        !allowed.some((form) => {
          const offset = form.indexOf(name)
          const start = at - offset

          return start >= 0 && text.startsWith(form, start)
        })
      ) {
        out.push(`${i + 1}: ${text.trim()}`)
      }
    }
  })

  return out
}

describe("console dates", () => {
  const files = consoleFiles()
  const rel = files.map((f) => path.relative(process.cwd(), f))

  it("follows the console's imports into the modules it mounts", () => {
    for (const expected of [
      "src/app/(platform)/platform/layout.tsx",
      "src/modules/institutions/drawer/OffboardingTracker.tsx",
      "src/modules/tickets/components/TicketDrawer.tsx",
      "src/modules/billing/components/BillingLedger.tsx",
      "src/modules/announcements/components/PlatformAnnouncementsShell.tsx",
      "src/modules/platform-tasks/components/TasksPage.tsx",
    ]) {
      expect(rel).toContain(expected)
    }
  })

  it("formats no date in the browser's locale or zone", () => {
    const found = findings(files)
    const unexpected = found.filter(
      (f) => !ALLOWED.some((a) => a.file === f.file && a.line === f.text)
    )

    expect(
      unexpected.map((f) => `${f.file}:${f.line} ${f.rule} — ${f.text}`)
    ).toEqual([])
  })

  it("allows only machine formats that are still there", () => {
    const found = findings(files)

    for (const allowed of ALLOWED) {
      expect(
        found.some((f) => f.file === allowed.file && f.text === allowed.line),
        `${allowed.file}: ${allowed.line} (${allowed.why})`
      ).toBe(true)
    }
  })

  it("reads every datetime-local picker on the WAT clock", () => {
    // Bundle 63 ruling 8: the console shows a saved time on the Lagos clock,
    // so what an operator types is that clock too. Read in the browser's
    // zone, 02:00 typed in Tokyo was shown back as 18:00 the day before.
    const pickers = files
      .map((file) => ({
        file: path.relative(process.cwd(), file),
        source: readFileSync(file, "utf8"),
      }))
      .filter((f) => f.source.includes('type="datetime-local"'))

    expect(pickers.map((p) => p.file)).toEqual([
      "src/modules/institutions/drawer/MaintenanceTab.tsx",
      "src/modules/platform-controls/components/MaintenancePanel.tsx",
      "src/modules/platform-ops-overview/components/LogUpgradeDialog.tsx",
    ])

    for (const { file, source } of pickers) {
      const names = pickerStates(source)

      expect(names.length, file).toBeGreaterThan(0)

      for (const name of names) {
        expect(readsOnTheWatClock(source, name), `${file}: ${name}`).toBe(true)
        expect(strayPickerUses(source, name), `${file}: ${name}`).toEqual([])
      }
    }
  })

  it("schedules an announcement on the WAT clock", () => {
    // The composer had a datetime-local expiry picker, which is why this used
    // to check it seeded from datetimeLocalWat. The canvas draws no expiry —
    // it draws a day on a calendar and a WAT time chip — so what has to be on
    // the Lagos clock now is the instant those two name.
    const source = readFileSync(
      path.join(
        SRC,
        "modules/announcements/components/AnnouncementComposer.tsx"
      ),
      "utf8"
    )

    expect(source).toContain("instantWat(state.date, state.time)")
    expect(source).not.toContain('type="datetime-local"')
    expect(source).not.toContain(".slice(0, 16)")
  })

  it("seeds the report period from Lagos's today", () => {
    const source = readFileSync(
      path.join(SRC, "modules/platform-reports/components/NewReportDialog.tsx"),
      "utf8"
    )

    expect(source).toContain("todayWat(now)")
  })
})
