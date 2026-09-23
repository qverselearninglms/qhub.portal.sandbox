import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The focus ring in the institution portal's shell.
 *
 * "Focus: 2px accent outline, 2px offset — the product-wide rule; buttons are
 * real buttons to a keyboard." (bundle 65 ruling #8, handoff README:1418-1419.)
 *
 * The other two shells prove the same ruling over their own root class:
 * src/modules/learn/components/focus-ring.test.ts (`.qhub-learn`) and
 * src/modules/institutions/components/focus-ring.test.ts (`.qhub-console`).
 * Two things have to hold for the ruling to be true of a surface, and they
 * fail independently:
 *
 *   1. the sheet carries the declaration, scoped to the shell's root class;
 *   2. nothing inline defeats it — an inline `outline` beats a stylesheet
 *      outright, so a single `outline: "none"` left behind is a control with
 *      no focus state at all, no matter what the sheet says.
 *
 * Before this slice the portal had neither: portal-tokens.css carried one
 * opt-in class on one button, and twenty-five inline defeats sat across twenty
 * component files. Every one of the twenty-five was on a real focusable
 * control — an <input> or a <textarea>, several of them through a shared
 * FIELD/INPUT style object — so none was kept, and the portal has no
 * non-focusable exception to carve out. The exception list below is a
 * different thing entirely: files in this tree that this slice does not own.
 *
 * This suite runs in node with no React plugin behind it (vitest.config.ts
 * says why): the sheet and the sources are read as text, which is what makes
 * it a test of the shipped files rather than a copy of them that can drift.
 */

const TOKENS = "src/modules/portal/components/portal-tokens.css"
const SHELL = "src/modules/portal/components/PortalShell.tsx"
const SIGN_IN = "src/modules/portal/components/PortalSignIn.tsx"
const FORGOT = "src/modules/portal/components/PortalForgotPassword.tsx"
const SET_PASSWORD = "src/modules/portal/components/SetPasswordCard.tsx"

/**
 * The four files that render a `.qhub-portal` root — the shell, and the three
 * screens that sit outside it. The scoped rule reaches a control only through
 * one of these, so they are the rule's whole reach.
 */
const ROOTS = [SHELL, SIGN_IN, FORGOT, SET_PASSWORD]

/**
 * The files under src/modules/portal that this slice does NOT own, named one
 * by one with the slice that does.
 *
 * Both were created by wave-5 siblings after this slice's edit set was
 * measured, and each still carries an inline defeat. Editing another slice's
 * file is the thing the wave's file discipline forbids, so they are excluded
 * here by name rather than silently swept — and W5-A11Y-1-CONSOLE-REST, which
 * runs last and asserts the count product-wide, is where they get closed.
 *
 * This is an ownership carve-out, NOT a non-focusable exception. There are no
 * non-focusable exceptions in this tree.
 */
const OWNED_BY_OTHER_SLICES = [
  // W5-B68-FE
  "src/modules/portal/components/FeeSchedule.tsx",
  // W5-LECT-ASSIGN
  "src/modules/portal/components/AssignLecturer.tsx",
]

/**
 * Every file under the portal that can carry an inline defeat.
 *
 * Read off the directory rather than listed, so a file added later is covered
 * without anyone remembering to add it here — which is the failure mode a
 * hand-written list has.
 */
const INLINE_STYLED = readdirDeep("src/modules/portal").filter(
  (file) => file.endsWith(".tsx") || file.endsWith(".ts")
)

