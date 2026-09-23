import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The focus ring, across the rest of the console — and the product-wide count.
 *
 * "Focus: 2px accent outline, 2px offset — the product-wide rule; buttons are
 * real buttons to a keyboard." (bundle 65 ruling #8, handoff README:1418-1419.)
 *
 * Five slices carry that ruling. Four of them own a shell and prove it over
 * their own root class:
 *
 *   src/modules/institutions/components/focus-ring.test.ts  `.qhub-console`
 *   src/modules/institutions/drawer/focus-ring.test.ts      the drawer
 *   src/modules/learn/components/focus-ring.test.ts         `.qhub-learn`
 *   src/modules/portal/components/focus-ring.test.ts        `.qhub-portal`
 *
 * This is the fifth. It holds the console's remaining modules — billing,
 * tickets, announcements, team, media, reports, ops, tasks, settings and the
 * two screens under src/app/(platform) — and, because it runs last, the
 * assertion none of the other four could make: that the defeat is gone from
 * the whole product rather than from four trees out of five.
 *
 * WHY A COUNT AT ALL. An inline `outline` beats a stylesheet outright — not by
 * specificity, by cascade origin, on the property it sets. So a sheet that
 * carries the ruled declaration and a component that carries `outline: "none"`
 * is a control with NO focus state, and the sheet says nothing about it. Every
 * one of the thirty sites this slice deleted — and the three the fix pass
 * closed in three other slices' files — sat on a real `<input>`, `<select>` or
 * `<textarea>`; none was decoration. That is why there is no exception list
 * below at all: the non-focusable category turned out to be empty here, as it
 * was in the drawer, the student app and the portal, and the three ownership
 * carve-outs the build pass had to cut are closed rather than excluded. The
 * sweep reads every source in both trees, and the count is a flat zero.
 *
 * This suite runs in node with no React plugin behind it (vitest.config.ts
 * says why): the sheets and the sources are read as text, which is what makes
 * it a test of the shipped files rather than a copy of them that can drift.
 */

/* --------------------------------------------------------------- the scan */

const ROOT = process.cwd()

/** The three roots the ring is written to, and the sheet that writes it. */
const SHEETS: [string, string][] = [
  ["qhub-console", "src/modules/institutions/components/platform-tokens.css"],
  ["qhub-learn", "src/modules/learn/components/learn-tokens.css"],
  ["qhub-portal", "src/modules/portal/components/portal-tokens.css"],
]

/**
 * The three files that carried the last inline defeats in the product.
 *
 * Each is a real form control — NOT a non-focusable exception, of which this
 * product has none — and each was created inside wave 5 by a slice that is not
 * a dependency of this one: the shared INPUT object behind NewTaskDialog's four
 * fields (W5-B70-FE-DIALOG), the shared FIELD object in the assign modal
 * (W5-LECT-ASSIGN) and the per-group fee amount field (W5-B68-FE). The build
 * pass named them and their owners rather than editing another slice's file;
 * the fix pass closed all three on the orchestrator's routing, which is what
 * takes the count to a true zero.
 *
 * They are listed here only so the closure is legible: a defeat coming back in
 * one of them already fails the sweep, and these assertions make it fail with a
 * name attached. Nothing is excluded from the sweep — there is no allow-list
 * left in this file, and so no cap that a correct fix could fall foul of.
 */
const WAS_CARVED_OUT = [
  "src/modules/platform-tasks/components/NewTaskDialog.tsx",
  "src/modules/portal/components/AssignLecturer.tsx",
  "src/modules/portal/components/FeeSchedule.tsx",
]

/**
 * Every source under the two trees the ruling covers.
 *
 * Read off the directories rather than listed, so a file added later is
 * covered without anyone remembering to add it here — which is the failure
 * mode a hand-written list has, and how a defeat like this one grows back
 * after it has been swept once.
 */
function sources(dir: string): string[] {
  const found: string[] = []

  for (const entry of readdirSync(path.join(ROOT, dir))) {
    const child = `${dir}/${entry}`

    if (statSync(path.join(ROOT, child)).isDirectory()) {
      found.push(...sources(child))
    } else if (/\.tsx?$/.test(entry) && !entry.includes(".test.")) {
      found.push(child)
    }
  }

  return found
}

