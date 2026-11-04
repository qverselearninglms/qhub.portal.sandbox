import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The drawer menu's ORDER, which nothing pinned until now.
 *
 * ===================================================================
 * WHY THIS TEST EXISTS
 * ===================================================================
 * The first lift (e752e11) shipped nine items in the canvas's order, with the
 * unbuilt ones simply absent. Then 92955ea APPENDED Infrastructure and Media
 * after Bulk import instead of placing them at their drawn positions, and the
 * four insertions after it each reasoned correctly about their immediate
 * neighbours while chaining off a block that was already wrong.
 *
 * Every one of those commits was green. 35 test files and 1,171 tests had
 * nothing to say about the sequence, so the drawer drifted for five commits
 * and read as an ops panel with the school's own things underneath — the
 * operator's levers hoisted above Infrastructure, Programmes, Settlements,
 * Fees & contract and Media.
 *
 * A COMMENT CANNOT ENFORCE THIS. DrawerMenu.tsx now says to find an item's
 * canvas position rather than its neighbours', and that instruction is exactly
 * what the five drifting commits would each have believed they were following.
 *
 * ===================================================================
 * HOW IT IS PINNED
 * ===================================================================
 * MENU_DEFS below is the canvas's full TWENTY, in order, with this app's
 * spellings — `Marketing Intelligence.dc.html:5734-5755`, the whole array.
 *
 * ===================================================================
 * IT SAID TWENTY-ONE, AND THIS SUITE WAS GREEN BECAUSE OF IT
 * ===================================================================
 * An earlier correction added `inst` ("Instalments") to this list, claiming
 * it was drawn at 9 between Streaming and Fee collection. The canvas draws no
 * such entry: `menuDefs` has twenty, and the only "Instalments" anywhere in
 * the console canvas is MI:3417's comment — "B144 §B4: no console Instalments
 * tab (B139 §6f)" — sitting where that pane would be. RULINGS_B144.md:46
 * confirms it: "B137 §3's instalments row is withdrawn."
 *
 * The fabrication survived because a MATCHING fabrication was added to
 * UNBUILT, and the two cancelled exactly: `MENU_DEFS.length -
 * UNBUILT.length` came to 21 - 1 = 20, which IS the true rendered count, so
 * the length assertion passed; `toEqual` compared the list minus the same
 * entry, so the order assertion passed; and the absence loop looked for a
 * label the component never had, so that passed too. Three green assertions
 * over a canvas that does not exist.
 *
 * TWO CHANGES KEEP IT FROM RECURRING. The census is now the LITERAL 20, not
 * an arithmetic expression over the two lists being checked — a self-
 * referential count cannot fail. And the withdrawn tab has a case of its own
 * that names the ruling, so the next reader meets the ruling rather than an
 * entry in a list.
 *
 * The menu must equal that list filtered to what is built — so:
 *
 *  - an item appended rather than placed fails;
 *  - an item not in the canvas at all fails, because it cannot be found;
 *  - a tab that lands later passes by being removed from UNBUILT, which is a
 *    one-word change at the moment it is mounted.
 *
 * It asserts RENDERED LABELS, not the ITEMS array, so it also fails if the
 * component ever renders a subset or a different sequence than it holds.
 */

vi.mock("@/modules/tickets/hooks/use-tickets", () => ({
  useTicketQueue: () => ({ data: { meta: { total: 0 } } }),
}))

/** MI `menuDefs`, in the order drawn. */
const MENU_DEFS = [
  "Overview",
  "Students",
  "Lecturers",
  "Billing & invoices",
  "Tickets",
  "Infrastructure",
  "Registration form",
  "Streaming",
  "Fee collection",
  "Website",
  "Programmes",
  "Academic calendar",
  "Settlements",
  "Fees & contract",
  "Payments",
  "Media",
  "Feature flags",
  "Maintenance",
  "Bulk import",
  "Audit log",
] as const

/**
 * Drawn but not built: no tab component exists for any of these, and each
 * arrives with its tab and route together, as Programmes did at 327c74b.
 * Mounting one means deleting its line here.
 */
const UNBUILT: ReadonlyArray<(typeof MENU_DEFS)[number]> = [
  // EMPTY, and that is the current state of the drawer: every one of the
  // canvas's twenty items has a tab. The entry that used to sit here was
  // "Instalments", which the canvas does not draw at all — see the head.
  //
  // "Registration form" landed with `/platform/registration-form` and the
  // pane that signposts to it. Same withholding rule as Website and Fee
  // collection: the console half of `Registration Form Builder.dc.html` is a
  // BUILDER that writes a school's form, so the tab could not point at
  // anything until those seventeen platform routes existed. B143 §1 withdrew
  // the canvas's in-pane iframe in favour of the route.
  //
  // "Streaming" landed with the broadcast-settings table and its two
  // console routes. Phase 10 shipped the broadcast DELIVERY and nothing
  // held the CHOICE, so the drawn screen had nothing to read until now.
  //
  // "Instalments" is drawn in this list and NOWHERE ELSE in the console
  // canvas: `ledger.js:4` puts the surface in the school's own portal
  // ("Portal → Instalments") and `Institution Portal.dc.html` names it
  // thirteen times, while the console canvas names it none. Qverse's whole
  // part is the feature flag, which Feature flags already carries. Whether the
  // console mirrors it at all was called an open ruling here; it is not —
  // B144 §B4 withdrew the row (B139 §6f), so there is nothing withheld and
  // nothing pending.
  //
  // "Fee collection" landed with `/platform/fee-collection` and the pane that
  // signposts to it. Same withholding rule as Website below: the console half
  // of `Fee Collection.dc.html` is a form that WRITES a school's collection
  // mode, so the tab could not point at anything until that route existed.
  //
  // "Website" landed once `/platform/websites` existed to signpost to, which
  // is the condition B132 §3 attaches to it in as many words: "If production
  // has no route yet, the tab is withheld from menuDefs, not drawn empty."
  // The pane is a signpost, so the route is not an implementation detail of
  // it — it IS the thing the tab exists to point at.
  //
  // "Academic calendar" landed once the console gained a route that could SET
  // a session's dates. Provisioning writes a dateless DRAFT (B134 §4) and
  // until then only a TENANT user could finish it — which a school being
  // onboarded has not got, so every new school arrived unfinishable.
]

