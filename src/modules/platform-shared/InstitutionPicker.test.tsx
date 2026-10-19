// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The picker MOUNTED — §C1's keyboard, its storage and the two things a
 * pure function cannot hold: what the box shows when it is closed, and
 * that a pick survives a remount.
 *
 * InstitutionPicker.test.ts holds the matching, the caps and the
 * sentences.
 */
const mocks = vi.hoisted(() => ({ institutions: vi.fn() }))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitutions: (filters: unknown) => mocks.institutions(filters),
}))

import { InstitutionPicker } from "@/modules/platform-shared/InstitutionPicker"
import type { PickableSchool } from "@/modules/platform-shared/InstitutionPicker"

const SCHOOLS = [
  {
    id: 1,
    uuid: "u-1",
    name: "Kaduna State University",
    slug: "kasu",
    shortName: "KASU",
  },
  {
    id: 2,
    uuid: "u-2",
    name: "University of Lagos",
    slug: "unilag",
    shortName: "UNILAG",
  },
  {
    id: 3,
    uuid: "u-3",
    name: "Ahmadu Bello University",
    slug: "abu",
    shortName: "ABU",
  },
]

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let picked: PickableSchool[]

beforeEach(() => {
  localStorage.clear()

  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  picked = []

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

async function mount(held: PickableSchool | null = null) {
  await act(async () => {
    root.render(
      <InstitutionPicker
        picked={held}
        onPick={(school) => {
          picked.push(school)
        }}
      />
    )
  })
}

function box() {
  return host.querySelector<HTMLInputElement>("input")
}

function options() {
  return Array.from(host.querySelectorAll("button")).filter(
    (b) => b.textContent?.trim() !== "Close"
  )
}

async function focus() {
  await act(async () => {
    box()?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
    box()?.focus()
  })
}

async function type(text: string) {
  const input = box()
  if (input === null) return

  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  )?.set

  await act(async () => {
    setter?.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

async function key(name: string) {
  await act(async () => {
    box()?.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true })
    )
  })
}

describe("§C1 · the picker on screen", () => {
  it("asks for a pool big enough to be one", async () => {
    await mount()

    // The server's default is 25. A picker searching the newest 25 of two
    // hundred schools would look like it was working.
    expect(mocks.institutions).toHaveBeenCalledWith({ perPage: 500 })
  })

  it("shows the picked school's name when closed, and the placeholder when nothing is picked", async () => {
    await mount()

    expect(box()?.value).toBe("")
    expect(box()?.placeholder).toBe("Search name, short name or slug")

    await mount({
      id: 1,
      name: "Kaduna State University",
      slug: "kasu",
      shortName: "KASU",
    })

    expect(box()?.value).toBe("Kaduna State University")
  })

  it("opens on focus, captioned RECENT, with the pool behind it", async () => {
    await mount()
    await focus()

    const text = host.textContent ?? ""

    expect(text).toContain("RECENT")
    expect(text).toContain("Kaduna State University")
    expect(text).toContain("KASU · kasu")
  })

  it("switches the caption and the list once something is typed", async () => {
    await mount()
    await focus()
    await type("lagos")

    const text = host.textContent ?? ""

    expect(text).toContain("MATCHES")
    expect(text).toContain("University of Lagos")
    expect(text).not.toContain("Ahmadu Bello University")
  })

  it("says so when nothing matches", async () => {
    await mount()
    await focus()
    await type("oxford")

    expect(host.textContent).toContain("No school matches “oxford”.")
    expect(options()).toHaveLength(0)
  })

  /**
   * ENTER PICKS THE HIGHLIGHTED ROW, and the highlight is where the arrows
   * left it — so this presses Down once and expects the SECOND school, not
   * the first. A fixture read in the wrong order would pass with either.
   */
  it("walks the list with the arrows and takes the highlighted one on Enter", async () => {
    await mount()
    await focus()
    await key("ArrowDown")
    await key("Enter")

    expect(picked.map((s) => s.slug)).toEqual(["unilag"])
  })

  it("stops at the ends rather than wrapping", async () => {
    await mount()
    await focus()

    // Three options: four downs land on the third, not back on the first.
    await key("ArrowDown")
    await key("ArrowDown")
    await key("ArrowDown")
    await key("ArrowDown")
    await key("Enter")

    expect(picked.map((s) => s.slug)).toEqual(["abu"])
  })

  it("closes on Escape without picking", async () => {
    await mount()
    await focus()

    expect(options().length).toBeGreaterThan(0)

    await key("Escape")

    expect(options()).toHaveLength(0)
    expect(picked).toEqual([])
  })

  it("closes on the drawn Close row", async () => {
    await mount()
    await focus()

    const close = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Close"
    )

    await act(async () => {
      close?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(options()).toHaveLength(0)
  })

  it("picks on a press and closes the list", async () => {
    await mount()
    await focus()
    await type("lagos")

    await act(async () => {
      options()[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(picked.map((s) => s.slug)).toEqual(["unilag"])
    expect(options()).toHaveLength(0)
  })

  /**
   * THE WHOLE POINT OF STORING THEM. The canvas keeps recents in component
   * state, so they die on remount — and a list captioned "Recent" that
   * empties on every console reload is not what §C1 asks for.
   */
  it("remembers a pick across a remount, newest first", async () => {
    await mount()
    await focus()
    await type("lagos")
    await act(async () => {
      options()[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    /*
     * A REAL REMOUNT. Rendering into the SAME root is a re-render — the
     * component keeps its in-memory `remembered` state, so the list looks
     * right whether or not anything was written to storage. (It did:
     * deleting the write left this green.) The root is torn down and a new
     * one built, which is the only thing that makes storage the only
     * surviving channel.
     */
    await act(async () => root.unmount())
    root = createRoot(host)

    await mount()
    await focus()

    const first = options()[0]?.textContent ?? ""

    expect(first).toContain("University of Lagos")
    expect(host.textContent).toContain("RECENT")

    // And it is in storage under its own key, not merely on screen.
    expect(localStorage.getItem("qhub.console.recentSchools")).toContain(
      "unilag"
    )
  })

  it("survives storage that cannot be read", async () => {
    const broken = vi
      .spyOn(window.localStorage, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked")
      })

    await mount()
    await focus()

    // Still the pool, still captioned RECENT — losing the recents is
    // survivable, throwing inside a render is not.
    expect(host.textContent).toContain("Kaduna State University")
    expect(host.textContent).toContain("RECENT")

    broken.mockRestore()
  })

  it("survives storage that cannot be written", async () => {
    const broken = vi
      .spyOn(window.localStorage, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked")
      })

    await mount()
    await focus()
    await key("Enter")

    expect(picked.map((s) => s.slug)).toEqual(["kasu"])

    broken.mockRestore()
  })

  /**
   * NO INLINE OUTLINE, which the canvas has on the box (`outline:none`,
   * :42). The console's focus ring is a stylesheet rule and an inline
   * outline beats it by cascade origin, leaving the control with no focus
   * state at all. The module-wide sweep counts these; this names it on the
   * one control that was drawn with it.
   */
  it("does not port the canvas's outline:none", async () => {
    await mount()

    expect(box()?.style.outline).toBe("")
  })
})
