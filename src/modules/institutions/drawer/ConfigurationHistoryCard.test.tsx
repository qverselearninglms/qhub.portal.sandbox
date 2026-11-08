// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ConfigurationHistoryCard } from "@/modules/institutions/drawer/ConfigurationHistoryCard"
import type { ConfigHistoryRow } from "@/modules/institutions/drawer/config-history"

/**
 * Configuration history, rendered — MI:3753-3767.
 *
 * The export is the part worth guarding hardest: an operator hands that file
 * to a school, so it has to carry what the card was showing at the moment
 * they pressed it, filters and all.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: {
    get: (...args: unknown[]) => mocks.get(...args),
    post: (...args: unknown[]) => mocks.post(...args),
  },
}))

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

actEnv.IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement
let root: ReturnType<typeof createRoot>
let downloads: Array<{ name: string; body: string }>

const row = (over: Partial<ConfigHistoryRow> = {}): ConfigHistoryRow => ({
  id: 1,
  action: "TENANT_FEATURE_SET",
  actor: "t.banda",
  at: "2026-09-19T08:12:00Z",
  entityType: "FeatureFlag",
  entityId: "accommodation",
  newValues: { enabled: true, label: "Accommodation" },
  oldValues: null,
  ...over,
})

const render = async (owner: string | null = "t.banda") => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ConfigurationHistoryCard
          tenantId={41}
          institution="University of Lagos"
          owner={owner}
        />
      </QueryClientProvider>
    )
  })

  // The read resolves after mount, so the first paint is the empty one.
  // Settling here is what makes a case about ROWS a case about rows — and it
  // runs to a MACROTASK rather than a fixed number of microticks, because how
  // many of those the query layer needs is not this test's business.
  for (let round = 0; round < 5; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

beforeEach(() => {
  document.body.innerHTML = ""
  downloads = []
  mocks.get.mockReset()
  mocks.post.mockReset()
  mocks.post.mockResolvedValue({ data: { id: 991 } })

  // The export writes a Blob through an anchor; happy-dom has neither the
  // object URL nor a download, so both are captured here instead.
  const urls = new Map<string, Blob>()
  let next = 0

  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: (blob: Blob) => {
      const url = `blob:${++next}`

      urls.set(url, blob)

      return url
    },
  })
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => {},
  })

  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    const blob = urls.get(this.href)

    if (blob === undefined) return

    downloads.push({ name: this.download, body: "" })
    // Blob.text() is async; the body is read in the case that needs it.
    void blob.text().then((body) => {
      const found = downloads.find((d) => d.name === this.download)

      if (found) found.body = body
    })
  }
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

describe("the card's own words", () => {
  it("carries the drawn heading and names the deployment owner", async () => {
    mocks.get.mockResolvedValue({ data: [] })
    await render("t.banda")

    expect(host.textContent).toContain("Configuration history")
    expect(host.textContent).toContain(
      "every change QHub staff made to this institution, newest first · owner t.banda"
    )
  })

  it("says the owner is not recorded where none is", async () => {
    mocks.get.mockResolvedValue({ data: [] })
    await render(null)

    expect(host.textContent).toContain("owner not recorded")
  })

  it("shows the drawn empty sentence with no rows", async () => {
    mocks.get.mockResolvedValue({ data: [] })
    await render()

    expect(host.textContent).toContain("No changes match.")
    expect(host.textContent).toContain("0 changes")
  })
})

describe("a row on the card", () => {
  it("draws the stamp, the staff member, the area and the sentence", async () => {
    mocks.get.mockResolvedValue({ data: [row()] })
    await render()

    expect(host.textContent).toContain("19 Sep 2026 · 09:12")
    expect(host.textContent).toContain("t.banda · owner")
    expect(host.textContent).toContain("Feature flags")
    expect(host.textContent).toContain("Switched on Accommodation")
    expect(host.textContent).toContain("1 change")
  })

  it("draws an unworded action as the ruled fallback, the event in mono", async () => {
    mocks.get.mockResolvedValue({
      data: [row({ action: "TENANT_BACKUP_TAKEN", newValues: null })],
    })
    await render()

    expect(host.textContent).toContain("Recorded")

    const mono = [...host.querySelectorAll(".qhub-mono")].map(
      (n) => n.textContent
    )

    // B171 §12 — the mono shape stays, its content is readable.
    expect(mono).toContain("tenant backup taken")
    expect(mono).not.toContain("TENANT_BACKUP_TAKEN")
  })
})

describe("the filters", () => {
  const rows = [
    row({ id: 3, action: "TENANT_FEATURE_SET", actor: "t.banda" }),
    row({
      id: 2,
      action: "TENANT_GATEWAY_CONFIG_SET",
      entityType: "Setting",
      actor: "a.rivera",
      // THE WIRE'S SHAPE, not the implementation's old guess: the server
      // writes `gateway_provider` and the provider SLUG. This fixture carried
      // `payments.gateway.provider` / "Global Pay", which is how a card that
      // never worded a single real gateway change kept a green suite.
      newValues: { key: "gateway_provider", value: "globalpay" },
    }),
  ]

  it("offers only the areas and staff the rows contain", async () => {
    mocks.get.mockResolvedValue({ data: rows })
    await render()

    const selects = [...host.querySelectorAll("select")]

    expect(selects).toHaveLength(2)
    expect([...selects[0].options].map((o) => o.value)).toEqual([
      "All areas",
      "Feature flags",
      "Payments",
    ])
    expect([...selects[1].options].map((o) => o.value)).toEqual([
      "All staff",
      "a.rivera",
      "t.banda",
    ])
  })

  it("narrows the list and the count together", async () => {
    mocks.get.mockResolvedValue({ data: rows })
    await render()

    const area = host.querySelectorAll("select")[0]

    await act(async () => {
      // Picked by index rather than by assigning `.value`: a controlled
      // select's value is React's to restore, and the index is the one handle
      // on it that nothing else owns.
      area.selectedIndex = [...area.options].findIndex(
        (o) => o.value === "Payments"
      )
      area.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(host.textContent).toContain("1 change")
    expect(host.textContent).toContain(
      "Chose Global Pay as the payment gateway"
    )
    expect(host.textContent).not.toContain("Switched on Accommodation")
  })
})

describe("Export CSV", () => {
  const press = async () => {
    const button = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Export CSV"
    )

    expect(button).toBeDefined()

    await act(async () => {
      button?.click()
    })

    for (let round = 0; round < 5; round += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
    }
  }

  it("downloads a file named after the school", async () => {
    mocks.get.mockResolvedValue({ data: [row()] })
    await render()
    await press()

    expect(downloads).toHaveLength(1)
    expect(downloads[0].name).toBe("University-of-Lagos-change-history.csv")
  })

  /*
   * The pane's own promise: "Append-only · exports are themselves logged".
   * The file is composed in this browser, so the ONLY thing keeping that
   * sentence true is this request — and it has to carry what left.
   */
  it("records the export before writing the file", async () => {
    mocks.get.mockResolvedValue({ data: [row()] })
    await render()
    await press()

    expect(mocks.post).toHaveBeenCalledTimes(1)
    expect(mocks.post.mock.calls[0][0]).toBe(
      "/platform/tenants/41/config-history/exports"
    )
    expect(mocks.post.mock.calls[0][1]).toEqual({
      area: "All areas",
      staff: "All staff",
      rows: 1,
    })
  })

  /*
   * A refused write leaves NO FILE. The order is the promise: a download that
   * happened anyway would be an export nothing recorded.
   */
  it("writes no file when the export could not be recorded", async () => {
    mocks.get.mockResolvedValue({ data: [row()] })
    mocks.post.mockRejectedValue(new Error("nope"))
    await render()
    await press()

    expect(mocks.post).toHaveBeenCalledTimes(1)
    expect(downloads).toHaveLength(0)
  })
})
