import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { navConfig } from "@/config/nav.config"
import { UserRole } from "@/config/nav.config"

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8")

/** Source with comments removed — see the note in admission-upload.test.ts. */
const rendered = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

const A = "src/app/(admission)/(routes)/admission-application-form"

/**
 * B204 ask 4 — the signed-in form.
 *
 * "Pass 2 is therefore: the existing shell, with the applicant navigation and
 * the form's stepper and card from the canvas inside it. There's no stripped
 * shell."
 */

describe("the shell stays, in its applicant variant", () => {
  const layout = rendered("src/app/(admission)/layout.tsx")

  it("keeps InfoBar and NavBar", () => {
    // "An applicant is signed in, and needs to see who they're signed in as
    // and how to sign out." Already true — asserted so it stays true.
    expect(layout).toContain("<InfoBar />")
    expect(layout).toContain("<NavBar />")
  })

  it("shows the applicant one item, and it is Application", () => {
    const items = navConfig[UserRole.APPLICANT].flatMap((group) => group.items)

    expect(items).toHaveLength(1)
    expect(items[0].title).toBe("Application")
  })

  it("does not read shadcn's --card for the drawn surfaces", () => {
    /*
     * THE BUG THIS LOCKS DOWN, found by looking at the page rather than at a
     * test: pass 2 wrote `background: var(--card)`. The canvas's `--card` is
     * the literal #FFFFFF; shadcn's is theme-aware. So in dark mode the card
     * went dark while every text token in the sheet stayed light-only, and
     * the current step's label rendered near-black on near-black — present in
     * the DOM, invisible on screen.
     */
    for (const f of [
      "src/app/(admission)/(routes)/admission-application-form/components/FormStepIndicator.tsx",
      "src/app/(admission)/(routes)/admission-application-form/page.tsx",
    ]) {
      const src = rendered(f)
      expect(src).toContain('background: "var(--surface-card)"')
      expect(src).not.toContain('background: "var(--card)"')
    }
  })

  it("carries the canvas's dark palette, scoped on .dark", () => {
    /*
     * `rendered`, NOT the raw file: the sheet's own comment quotes the WRONG
     * selector in order to warn about it, so a raw read makes the negative
     * below fail on the warning rather than on the code.
     */
    const css = rendered(`${A}/components/admission-field-tokens.css`)

    // next-themes is attribute="class", so the signal is `.dark` on <html>.
    // Scoping to `.qhub-admission-form[data-theme="dark"]` matches nothing.
    expect(css).toContain(".dark .qhub-admission-form")
    expect(css).not.toMatch(/\.qhub-admission-form\[data-theme/)

    // Claude Design's values, from the builder canvas's [data-theme="dark"].
    for (const [token, value] of [
      ["--txt", "#eceff3"],
      ["--txt2", "#b2bac4"],
      ["--txt3", "#89929d"],
      ["--txt4", "#6c7480"],
      ["--line-strong", "rgba(255, 255, 255, 0.14)"],
      ["--surface-card", "rgba(255, 255, 255, 0.045)"],
    ] as const) {
      expect(css).toContain(`${token}: ${value}`)
    }

    // --card and --accent stay undeclared: both collide with shadcn.
    expect(css).not.toMatch(/^\s*--card:/m)
    expect(css).not.toMatch(/^\s*--accent:/m)
  })

  it("labels the bar an applicant ACTUALLY reads", () => {
    /*
     * THE ASSERTION ABOVE IS NOT ENOUGH, and on its own it was misleading.
     * `navConfig` is rendered by Sidebar, and the admission area mounts
     * InfoBar and NavBar with NO Sidebar — so renaming the config item passed
     * a test while changing nothing anybody sees. The label an applicant reads
     * is NavBar's own CTA.
     */
    const nav = rendered("src/components/navigation/NavBar.tsx")

    expect(nav).toContain("role === UserRole.APPLICANT")
    expect(nav).toContain('"Application"')
    // Derived once, because it is drawn twice — desktop bar and mobile sheet.
    // Two literals is how the sheet keeps the old word after the bar changes.
    expect(nav).not.toContain('isAuthenticated ? "Dashboard"')
    expect((nav.match(/\{ctaLabel\}/g) ?? []).length).toBe(2)
  })

  it("stops sending a signed-in applicant back to sign-in", () => {
    const nav = rendered("src/components/navigation/NavBar.tsx")

    // "Visit Portal" -> /auth/signin was shown to everybody, including someone
    // who had just signed in. Both it and its mobile twin are now gated.
    expect(nav).toContain("{isAuthenticated ? null : (")
    expect((nav.match(/isAuthenticated \? null : \(/g) ?? []).length).toBe(2)
  })

  it("has no account menu to show who is signed in — a design gap", () => {
    /*
     * B204 ask 4 asks for "the account menu (sign out)" because an applicant
     * "needs to see who they're signed in as". There is a bare log-out icon
     * and nothing else: no avatar, no name, no dropdown. Asserted so the gap
     * is recorded rather than mistaken for done; raised with Design as ask 9.
     */
    const nav = rendered("src/components/navigation/NavBar.tsx")

    expect(nav).toContain("Log out")
    for (const absent of ["DropdownMenu", "Avatar", "UserCircle"]) {
      expect(nav).not.toContain(absent)
    }
  })

  it("shows an applicant no student items", () => {
    const titles = navConfig[UserRole.APPLICANT]
      .flatMap((group) => group.items)
      .map((item) => item.title)

    for (const student of ["Courses", "Results", "Grades", "Timetable"]) {
      expect(titles).not.toContain(student)
    }
  })
})

describe("the stepper is the canvas's rail", () => {
  const rail = rendered(`${A}/components/FormStepIndicator.tsx`)

  it("draws a 4px bar per step, not a circle", () => {
    expect(rail).toContain("height: 4")
    expect(rail).toContain("borderRadius: 999")
    // The circles, the per-step icons and the forever-pulsing ring are gone.
    expect(rail).not.toContain("size-10")
    expect(rail).not.toContain("rounded-full border-2")
    expect(rail).not.toContain("repeat: Infinity")
  })

  it("colours the bar brand up to and including the current step", () => {
    // canvas: `i < step ? brand : i === step ? brand : var(--line-strong)`
    expect(rail).toContain(
      'index <= at ? "var(--primary)" : "var(--line-strong)"'
    )
  })

  it("uses the canvas's three label colours and two weights", () => {
    // current → --txt, done → --txt2, upcoming → --txt4; 600 / 500.
    expect(rail).toContain('"var(--txt)"')
    expect(rail).toContain('"var(--txt2)"')
    expect(rail).toContain('"var(--txt4)"')
    expect(rail).toContain("current ? 600 : 500")
  })

  it("lets a reached step be clicked, including the current one", () => {
    // Gated on reached and not on completed: the step being filled in is
    // reachable by definition, and gating on `completed` alone made the
    // current step unclickable.
    expect(rail).toContain("done || index <= at")
    expect(rail).toContain("disabled={!reached}")
  })
})

describe("one drawing of the progress, not three", () => {
  const page = rendered(`${A}/page.tsx`)

  it("dropped the separate thin bar and the outside step line", () => {
    expect(page).not.toContain("h-1.5 overflow-hidden rounded-full bg-muted")
    expect(page).not.toContain("text-right text-xs text-muted-foreground")
  })

  it("draws the step number inside the card, in the drawn treatment", () => {
    // canvas `:74` — 11px, mono, .08em, brand.
    expect(page).toContain("'Geist Mono', monospace")
    expect(page).toContain('letterSpacing: "0.08em"')
    expect(page).toMatch(
      /Step \$\{currentStepPosition \+ 1\} of \$\{totalSteps\}/
    )
  })

  it("gives the card the canvas's own radius, shadow and padding", () => {
    expect(page).toContain("borderRadius: 18")
    expect(page).toContain('boxShadow: "var(--shadow-card)"')
    expect(page).toContain('padding: "22px 22px 18px"')
  })
})

describe("the tokens reach the stepper without colliding", () => {
  const css = read(`${A}/components/admission-field-tokens.css`)

  it("carries one set of values to both scopes", () => {
    expect(css).toContain(".qhub-admission-field,\n.qhub-admission-form {")
  })

  it("still refuses the two colliding names", () => {
    // Pass 1's rule, and the reason the card can read `var(--card)` at all.
    expect(css).not.toMatch(/^\s*--card:/m)
    expect(css).not.toMatch(/^\s*--accent:/m)
  })

  it("defines the shadow the card asks for", () => {
    expect(css).toMatch(/^\s*--shadow-card:/m)
  })

  it("is imported where the class is used", () => {
    expect(read(`${A}/page.tsx`)).toContain(
      'import "./components/admission-field-tokens.css"'
    )
  })
})
