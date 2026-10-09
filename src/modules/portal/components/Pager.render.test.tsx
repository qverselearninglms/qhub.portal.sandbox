// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"

import { Pager } from "@/modules/portal/components/Pager"

/**
 * The drawn 8 / 16 / 32 pager.
 *
 * It mounts for real rather than being read as source: a component can hold
 * the right strings and still throw on mount, and the product-wide clickable
 * scans require every drawn control to be a real <button>, which only a render
 * can prove.
 */

/**
 * React only treats `act()` as the real thing when the environment says so,
 * and vitest's happy-dom does not set it — the same line the learn shell's
 * refusal suite and the platform sign-in suite carry.
 */
const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

function render(node: React.ReactElement) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => root.render(node))

  return host
}

describe("the pager's drawn parts", () => {
  it("draws the three size chips, the caption and the mono range", () => {
    const host = render(
      <Pager
        page={1}
        perPage={8}
        total={92}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )

    expect(host.textContent).toContain("rows per page")
    expect(host.textContent).toContain("1–8 of 92")
    expect(host.textContent).toContain("‹ Prev")
    expect(host.textContent).toContain("Next ›")

    const sizes = [...host.querySelectorAll("button")].map((b) => b.textContent)
    expect(sizes).toEqual(["8", "16", "32", "‹ Prev", "Next ›"])
  })

  it("makes every drawn control a real button", () => {
    const host = render(
      <Pager
        page={1}
        perPage={8}
        total={92}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )

    expect(host.querySelectorAll("button")).toHaveLength(5)
    expect(host.querySelectorAll("div[onclick]")).toHaveLength(0)
  })

  it("counts the last, short page correctly", () => {
    const host = render(
      <Pager
        page={12}
        perPage={8}
        total={92}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )

    expect(host.textContent).toContain("89–92 of 92")
  })

  it("draws the drawn zero label on an empty table", () => {
    const host = render(
      <Pager
        page={1}
        perPage={8}
        total={0}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )

    expect(host.textContent).toContain("0 of 0")
  })

  it("dims and disables Prev on the first page and Next on the last", () => {
    const first = render(
      <Pager
        page={1}
        perPage={8}
        total={92}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )
    const prev = first.querySelectorAll("button")[3]
    const next = first.querySelectorAll("button")[4]

    expect(prev.disabled).toBe(true)
    expect(prev.style.color).toBe("var(--txt4)")
    expect(next.disabled).toBe(false)
    expect(next.style.color).toBe("var(--txt2)")

    const last = render(
      <Pager
        page={12}
        perPage={8}
        total={92}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )
    expect(last.querySelectorAll("button")[4].disabled).toBe(true)
  })

  it("marks the chosen size on the card with the nav shadow", () => {
    const host = render(
      <Pager
        page={1}
        perPage={16}
        total={92}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )
    const chips = [...host.querySelectorAll("button")].slice(0, 3)

    expect(chips[1].style.background).toBe("var(--card)")
    expect(chips[1].style.boxShadow).toBe("var(--shadow-nav)")
    expect(chips[0].style.background).toBe("transparent")
  })

  it("asks for the page and the size the reader clicked", () => {
    const onPage = vi.fn()
    const onPerPage = vi.fn()
    const host = render(
      <Pager
        page={2}
        perPage={8}
        total={92}
        onPage={onPage}
        onPerPage={onPerPage}
      />
    )
    const buttons = [...host.querySelectorAll("button")]

    act(() => buttons[2].click())
    expect(onPerPage).toHaveBeenCalledWith(32)

    act(() => buttons[3].click())
    expect(onPage).toHaveBeenCalledWith(1)

    act(() => buttons[4].click())
    expect(onPage).toHaveBeenCalledWith(3)
  })

  it("clamps a page number past the end rather than paging past it", () => {
    const host = render(
      <Pager
        page={99}
        perPage={8}
        total={92}
        onPage={() => {}}
        onPerPage={() => {}}
      />
    )

    expect(host.textContent).toContain("89–92 of 92")
    expect(host.querySelectorAll("button")[4].disabled).toBe(true)
  })
})
