// @vitest-environment happy-dom
import { readFileSync } from "node:fs"
import path from "node:path"

import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  TableFooter,
  useTablePage,
} from "@/modules/platform-shared/TableFooter"

/**
 * The shared console pager, as a person actually meets it.
 *
 * Bundle 74's drift fix: "Every console pager defaults to 8 rows with
 * 8 / 16 / 32." Every table that names its own sizes already did (D-41,
 * bundle 12, bundle 67 ruling 21) — this hook was the last holdout at six,
 * and it is the one the five Console Overview tabs page through.
 *
 * The Rows control is DERIVED from the default (`[n, n * 2, n * 4]`), so the
 * default and the offered list cannot drift apart. That derivation is the
 * thing worth proving, and it is only provable by mounting: reading the
 * source would confirm the literal and not the three numbers a person sees.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
}

const click = async (button: HTMLButtonElement) => {
  await act(async () => {
    button.click()
  })
}

/** Twenty rows: more than two default pages, so paging is real. */
const ROWS = Array.from({ length: 20 }, (_, i) => `row-${i + 1}`)

/**
 * A table of one column, so the page the hook hands back is readable from the
 * DOM rather than from a variable the harness writes on render.
 */
function Harness({ all }: { all: string[] }) {
  const { rows, footer } = useTablePage(all)

  return (
    <div>
      <ul>
        {rows.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ul>
      <TableFooter summary={`${all.length} rows`} {...footer} />
    </div>
  )
}

/** The rows currently drawn, in order. */
const drawn = () => [...host.querySelectorAll("li")].map((li) => li.textContent)

/** The Rows buttons, which are the ones whose label is a bare number. */
const sizeButtons = () =>
  [...host.querySelectorAll("button")].filter((b) =>
    /^\d+$/.test(b.textContent ?? "")
  ) as HTMLButtonElement[]

const sizeOptions = () => sizeButtons().map((b) => Number(b.textContent))

const pageLabel = () =>
  [...host.querySelectorAll("div")]
    .map((d) => d.textContent ?? "")
    .find((t) => /^Page \d+ of \d+$/.test(t))

const namedButton = (label: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => b.textContent === label
  ) as HTMLButtonElement

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

describe("the console pager's default", () => {
  it("opens on eight rows", async () => {
    await mount(<Harness all={ROWS} />)

    expect(drawn()).toHaveLength(8)
    expect(drawn()[0]).toBe("row-1")
    // Six was the shipped default, so a revert fails on the length alone.
    expect(drawn().at(-1)).toBe("row-8")
  })

  it("offers 8 / 16 / 32, derived from that default", async () => {
    await mount(<Harness all={ROWS} />)

    expect(sizeOptions()).toEqual([8, 16, 32])
    expect(sizeOptions()).not.toEqual([6, 12, 24])
  })

  it("counts the pages at eight, not at six", async () => {
    await mount(<Harness all={ROWS} />)

    // Twenty rows at eight is three pages; at six it would have been four.
    expect(pageLabel()).toBe("Page 1 of 3")
  })

  it("pages the whole set at eight, with the last page short", async () => {
    await mount(<Harness all={ROWS} />)

    await click(namedButton("Next"))
    expect(drawn()).toEqual(ROWS.slice(8, 16))

    await click(namedButton("Next"))
    expect(drawn()).toEqual(ROWS.slice(16))
    expect(namedButton("Next").disabled).toBe(true)
  })

  it("takes a chosen size and goes back to the first page", async () => {
    await mount(<Harness all={ROWS} />)

    await click(namedButton("Next"))
    expect(drawn()[0]).toBe("row-9")

    await click(sizeButtons()[1]!)

    expect(drawn()).toHaveLength(16)
    expect(drawn()[0]).toBe("row-1")
    expect(pageLabel()).toBe("Page 1 of 2")
  })

  it("draws a single page, with both arrows dead, under eight rows", async () => {
    await mount(<Harness all={ROWS.slice(0, 7)} />)

    // Seven rows is one page at eight and two pages at six: the boundary the
    // fix moves, and the reason a revert shows a pager on a table of seven.
    expect(drawn()).toHaveLength(7)
    expect(pageLabel()).toBe("Page 1 of 1")
    expect(namedButton("Previous").disabled).toBe(true)
    expect(namedButton("Next").disabled).toBe(true)
  })
})

describe("the console tables that name their own sizes", () => {
  const read = (rel: string) =>
    readFileSync(path.join(process.cwd(), "src", rel), "utf8")

  it("all name the same three, so no table drifts off 8 / 16 / 32", () => {
    expect(read("modules/tickets/components/TicketQueueTable.tsx")).toContain(
      "export const QUEUE_PAGE_SIZES = [8, 16, 32]"
    )
    expect(read("modules/institutions/drawer/PeopleTab.tsx")).toContain(
      "const PAGE_SIZES = [8, 16, 32]"
    )
    expect(read("modules/institutions/drawer/TicketsTab.tsx")).toContain(
      "const PAGE_SIZES = [8, 16, 32]"
    )
  })

  it("and each opens on the first of them, which is eight", () => {
    for (const rel of [
      "modules/tickets/components/TicketQueueTable.tsx",
      "modules/institutions/drawer/PeopleTab.tsx",
      "modules/institutions/drawer/TicketsTab.tsx",
    ]) {
      expect(read(rel)).toMatch(/useState\((?:QUEUE_)?PAGE_SIZES\[0\]!?\)/)
    }
  })
})

describe("the five Console Overview tabs", () => {
  const code = readFileSync(
    path.join(
      process.cwd(),
      "src/modules/platform-ops-overview/components/OperationsPage.tsx"
    ),
    "utf8"
  )

  it("take the shared default rather than each naming a size", () => {
    const calls = [...code.matchAll(/useTablePage\(([^)]*)\)/g)].map(
      (m) => m[1]
    )

    // Tenant Health, Provisioning, Incidents, Upgrades, Usage Anomalies.
    expect(calls).toEqual(["all", "all", "all", "all", "all"])
  })
})