/** The same set, less the files another slice owns. */
const THIS_SLICE = INLINE_STYLED.filter(
  (file) => !OWNED_BY_OTHER_SLICES.includes(file)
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
    /\.qhub-portal\s+:is\(([\s\S]*?)\):focus-visible\s*\{([\s\S]*?)\}/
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

/**
 * The inline style object on the sign-in's password-step reveal wrapper.
 *
 * Found by the animation it runs rather than by a line number, so the
 * assertions below survive the file moving around them.
 */
function revealWrapperStyle(source: string): string | null {
  const at = source.indexOf("ipReveal")

  if (at === -1) return null

  const open = source.lastIndexOf("style={{", at)

  if (open === -1) return null

  let depth = 0

  for (let i = open + "style={".length; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1
    else if (source[i] === "}") {
      depth -= 1
      if (depth === 0) return source.slice(open, i + 1)
    }
  }

  return null
}

describe("the ruled ring, in the portal's own sheet", () => {
  const rule = ringRule(code(TOKENS))

  it("is the declaration the ruling names, at the offset it names", () => {
    expect(rule).not.toBeNull()
    expect(rule?.body).toContain("outline: 2px solid var(--accent);")
    expect(rule?.body).toContain("outline-offset: 2px;")
  })

  it("reaches every focusable the ruling covers", () => {
    // The same list, tag for tag, that the student app and the console ship —
    // one shape across the three shells is the point of a product-wide rule.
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
    // --accent is #1d5fbf in light and #5897f2 in dark (portal-tokens.css:30,
    // :73). A hex written here would be one of them, and invisible on the
    // other theme's ground.
    expect(rule?.body).not.toMatch(/#[0-9a-f]{3,8}/i)
  })

  it("is scoped, so it cannot repaint the other two shells", () => {
    const sheet = code(TOKENS)

    // Every `:focus-visible` in this sheet sits behind the root class — never
    // on a bare tag, which would land the ring on the student app and the
    // console too.
    for (const hit of sheet.matchAll(/:focus-visible/g)) {
      const index = hit.index ?? 0
      const selector = sheet.slice(0, index).split("}").at(-1) ?? ""

      expect(selector).toContain(".qhub-portal")
    }
  })

  it("is written against the class the shell actually renders", () => {
    // The scope is only real if the root carries it; a renamed root class
    // would leave this rule matching nothing at all.
    expect(code(SHELL)).toContain('className="qhub-portal"')
  })

  it("keeps the opt-in class the renewal button already had", () => {
    // Ruling-compliant and now redundant: the rule above paints this class's
    // one caller anyway. Redundant is not wrong, and removing it is a
    // different edit from landing the product-wide rule.
    expect(code(TOKENS)).toMatch(
      /\.qhub-portal \.portal-focus-ring:focus-visible\s*\{[\s\S]*?outline:\s*2px solid var\(--accent\);[\s\S]*?outline-offset:\s*2px;[\s\S]*?\}/
    )
    expect(code(SIGN_IN)).toContain('className="portal-focus-ring"')
  })
})

describe("nothing inline defeats the ring, anywhere this slice owns", () => {
  it("reads every source in the module, not a list someone maintains", () => {
    // Guards the guard: a glob that silently matched nothing would make every
    // assertion below vacuously true.
    expect(INLINE_STYLED.length).toBeGreaterThan(40)
    expect(INLINE_STYLED).toContain(SIGN_IN)
    expect(INLINE_STYLED).toContain(
      "src/modules/portal/components/AssessmentBuilder.tsx"
    )
    expect(INLINE_STYLED).toContain("src/modules/portal/data/lecturers.ts")
  })

  it.each(THIS_SLICE)("%s sets no inline outline", (file) => {
    expect(code(file)).not.toMatch(/outline:\s*"/)
  })

  it("leaves none of them across the module", () => {
    const total = THIS_SLICE.reduce(
      (count, file) => count + (code(file).match(/outline:\s*"/g) ?? []).length,
      0
    )

    // Twenty-five shipped, on twenty-five real form controls across twenty
    // files — every one an <input> or a <textarea>, several reached through a
    // shared FIELD/INPUT object. None sat on non-focusable decoration, so
    // there is no exception to carve out and the count is flat zero.
    expect(total).toBe(0)
  })
})

describe("the two files this slice does not own are excluded by name", () => {
  it.each(OWNED_BY_OTHER_SLICES)(
    "%s is a real file, not a stale path",
    (file) => {
      // A carve-out that names a file nobody ships any more would quietly widen
      // the hole it was cut for.
      expect(existsSync(path.resolve(process.cwd(), file))).toBe(true)
      expect(INLINE_STYLED).toContain(file)
    }
  )

  it("carves out nothing else", () => {
    expect(OWNED_BY_OTHER_SLICES).toHaveLength(2)
    expect(THIS_SLICE).toHaveLength(INLINE_STYLED.length - 2)
  })
})

describe("the rule reaches the screens that render outside the shell", () => {
  it("has exactly the four roots this slice counted", () => {
    const carrying = INLINE_STYLED.filter((file) =>
      code(file).includes("qhub-portal")
    )

    // Not a floor: a fifth root appearing is a fifth place the ring has to be
    // proved, so it should break this and be looked at.
    expect(carrying.sort()).toEqual([...ROOTS].sort())
  })

  it.each([SIGN_IN, FORGOT])("%s carries the root class outright", (file) => {
    expect(code(file)).toContain('className="qhub-portal"')
  })

  it("gives the set-password card the root class only for staff", () => {
    // Shipped state, asserted rather than assumed: this one card serves two
    // audiences from one file, and only the staff audience is inside the
    // scope. A student setting their password therefore takes the browser's
    // default ring rather than the ruled one — better than the `outline:
    // "none"` that was there before this slice, and still not the ruling.
    // Closing it needs an unscoped opt-in class, the shape learn-tokens.css
    // already ships as `.learn-focus-ring`; that is a design call this slice
    // was not given, so it is recorded here rather than improvised.
    expect(code(SET_PASSWORD)).toContain(
      'className={audience === "staff" ? "qhub-portal" : undefined}'
    )
  })
})

describe("the one clip that hosts a ruled control does not cut the ring off", () => {
  // `overflow: hidden` clips at the PADDING box, and the ruled ring is painted
  // 2px outside the border box and is itself 2px wide - it occupies 2-4px, so
  // 4px is the room it needs. Two pixels would not do: the stroke sits at
  // [-4,-2], entirely outside a 2px clip edge, so the whole left, right and
  // bottom strokes would still be lost.
  //
  // The sign-in's password step is the one place in this tree where a ruled
  // control sits flush against a clip edge: the wrapper slides, so it has to
  // clip, and the password field is `width: 100%` / border-box and its last
  // child, so its border box spans the wrapper's full content width. That
  // field carried `outline: "none"` before this slice, so the ring is the
  // only focus paint it has. None of the sheet assertions above can see this
  // - the sheet is correct and the defect is geometric.
  const wrapper = revealWrapperStyle(code(SIGN_IN))

  it("is still a clip, so the reveal still slides rather than popping", () => {
    expect(wrapper).not.toBeNull()
    expect(wrapper).toContain('overflow: "hidden"')
  })

  it("holds the ring on all three sides the clip would cut", () => {
    expect(wrapper).toContain("paddingInline: 4")
    expect(wrapper).toContain("paddingBottom: 4")
  })

  it("cancels that room, so nothing on the card moves", () => {
    // border-box is set for everything under .qhub-portal (portal-tokens.css),
    // so padding 4 against margin -4 returns the content box to exactly the
    // width and the bottom it had. The fix is invisible until you Tab.
    expect(wrapper).toContain("marginInline: -4")
    expect(wrapper).toContain("marginBottom: -4")
  })

  it("keeps the room tied to the ruled numbers, not to the literal 4", () => {
    // If the ruling's offset or width ever moves, this fails loudly rather
    // than going quietly back to clipping.
    const rule = ringRule(code(TOKENS))
    const width = Number(/outline:\s*(\d+)px/.exec(rule?.body ?? "")?.[1])
    const offset = Number(
      /outline-offset:\s*(\d+)px/.exec(rule?.body ?? "")?.[1]
    )

    expect(width + offset).toBe(4)

    for (const side of ["paddingInline", "paddingBottom"]) {
      const got = Number(new RegExp(`${side}: (\\d+)`).exec(wrapper ?? "")?.[1])

      expect(got).toBeGreaterThanOrEqual(width + offset)
    }
  })
})
