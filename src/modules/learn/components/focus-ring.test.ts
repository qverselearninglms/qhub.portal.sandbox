import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The focus ring in the student app's shell.
 *
 * "Focus: 2px accent outline, 2px offset — the product-wide rule; buttons are
 * real buttons to a keyboard." (bundle 65 ruling #8, handoff README:1418-1419.)
 *
 * The console's twin of this suite lives at
 * src/modules/institutions/components/focus-ring.test.ts and proves the same
 * ruling over `.qhub-console`. Two things have to hold for the ruling to be
 * true of a surface, and they fail independently:
 *
 *   1. the sheet carries the declaration, scoped to the shell's root class;
 *   2. nothing inline defeats it — an inline `outline` beats a stylesheet
 *      outright, so a single `outline: "none"` left behind is a control with
 *      no focus state at all, no matter what the sheet says.
 *
 * The student app adds a third, which the console does not have: two of its
 * screens are NOT inside the root class. StudentSignIn and
 * StudentForgotPassword each render their own `data-theme="light"` root rather
 * than LearnShell's `.qhub-learn` (LearnShell.tsx:174), so the scoped rule
 * cannot reach them and they take the ring by an opt-in class instead. That
 * class is only worth anything if every control on those two screens carries
 * it, so it is counted here rather than trusted.
 *
 * This suite runs in node with no React plugin behind it (vitest.config.ts
 * says why): the sheet and the sources are read as text, which is what makes
 * it a test of the shipped files rather than a copy of them that can drift.
 */

const TOKENS = "src/modules/learn/components/learn-tokens.css"
const SHELL = "src/modules/learn/components/LearnShell.tsx"
const SIGN_IN = "src/modules/learn/components/StudentSignIn.tsx"
const FORGOT = "src/modules/learn/components/StudentForgotPassword.tsx"

/** The two screens that render outside `.qhub-learn`. */
const OUTSIDE_THE_ROOT = [SIGN_IN, FORGOT]

/**
 * Every file under the student app that can carry an inline defeat.
 *
 * Read off the directory rather than listed, so a file added later is covered
 * without anyone remembering to add it here — which is the failure mode a
 * hand-written list has.
 */
const INLINE_STYLED = readdirDeep("src/modules/learn").filter(
  (file) => file.endsWith(".tsx") || file.endsWith(".ts")
)

function readdirDeep(relative: string): string[] {
  return readdirSync(path.resolve(process.cwd(), relative), {
    withFileTypes: true,
  }).flatMap((entry) => {
    const child = `${relative}/${entry.name}`

    if (entry.isDirectory()) return readdirDeep(child)

    return entry.name.includes(".test.") ? [] : [child]
  })
}

function read(relative: string): string {
  return readFileSync(path.resolve(process.cwd(), relative), "utf8")
}

/**
 * The same source with its comments removed.
 *
 * Every deletion this slice made is explained in a comment that quotes the
 * thing it deleted, so prose about a defeat would otherwise read as the
 * defeat — in the sheet as much as in the components.
 */
