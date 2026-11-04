// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE CONSOLE'S SETTLEMENTS ROUTE — S7.3's picker and S7.4's header, which
 * are one change to one page.
 *
 * The tab underneath is mocked: what it renders has its own two suites, and
 * what this page is answerable for is the header copy, the absence of the
 * full-screen link, and whether choosing a school narrows the tab from
 * estate-wide to that school.
 */
const mocks = vi.hoisted(() => ({ tab: vi.fn(), institutions: vi.fn() }))

vi.mock("@/modules/institutions/drawer/SettlementsTab", () => ({
  SettlementsTab: (props: Record<string, unknown>) => {
    mocks.tab(props)
    return <div data-tab="1" />
  },
}))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitutions: (filters: unknown) => mocks.institutions(filters),
}))

import PlatformSettlementsPage from "@/app/(platform)/platform/settlements/page"

const SCHOOLS = [
  {
    id: 11,
    uuid: "u-11",
    name: "Kaduna State University",
    slug: "kasu",
    shortName: "KASU",
  },
  {
    id: 12,
    uuid: "u-12",
    name: "University of Lagos",
    slug: "unilag",
    shortName: "UNILAG",
  },
]

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  localStorage.clear()
  mocks.tab.mockClear()

  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  mocks.institutions.mockReturnValue({
    data: { data: SCHOOLS, meta: {} },
    isPending: false,
    error: null,
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<PlatformSettlementsPage />)
  })
}

describe("§S7.4 · the view's header", () => {
  /** MI:8352's first two entries for `fin`, verbatim. */
  it("carries the drawn title and subtitle whole", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("Settlements & revenue")
    expect(text).toContain(
      "Monthly remittance statements per school, Qverse revenue across all schools, and each school's waivers, discount codes and late fees."
    )
  })

  /**
   * AND NOT "Open full screen ↗". The canvas draws it (MI:2046) because
   * the pane is an iframe; B94 §12 rules it onto drawer tabs only and off
   * the console sidebar views, "they are already full screen". On a route
   * it would be a link from the page to itself.
   */
  it("does not carry the full-screen link the canvas draws", async () => {
    await open()

    expect(host.textContent).not.toContain("Open full screen")
    expect(host.querySelector("a")).toBeNull()
  })

  /**
   * AND THE ASSERTION ABOVE CANNOT CARRY THIS ON ITS OWN.
   *
   * `6e8a641` shipped the signpost row inside SettlementsTab, deriving "am I
   * in the drawer?" from `tenantId !== undefined` — so the row, and its link
   * back to this very page, rendered here as soon as an operator picked a
   * school. The case above stayed green through all of it, on two independent
   * counts: this file MOCKS SettlementsTab out (:17-18), so the real header is
   * never in the DOM under that assertion; and `open()` renders with no school
   * picked, so the real component would have early-returned before the header
   * anyway.
   *
   * The page's half of the contract is what it PASSES, and that is what this
   * asserts — against the mock's captured props, which is the one thing a
   * mocked child can still prove. SettlementsTab's own suite holds the other
   * half: the same tenantId with and without the flag, opposite answers.
   */
  it("never tells SettlementsTab it is in the drawer", async () => {
    await open()

    expect(mocks.tab).toHaveBeenCalled()

    for (const [props] of mocks.tab.mock.calls) {
      expect(
        (props as { inDrawer?: boolean }).inDrawer ?? false,
        "B94 §12 puts the signpost row on drawer tabs and nowhere else"
      ).toBe(false)
    }
  })

  it("labels the picker as drawn", async () => {
    await open()

    expect(host.textContent).toContain("Institution")
  })

  /**
   * THE §C1 TYPEAHEAD, NOT THIS CANVAS'S `<select>`. MI:2045 draws a
   * plain select; B106 §C1 rules the control to a typeahead combobox and
   * points at the one drawn in Settlements. The ruling is the authority.
   */
  it("stands the typeahead rather than a select", async () => {
    await open()

    expect(host.querySelector("select")).toBeNull()
    expect(
      host.querySelector('input[placeholder="Search name, short name or slug"]')
    ).not.toBeNull()
  })
})

describe("§S7.3 · choosing a school narrows the view", () => {
  /**
   * NOTHING PICKED IS ESTATE-WIDE — `tenantId` undefined, which is what
   * makes the tab render the estate revenue read.
   */
  it("starts estate-wide, with no tenant on the tab", async () => {
    await open()

    expect(mocks.tab).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: undefined })
    )
  })

  /**
   * AND PICKING ONE HANDS DOWN ALL THREE FIELDS. The short name feeds the
   * month rows' "₦x to KASU" and the full name the pane title, so a page
   * that passed only the id would render a school's statements captioned
   * for nobody.
   */
  it("hands the tab the chosen school's id, short name and name", async () => {
    await open()

    const input = host.querySelector<HTMLInputElement>("input")

    await act(async () => {
      input?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
      input?.focus()
    })

    const option = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("University of Lagos")
    )

    await act(async () => {
      option?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(mocks.tab).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantId: 12,
        shortName: "UNILAG",
        schoolName: "University of Lagos",
      })
    )
  })
})