/**
 * A label as it appears in rendered markup.
 *
 * `renderToStaticMarkup` escapes `&`, so "Billing & invoices" comes out as
 * "Billing &amp; invoices" and a raw `includes` finds neither it nor "Fees &
 * contract". Worth stating because the NEGATIVE assertions below are the
 * dangerous half: an unescaped probe makes `not.toContain` pass while the
 * string is present, which is a silent false green rather than a visible
 * failure.
 */
function asRendered(label: string): string {
  return label.replace(/&/g, "&amp;")
}

async function renderedLabels(): Promise<string[]> {
  const { DrawerMenu } = await import("./DrawerMenu")

  const html = renderToStaticMarkup(
    createElement(DrawerMenu, {
      tab: "overview" as const,
      onTab: () => {},
      tenantId: 1,
    })
  )

  /*
   * SORTED BY WHERE EACH LABEL APPEARS, not filtered out of MENU_DEFS.
   *
   * The first version of this helper read
   * `MENU_DEFS.filter((l) => html.includes(l))`, which returns the canvas's
   * order whatever the component rendered — so it asserted PRESENCE while
   * claiming to assert ORDER, and passed against the exact drift it was
   * written to catch. Found by putting the old order back and watching it stay
   * green, not by reading it.
   */
  return MENU_DEFS.map((label) => ({
    label,
    at: html.indexOf(asRendered(label)),
  }))
    .filter((found) => found.at !== -1)
    .sort((a, b) => a.at - b.at)
    .map((found) => found.label)
}

describe("the drawer menu", () => {
  it("lists the built items in the order the canvas draws them", async () => {
    const expected = MENU_DEFS.filter((label) => !UNBUILT.includes(label))

    expect(await renderedLabels()).toEqual([...expected])
  })

  it("keeps the operator's levers below everything about the school", async () => {
    const labels = await renderedLabels()

    // The three that drifted. They are drawn at 17-19, under the school's own
    // surfaces and above Audit log; hoisting them makes the drawer read as an
    // ops panel rather than a school's record.
    for (const lever of ["Feature flags", "Maintenance", "Bulk import"]) {
      for (const owned of [
        "Infrastructure",
        "Programmes",
        "Settlements",
        "Fees & contract",
        "Media",
      ]) {
        expect(
          labels.indexOf(owned),
          `${owned} must come before ${lever}`
        ).toBeLessThan(labels.indexOf(lever))
      }
    }

    // And Audit log stays last, below the levers.
    expect(labels[labels.length - 1]).toBe("Audit log")
  })

  it("renders nothing the canvas does not draw", async () => {
    const { DrawerMenu } = await import("./DrawerMenu")

    const html = renderToStaticMarkup(
      createElement(DrawerMenu, {
        tab: "overview" as const,
        onTab: () => {},
        tenantId: 1,
      })
    )

    // Every drawn-but-unbuilt label is absent, which is what stops this suite
    // passing because a label it looked for happened to be missing from both
    // sides.
    for (const label of UNBUILT) {
      expect(html, `${label} has no tab and must not be offered`).not.toContain(
        asRendered(label)
      )
    }

    /*
     * THE LITERAL COUNT, not `MENU_DEFS.length - UNBUILT.length`.
     *
     * That expression is derived from the two lists it is checking, so it
     * holds for any pair of lists — including a MENU_DEFS with a fabricated
     * entry and an UNBUILT carrying the same one, which is exactly what it
     * passed over. 20 is the number of entries in the canvas's `menuDefs`
     * (Marketing Intelligence.dc.html:5734-5755) and it can fail.
     */
    expect(await renderedLabels()).toHaveLength(20)
    expect(MENU_DEFS).toHaveLength(20)
  })

  /**
   * THE WITHDRAWN TAB, named by its ruling rather than by a list entry.
   *
   * MI:3417 carries, at the exact position where `dTabInst`'s pane would
   * sit, "B144 §B4: no console Instalments tab (B139 §6f). The flag lives in
   * Feature flags; the bursary runs plans in its portal." The console canvas
   * names the word nowhere else. `dTabInst` survives in the state object
   * (MI:7760) with no pane and no menu entry — vestigial, not pending.
   *
   * This is asserted on the RENDERED MARKUP and not on MENU_DEFS, because the
   * list is the thing that was wrong: a case reading "Instalments" is absent
   * from a list it was just deleted from proves nothing.
   */
  it("offers no Instalments tab, which a ruling withdrew", async () => {
    const { DrawerMenu } = await import("./DrawerMenu")

    const html = renderToStaticMarkup(
      createElement(DrawerMenu, {
        tab: "overview" as const,
        onTab: () => {},
        tenantId: 1,
      })
    )

    expect(html).not.toContain("Instalments")
    expect(html).not.toContain("instalment")
  })
})