const ALL = [...sources("src/modules"), ...sources("src/app")]

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8")
}

/**
 * A source with its comments removed.
 *
 * Every deletion this slice made is explained in a comment that quotes the
 * thing it deleted, so prose about a defeat would otherwise read as the
 * defeat — in the sheets as much as in the components.
 */
function code(relative: string): string {
  return read(relative)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

/** An inline `outline` in a style object: the property, followed by a value. */
const INLINE_OUTLINE = /outline:\s*["'`]/g

/** The ruled rule for one root class, taken apart. */
function ringRule(
  sheet: string,
  root: string
): { selectors: string[]; body: string } | null {
  const match = sheet.match(
    new RegExp(
      `\\.${root}\\s+:is\\(([\\s\\S]*?)\\):focus-visible\\s*\\{([\\s\\S]*?)\\}`
    )
  )

  if (!match) return null

  return {
    selectors: match[1]
      .split(",")
      .map((one) => one.trim())
      .filter(Boolean),
    body: match[2],
  }
}

/* ------------------------------------------- the ruling, in all three sheets */

describe("the ruled declaration, scoped to each shell's own root class", () => {
  it.each(SHEETS)(
    "%s carries it, at the offset the ruling names",
    (root, sheet) => {
      const rule = ringRule(code(sheet), root)

      expect(rule).not.toBeNull()
      expect(rule?.body).toContain("outline: 2px solid var(--accent);")
      expect(rule?.body).toContain("outline-offset: 2px;")
    }
  )

  it.each(SHEETS)(
    "%s reaches every focusable the ruling covers",
    (root, sheet) => {
      // One shape across the three shells, tag for tag. A product-wide rule that
      // reaches buttons on one surface and not on another is not one rule.
      expect(ringRule(code(sheet), root)?.selectors).toEqual([
        "button",
        "a",
        '[role="button"]',
        '[role="switch"]',
        "input",
        "select",
        "textarea",
        "[tabindex]",
      ])
    }
  )

  it.each(SHEETS)("%s takes its colour from the token", (root, sheet) => {
    // --accent differs between light and dark in all three sheets. A hex
    // written into the rule would be one of them, and invisible on the other
    // theme's ground.
    expect(ringRule(code(sheet), root)?.body).not.toMatch(/#[0-9a-f]{3,8}/i)
  })

  it("writes the same declaration in all three, not three near-misses", () => {
    const bodies = SHEETS.map(([root, sheet]) =>
      (ringRule(code(sheet), root)?.body ?? "").replace(/\s+/g, " ").trim()
    )

    expect(bodies).toHaveLength(3)
    expect(new Set(bodies).size).toBe(1)
  })
})

/* ------------------------------------------------ the product-wide assertion */

describe("nothing inline defeats the ring, anywhere in the product", () => {
  it("reads both trees, not a list someone maintains", () => {
    // Guards the guard: a walk that silently matched nothing would make every
    // assertion below vacuously true.
    expect(ALL.length).toBeGreaterThan(200)
    expect(ALL).toContain("src/modules/platform-team/components/RolesView.tsx")
    expect(ALL).toContain("src/app/(platform)/platform/signin/page.tsx")
    expect(ALL).toContain("src/modules/learn/components/LearnShell.tsx")
  })

  it.each(ALL)("%s sets no inline outline", (file) => {
    expect(code(file)).not.toMatch(INLINE_OUTLINE)
  })

  it("leaves none of them across src/modules and src/app, counted", () => {
    const total = ALL.reduce(
      (count, file) => count + (code(file).match(INLINE_OUTLINE) ?? []).length,
      0
    )

    // Thirty sites over twenty-three files deleted here, plus the three in
    // other slices' files that the fix pass closed. The four slices this one
    // waits on cleared their own trees first — fifteen in the institution
    // drawer, nine in the student app, twenty-five in the portal, three in the
    // console shell. Flat zero over every source in both trees, not a ceiling
    // and not a zero outside an allow-list: one of them back is a control with
    // no focus state at all, whatever the sheet says.
    expect(total).toBe(0)
  })
})

/* ------------------------------------------------------ the last three, closed */

describe("the three files the build pass carved out are closed, not excluded", () => {
  it.each(WAS_CARVED_OUT)("%s is inside the sweep and clean", (file) => {
    // A carve-out naming a file nobody ships any more would quietly widen the
    // hole it was cut for; these are named to prove the opposite — that they
    // are read by the sweep above and carry nothing.
    expect(existsSync(path.join(ROOT, file))).toBe(true)
    expect(ALL).toContain(file)
    expect(code(file)).not.toMatch(INLINE_OUTLINE)
  })

  it("counts them in, so the product-wide zero is a true zero", () => {
    // The build pass excluded these three and capped each at the one defeat it
    // then had. That cap pinned the defect in place: it failed at zero as well
    // as at two, so the correct follow-on — deleting the line — would have
    // reddened this suite and punished the fix. Both are gone: the three lines
    // and the cap. Every one of the three sat on an <input>, two of them
    // reached through a shared style object, so none was a non-focusable
    // exception; there is no decoration in this product to except.
    const inThree = WAS_CARVED_OUT.reduce(
      (count, file) => count + (code(file).match(INLINE_OUTLINE) ?? []).length,
      0
    )

    expect(WAS_CARVED_OUT.every((file) => ALL.includes(file))).toBe(true)
    expect(inThree).toBe(0)
  })
})

/* ---------------------------------- the two screens the console signs in from */

const SHELL = "src/modules/institutions/components/PlatformShell.tsx"

/**
 * The console's sign-in and set-password screens are not components of the
 * console — they render before there is a session — but they are not outside
 * its root class either: the platform layout wraps every route in PlatformShell
 * and the shell's unauthenticated branch renders `.qhub-console` itself.
 *
 * That premise is what makes the four deletions under src/app/(platform) a
 * ring rather than the browser's default. The student app's twin case went the
 * other way (StudentSignIn renders its own root and needed an opt-in class), so
 * it is asserted here rather than assumed.
 */
describe("the console's pre-session screens are inside the scope", () => {
  it("routes both of them through the shell", () => {
    expect(code("src/app/(platform)/platform/layout.tsx")).toContain(
      "<PlatformShell>{children}</PlatformShell>"
    )
    expect(code(SHELL)).toContain(
      'const UNAUTHENTICATED_PATHS = [SIGNIN_PATH, "/platform/set-password"]'
    )
    expect(code(SHELL)).toContain('const SIGNIN_PATH = "/platform/signin"')
  })

  it("gives that branch the root class the rule is written to", () => {
    const shell = code(SHELL)
    const branch = shell.slice(shell.indexOf("if (isUnauthenticatedRoute)"))

    expect(branch).toContain('className="qhub-console qhub-zoomed"')
  })

  it.each([
    "src/app/(platform)/platform/signin/page.tsx",
    "src/app/(platform)/platform/signin/FirstSignInCard.tsx",
    "src/app/(platform)/platform/set-password/page.tsx",
    "src/app/(platform)/platform/set-password/PlatformEnrolment.tsx",
  ])("%s draws no root class of its own to escape it", (file) => {
    // The student app's sign-in does exactly this — renders its own
    // `data-theme` root outside `.qhub-learn` — and that is why it needed an
    // unscoped opt-in class. These four do not, so the scoped rule reaches
    // them and no opt-in class is invented here.
    expect(code(file)).not.toMatch(/qhub-(learn|portal)/)
    expect(code(file)).not.toMatch(/data-theme=/)
  })
})

/* ------------------------------------------- the room a clip has to leave it */

/**
 * How far outside a control's border box the ruled ring reaches: its offset
 * plus its own width. Read off the sheet so this cannot drift from the rule.
 */
function ringReach(root: string, sheet: string): number {
  const rule = ringRule(code(sheet), root)
  const width = Number(/outline:\s*(\d+)px/.exec(rule?.body ?? "")?.[1])
  const offset = Number(/outline-offset:\s*(\d+)px/.exec(rule?.body ?? "")?.[1])

  return width + offset
}

/**
 * `overflow: hidden` and `overflow: auto` both clip at the PADDING box, so a
 * control flush against one loses the ring the sheet paints outside its border
 * box. The drawer slice found one such case (a full-bleed list row) and the
 * portal slice found one (a sliding reveal wrapper); both had to be given room.
 *
 * This slice's thirty controls are all fields inside a clipping dialog body or
 * a clipping card, and every one of those clips is padded far past the reach —
 * so there was nothing to fix, which is a claim worth pinning rather than
 * asserting in a report. The narrowest of them is the tightest margin the ring
 * has anywhere in this slice's edit set.
 */
describe("every clip that hosts one of these fields already leaves room", () => {
  const reach = ringReach("qhub-console", SHEETS[0][1])

  it("reaches 4px, which is what a clip box has to leave it", () => {
    expect(reach).toBe(4)
  })

  it.each([
    // dialog bodies: the `overflow: auto` panel every field sits in
    ["src/modules/announcements/components/AnnouncementComposer.tsx", 26],
    ["src/modules/platform-ops-overview/components/LogIncidentDialog.tsx", 24],
    ["src/modules/platform-ops-overview/components/LogUpgradeDialog.tsx", 24],
    ["src/modules/platform-reports/components/NewReportDialog.tsx", 26],
    ["src/modules/platform-team/components/InviteUserDialog.tsx", 26],
    ["src/modules/tickets/components/LogTicketDialog.tsx", 26],
    ["src/modules/platform-media/components/UploadMediaDialog.tsx", 24],
  ])("%s pads its scrolling dialog body to %ipx", (file, padding) => {
    const source = code(file)
    const at = source.search(/overflow(Y)?: "auto",/)

    expect(at).toBeGreaterThan(-1)

    // The padding declared in the same style object as the clip.
    const object = source.slice(at, source.indexOf("}", at))

    expect(object).toContain(`padding: ${padding},`)
    expect(padding).toBeGreaterThanOrEqual(reach)
  })

  it.each([
    ["src/modules/billing/components/BillingLedger.tsx", "16px 24px 0"],
    ["src/modules/platform-reports/components/ReportsPage.tsx", "16px 24px 0"],
    [
      "src/modules/platform-team/components/PlatformAuditPanel.tsx",
      "16px 24px 0",
    ],
    ["src/modules/platform-team/components/RolesView.tsx", "18px 22px 0"],
  ])(
    "%s insets its search row to %s inside a clipping card",
    (file, padding) => {
      const source = code(file)

      // The card clips (`overflow: "hidden"`, drawn on the canvas), and the row
      // the borderless search box sits in is inset well past the ring's reach —
      // so deleting the field's `outline` hands it a ring the card cannot cut.
      expect(source).toContain('overflow: "hidden",')
      expect(source).toContain(`padding: "${padding}",`)

      const inline = Number(/\d+px (\d+)px/.exec(padding)?.[1])

      expect(inline).toBeGreaterThanOrEqual(reach)
    }
  )

  it("leaves no borderless search box inside an unpadded clip", () => {
    // The seven borderless fields this slice touched are drawn as part of the
    // bordered box around them, so the ring is their ONLY focus paint and a
    // clip on that box would take all of it. None of those boxes clips.
    for (const file of [
      "src/modules/billing/components/BillingLedger.tsx",
      "src/modules/billing/components/RaiseInvoiceDialog.tsx",
      "src/modules/platform-reports/components/ReportsPage.tsx",
      "src/modules/platform-team/components/PlatformAuditPanel.tsx",
      "src/modules/platform-team/components/RolesView.tsx",
      "src/modules/tickets/components/AssignTicketDialog.tsx",
    ]) {
      const source = code(file)

      for (const hit of source.matchAll(/border: "none",/g)) {
        const object = source.slice(
          source.lastIndexOf("{", hit.index ?? 0),
          source.indexOf("}", hit.index ?? 0)
        )

        expect(object).not.toContain('overflow: "hidden"')
      }
    }
  })
})
