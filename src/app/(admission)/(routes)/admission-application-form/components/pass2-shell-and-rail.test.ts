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
