import { describe, expect, it } from "vitest"

import {
  FORM_KIND_TABS,
  REGISTRATION_LOADING,
  REGISTRATION_TABS,
  registrationDisplayUrl,
  registrationHeadLine,
  kindTabIsOn,
  registrationPublishLabel,
  switchingToKind,
  registrationStatusChip,
  registrationTabs,
} from "./registration-form-shell"

/**
 * S9A.1 — the builder's shell, header and seven-tab strip.
 *
 * Every string here is asserted character for character, because the canvas
 * IS the specification for them and three of them contain characters that an
 * editor would silently normalise: U+2026 in "Loading…", U+00B7 as every
 * separator, and a bare "&" in "Publish & share".
 */
describe("the tab strip", () => {
  it("draws the seven tabs in the canvas's order", () => {
    expect(REGISTRATION_TABS.map((t) => t.label)).toEqual([
      "Build",
      "Branding",
      "Settings",
      "Preview",
      "Admission list",
      "Publish & share",
      "Submissions",
    ])
  })

  /** A bare ampersand, not the `&amp;` the markup uses elsewhere. */
  it("writes Publish & share with a literal ampersand", () => {
    expect(REGISTRATION_TABS[5]?.label).toBe("Publish & share")
    expect(REGISTRATION_TABS[5]?.label).not.toContain("&amp;")
  })

  it("marks the pressed tab and no other", () => {
    const rows = registrationTabs("settings", {})

    expect(rows.filter((r) => r.active).map((r) => r.key)).toEqual(["settings"])
  })

  /** `:430`'s four pairs, which are the whole of the pressed treatment. */
  it("gives the pressed tab the card, the shadow, the weight and the colour", () => {
    const [pressed] = registrationTabs("build", {})

    expect(pressed).toMatchObject({
      background: "var(--card)",
      boxShadow: "var(--shadow-nav)",
      color: "var(--txt)",
      fontWeight: 600,
    })
  })

  it("leaves an unpressed tab transparent, unshadowed and lighter", () => {
    const rows = registrationTabs("build", {})
    const other = rows.find((r) => r.key === "preview")

    expect(other).toMatchObject({
      background: "transparent",
      boxShadow: "none",
      color: "var(--txt3)",
      fontWeight: 500,
    })
  })

  it("badges the admission list with its count", () => {
    const rows = registrationTabs("build", { admits: 92 })

    expect(rows.find((r) => r.key === "admits")?.count).toBe("92")
  })

  /**
   * A ZERO COUNT STILL DRAWS. The canvas renders `String(t[2] || 0)`, and an
   * empty admission list has to read as empty rather than as unloaded.
   */
  it("badges an empty admission list with a zero", () => {
    const rows = registrationTabs("build", { admits: 0 })

    expect(rows.find((r) => r.key === "admits")?.count).toBe("0")
  })

  it("draws no badge before the count has loaded", () => {
    const rows = registrationTabs("build", {})

    expect(rows.find((r) => r.key === "admits")?.count).toBeNull()
  })

  /**
   * THE SUBMISSIONS BADGE IS NOW DRAWN — S9A.10 shipped the endpoint the old
   * absence test was waiting on, and that test is deleted here deliberately,
   * as its own docblock asked.
   */
  it("counts the registrations on Submissions", () => {
    const rows = registrationTabs("build", { admits: 92, subs: 14 })

    expect(rows.find((r) => r.key === "subs")?.count).toBe("14")
    expect(REGISTRATION_TABS.find((t) => t.key === "subs")?.badge).toBe(true)
  })

  it("draws no submissions badge before that count has loaded", () => {
    // Undefined is not zero. A badge reading 0 while the read is in flight
    // says the intake is empty, which is the one thing it must not say
    // wrongly.
    expect(
      registrationTabs("build", { admits: 92 }).find((r) => r.key === "subs")
        ?.count
    ).toBeNull()
  })

  it("draws a zero submissions badge once the count says zero", () => {
    expect(
      registrationTabs("build", { subs: 0 }).find((r) => r.key === "subs")
        ?.count
    ).toBe("0")
  })

  it("draws no badge on the five tabs the canvas gives none", () => {
    const rows = registrationTabs("build", { admits: 3, subs: 9 })

    expect(rows.filter((r) => r.count !== null).map((r) => r.key)).toEqual([
      "admits",
      "subs",
    ])
  })
})