function code(relative: string): string {
  return read(relative)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

/** The ruled rule, taken apart: its selector list and its declarations. */
function ringRule(sheet: string): { selectors: string[]; body: string } | null {
  const match = sheet.match(
    /\.qhub-learn\s+:is\(([\s\S]*?)\):focus-visible\s*\{([\s\S]*?)\}/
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

describe("the ruled ring, in the student app's own sheet", () => {
  const rule = ringRule(code(TOKENS))

  it("is the declaration the ruling names, at the offset it names", () => {
    expect(rule).not.toBeNull()
    expect(rule?.body).toContain("outline: 2px solid var(--accent);")
    expect(rule?.body).toContain("outline-offset: 2px;")
  })

  it("reaches every focusable the ruling covers", () => {
    expect(rule?.selectors).toEqual([
      "button",
      "a",
      '[role="button"]',
      '[role="switch"]',
      "input",
      "select",
      "textarea",
      "[tabindex]",
    ])
  })

  it("takes its colour from the token, so both themes get a ring", () => {
    // --accent is #1d5fbf in light and #5897f2 in dark (learn-tokens.css:42,
    // :84). A hex written here would be one of them, and invisible on the
    // other theme's ground.
    expect(rule?.body).not.toMatch(/#[0-9a-f]{3,8}/i)
  })

  it("is scoped, so it cannot repaint the other two shells", () => {
    const sheet = code(TOKENS)

    // Every `:focus-visible` in this sheet sits behind either the root class
    // or the opt-in class — never on a bare tag, which would land the ring on
    // the console and the institution portal too.
    for (const index of [...sheet.matchAll(/:focus-visible/g)].map(
      (hit) => hit.index ?? 0
    )) {
      expect(sheet.slice(0, index)).toMatch(
        /(\.qhub-learn[^{}]*|\.learn-focus-ring)$/
      )
    }
  })

  it("is written against the class the shell actually renders", () => {
    // The scope is only real if the root carries it; a renamed root class
    // would leave this rule matching nothing at all.
    expect(code(SHELL)).toContain('className="qhub-learn"')
  })
})

describe("nothing inline defeats the ring, anywhere in the student app", () => {
  it("reads every source in the module, not a list someone maintains", () => {
    // Guards the guard: a glob that silently matched nothing would make every
    // assertion below vacuously true.
    expect(INLINE_STYLED.length).toBeGreaterThan(10)
    expect(INLINE_STYLED).toContain(SIGN_IN)
    expect(INLINE_STYLED).toContain("src/modules/learn/components/Messages.tsx")
  })

  it.each(INLINE_STYLED)("%s sets no inline outline", (file) => {
    expect(code(file)).not.toMatch(/outline:\s*"/)
  })

  it("leaves none of them across the module", () => {
    const total = INLINE_STYLED.reduce(
      (count, file) => count + (code(file).match(/outline:\s*"/g) ?? []).length,
      0
    )

    // Nine shipped, on nine real form controls — two in QuizRunner, two in
    // Discussions, two in Messages, one each in MediaLibrary, StudentSignIn
    // and StudentForgotPassword. None sat on non-focusable decoration, so
    // there is no exception to carve out and the count is flat zero.
    expect(total).toBe(0)
  })
})

/** Opening tags for the things a keyboard can land on. */
const FOCUSABLE = /<(?:input|button|select|textarea|a)[\s>]/g

describe("the two screens outside the root class still get the ring", () => {
  it("has an opt-in rule for them at all", () => {
    expect(code(TOKENS)).toMatch(
      /\.learn-focus-ring:focus-visible\s*\{[\s\S]*?outline:\s*2px solid[\s\S]*?outline-offset:\s*2px;[\s\S]*?\}/
    )
  })

  it("gives that rule a colour that survives outside the token scope", () => {
    const optIn = code(TOKENS).match(
      /\.learn-focus-ring:focus-visible\s*\{([\s\S]*?)\}/
    )

    expect(optIn?.[1]).toContain("outline: 2px solid #1d5fbf;")
    expect(optIn?.[1]).toContain("outline-offset: 2px;")

    // The colour must be the literal, never the token. `--accent` is NOT
    // undefined out here: globals.css defines it at `:root` as a near-white
    // shadcn token and the root layout imports that sheet, so it inherits
    // into both of these roots. A var() here — even with a fallback, which
    // fires only when the property is undefined — would ring a #FFFFFF card
    // at 1.13:1, under the 3.0:1 a non-text indicator needs.
    expect(optIn?.[1]).not.toContain("var(--accent")

    // The premise above, pinned: if globals.css ever stops defining --accent
    // at :root, this rule could go back to the token and this test should be
    // the thing that says so.
    expect(read("src/app/globals.css")).toMatch(/:root\s*\{[^}]*--accent:/)
    expect(read("src/app/layout.tsx")).toContain('import "./globals.css"')
  })

  it.each(OUTSIDE_THE_ROOT)("%s is genuinely outside the root", (file) => {
    // If either screen ever moves inside `.qhub-learn`, the scoped rule covers
    // it and this whole opt-in arrangement is dead weight — so the premise is
    // asserted rather than assumed.
    //
    // The one permitted appearance is a token scope wrapped around something
    // with no controls in it: the ended-session banner is drawn in this app's
    // tokens (bundle 46 §"Bundle 71") and these two roots define none, so it
    // brings the scope with it. Its subtree holds no focusable control, so the
    // count below is what the premise actually rests on — nothing that can take
    // focus is inside the class. Any OTHER use of it here is the screen moving
    // into the scope, which is the thing this asserts against.
    //
    // The scope must also be PINNED light where it appears: `.dark .qhub-learn`
    // is an ancestor selector and next-themes puts `.dark` on <html> for every
    // dark-OS device, so an unmarked scope paints a charcoal banner over a card
    // that is fixed light.
    const source = code(file)
    const scopes = source.match(/className="qhub-learn"/g) ?? []
    const banners =
      source.match(
        /className="qhub-learn" data-theme="light">\s*<SessionEndedBanner/g
      ) ?? []

    expect(scopes).toHaveLength(banners.length)
    expect(source).toContain('data-theme="light"')
  })

  it.each(OUTSIDE_THE_ROOT)("%s rings every control it draws", (file) => {
    const source = code(file)
    const controls = (source.match(FOCUSABLE) ?? []).length
    const ringed = (source.match(/learn-focus-ring/g) ?? []).length

    expect(controls).toBeGreaterThan(0)
    expect(ringed).toBe(controls)
  })

  it("keeps the class the matric field already had", () => {
    // The ring is added to that field's className, not swapped for it —
    // dropping `learn-mono` would change the drawn typeface.
    expect(code(SIGN_IN)).toContain('className="learn-mono learn-focus-ring"')
  })
})
