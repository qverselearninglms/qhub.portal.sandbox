import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { UserRole, roleDashboardPath } from "@/config/nav.config"

const source = (path: string) => readFileSync(path, "utf8")

/**
 * THE 404 — B219 §31.
 *
 * A source test rather than a render test, for the same reason the other copy
 * tests in this tree are: the sentence is the ruled artefact, and a render
 * would need the app store hydrated and a role in it to reach the branch that
 * prints it.
 */
describe("the not-found page", () => {
  const code = source("src/app/not-found.tsx")

  it("says the ruled sentence", () => {
    /*
     * WITH THE APOSTROPHE AS JSX WRITES IT. `isn't` cannot be typed raw in
     * JSX text — react/no-unescaped-entities — so the file carries
     * `isn&apos;t` and the rendered sentence is the ruled one. Asserting on
     * the raw string would fail against a correct file.
     */
    expect(code).toContain("This page isn&apos;t here.")
  })

  it("offers one way out and no search box", () => {
    expect(code).toContain("<Link")
    expect(code).not.toMatch(/type="search"|placeholder=|<Input/)
  })

  /*
   * THE WAY BACK IS THE SAME TABLE A DENIED GUARD USES, so the two cannot
   * disagree about where a reader belongs. This asserts the page reads that
   * table rather than carrying its own copy of the paths.
   */
  it("sends the reader to the role's own home, from the shared table", () => {
    expect(code).toContain("roleDashboardPath[user.role]")

    for (const role of Object.values(UserRole)) {
      expect(
        roleDashboardPath[role],
        `${role} has no home to send a 404 reader to.`
      ).toMatch(/^\//)
    }
  })

  /*
   * A READER WITH NO ROLE HAS NO HOME. Guessing one lands them on a guard
   * that bounces them back here, so the signed-out arm goes to sign-in — and
   * it is gated on hydration, or the link renders as sign-in for a signed-in
   * reader and then changes under them.
   */
  it("waits for hydration before it decides the reader has no role", () => {
    expect(code).toContain("useAppHydrated")
    expect(code).toContain('"/sign-in"')
  })
})