describe("the status chip", () => {
  it("says a draft is not published", () => {
    expect(registrationStatusChip(0)).toEqual({
      text: "DRAFT · NOT PUBLISHED",
      color: "var(--txt3)",
      background: "var(--panel)",
    })
  })

  it("names the live version", () => {
    expect(registrationStatusChip(3)).toEqual({
      text: "V3 LIVE",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  /**
   * THE CHIP'S MIDDLE STATE IS NOT DRAWN. "V{n} LIVE · CHANGES UNPUBLISHED"
   * needs a draft-vs-live comparison nothing serves —
   * `RegistrationFormPublisher` has no `isUnchanged`, and neither the
   * snapshot, the checklist nor the forms table carries it.
   *
   * WHAT SHIPS IS STILL TRUE: "V3 LIVE" is a fact about the version, not a
   * claim that the draft matches it.
   */
  it("never claims to know whether the draft differs from live", () => {
    for (const version of [0, 1, 7]) {
      const text = registrationStatusChip(version).text

      /*
       * NO TRAILING SPACE. The first version of this asserted
       * `not.toContain("UNPUBLISHED ")`, and the string it exists to forbid —
       * "V3 LIVE · CHANGES UNPUBLISHED" — ENDS at UNPUBLISHED, so the
       * assertion held for the very failure it named. A mutant drawing
       * "V3 LIVE · UNPUBLISHED" passed both halves.
       */
      expect(text).not.toContain("UNPUBLISHED")
      expect(text).not.toContain("CHANGES")
    }

    /* And the chip has exactly the two states the server can support. */
    expect([0, 1, 7].map((v) => registrationStatusChip(v).text)).toEqual([
      "DRAFT · NOT PUBLISHED",
      "V1 LIVE",
      "V7 LIVE",
    ])
  })

  it("treats a negative version as nothing published", () => {
    expect(registrationStatusChip(-1).text).toBe("DRAFT · NOT PUBLISHED")
  })
})

describe("the publish button", () => {
  it("offers to publish a form that never has been", () => {
    expect(registrationPublishLabel(0)).toBe("Publish form")
  })

  it("offers the next version once one is live", () => {
    expect(registrationPublishLabel(4)).toBe("Publish v5")
  })

  /**
   * "Published" IS THE ONE LABEL THE MISSING FACT WOULD HAVE MADE US LIE
   * WITH: it asserts there is nothing left to publish, which without
   * `changed` we cannot know. "Publish v{n+1}" is always available — the
   * API's publish always cuts the next version — and claims nothing false.
   */
  it("never says Published, which it cannot know", () => {
    for (const version of [0, 1, 9]) {
      expect(registrationPublishLabel(version)).not.toBe("Published")
    }
  })
})

describe("the head line", () => {
  it("says a form is not published yet", () => {
    expect(
      registrationHeadLine({ liveVersion: 0, publicUrl: "", rows: [] })
    ).toBe("Not published yet · draft saves as you edit")
  })

  it("names the address and the live version", () => {
    expect(
      registrationHeadLine({
        liveVersion: 2,
        publicUrl: "https://kasu.qhub.qverselearning.org/register",
        rows: [],
      })
    ).toBe(
      "Live at kasu.qhub.qverselearning.org/register · v2 · draft saves as you edit"
    )
  })

  /** The canvas prints the address without a scheme. */
  it("trims the scheme for display", () => {
    expect(
      registrationDisplayUrl("https://kasu.qhub.qverselearning.org/register")
    ).toBe("kasu.qhub.qverselearning.org/register")
    expect(registrationDisplayUrl("http://example.test/register")).toBe(
      "example.test/register"
    )
  })

  /**
   * AND NEVER THE HOST B93 §8 DROPPED. The server emitted
   * `apply.qverselearning.org` until this phase, and the old canvas printed
   * it too, so this is the pair worth pinning.
   */
  it("prints whatever address the server gave, and composes none itself", () => {
    expect(
      registrationHeadLine({
        liveVersion: 1,
        publicUrl: "https://fed-poly.qhub.qverselearning.org/register",
        rows: [],
      })
    ).toContain("fed-poly.qhub.qverselearning.org/register")
  })

  /**
   * THE SUBMISSIONS CLAUSE SITS BETWEEN THE VERSION AND THE TAIL, in both
   * states, which is the canvas's own `(L ? … : …) + st.subs.length + " submissions · " + tail`.
   */
  it("counts the submissions in both states", () => {
    expect(
      registrationHeadLine(
        {
          liveVersion: 2,
          publicUrl: "https://kasu.qhub.qverselearning.org/register",
          rows: [],
        },
        14
      )
    ).toBe(
      "Live at kasu.qhub.qverselearning.org/register · v2 · 14 submissions · draft saves as you edit"
    )

    expect(
      registrationHeadLine({ liveVersion: 0, publicUrl: "", rows: [] }, 0)
    ).toBe("Not published yet · 0 submissions · draft saves as you edit")
  })

  it("omits the clause until the count has arrived, rather than saying zero", () => {
    const live = registrationHeadLine({
      liveVersion: 2,
      publicUrl: "https://kasu.qhub.qverselearning.org/register",
      rows: [],
    })

    expect(live).not.toContain("submission")
    expect(live).toBe(
      "Live at kasu.qhub.qverselearning.org/register · v2 · draft saves as you edit"
    )
  })

  it("says nothing is published before the versions read lands", () => {
    expect(registrationHeadLine(undefined)).toBe(
      "Not published yet · draft saves as you edit"
    )
  })

  it("ends both states with the same tail", () => {
    for (const line of [
      registrationHeadLine(undefined),
      registrationHeadLine({
        liveVersion: 1,
        publicUrl: "https://a.test/register",
        rows: [],
      }),
    ]) {
      expect(line.endsWith("draft saves as you edit")).toBe(true)
    }
  })
})

describe("the loading line", () => {
  /** U+2026, not three full stops. */
  it("is a single ellipsis character", () => {
    expect(REGISTRATION_LOADING).toBe("Loading…")
    expect(REGISTRATION_LOADING).not.toContain("...")
    expect(REGISTRATION_LOADING).toHaveLength(8)
  })
})

/**
 * B209 §5 · THE TWO-FORM SWITCHER.
 *
 * ⚠ THE RESET IS THE PART WITH A BUG IN IT IF IT IS WRONG. Both forms' steps
 * and fields come from the same table, so a step id from the registration form
 * can genuinely exist on the application — carrying one across would highlight
 * a row the registrar never chose, and on a real pair of forms it would look
 * like the console had picked something at random.
 */
describe("B209 · switching between the two forms", () => {
  it("offers the two forms, registration first", () => {
    expect(FORM_KIND_TABS.map((each) => each.kind)).toEqual([
      "register",
      "apply",
    ])
  })

  /** Each says who it is for — a registrar meeting the second one needs it. */
  it("says who each form is for", () => {
    expect(FORM_KIND_TABS[0]).toEqual({
      kind: "register",
      label: "Registration form",
      sub: "Admitted students register for the session",
    })

    expect(FORM_KIND_TABS[1]).toEqual({
      kind: "apply",
      label: "Admission application",
      sub: "Applicants apply for a place",
    })
  })

  it("clears the selected step and field", () => {
    expect(switchingToKind("apply")).toEqual({
      kind: "apply",
      tab: "build",
      stepId: null,
      fieldId: null,
    })
  })

  /**
   * AND GOES BACK TO BUILD. Preview and Publish are about the form you were
   * looking at; landing on Publish for a form you have not seen invites
   * publishing it.
   */
  it("returns to the Build tab whichever way you switch", () => {
    expect(switchingToKind("register").tab).toBe("build")
    expect(switchingToKind("apply").tab).toBe("build")
  })

  it("marks the showing tab and only that one", () => {
    expect(kindTabIsOn(FORM_KIND_TABS[0], "register")).toBe(true)
    expect(kindTabIsOn(FORM_KIND_TABS[1], "register")).toBe(false)
    expect(kindTabIsOn(FORM_KIND_TABS[1], "apply")).toBe(true)
  })
})
