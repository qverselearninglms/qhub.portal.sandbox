// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DeploymentCard } from "@/modules/institutions/drawer/DeploymentCard"
import type { DeploymentOwner } from "@/modules/institutions/drawer/deployment-owner"

/**
 * The DEPLOYMENT card, rendered — MI:2489-2509.
 *
 * The card names who is accountable for a school and carries the verb that
 * moves that accountability, so the cases below are about the two things an
 * operator could get wrong with it: transferring without saying why, and
 * seeing a control they are not allowed to use.
 */

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  /** `institutions.read` only by default — a reader who cannot act. */
  grants: { current: ["institutions.read"] as string[] },
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: {
    get: (...args: unknown[]) => mocks.get(...args),
    put: (...args: unknown[]) => mocks.put(...args),
  },
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: mocks.grants.current,
    can: (permission: string) => mocks.grants.current.includes(permission),
  }),
}))

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

actEnv.IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement

const owner = (over: Partial<DeploymentOwner> = {}): DeploymentOwner => ({
  name: "t.banda",
  email: "t.banda@qhub.io",
  at: "2026-09-19T08:12:00Z",
  how: "Deployed with the onboarding wizard",
  ...over,
})

const render = async (
  props: {
    owner?: DeploymentOwner | null
    lastRun?: {
      status: string
      failedAt?: string | null
      finishedAt: string | null
    } | null
  } = {}
) => {
  host = document.createElement("div")
  document.body.append(host)

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={client}>
        <DeploymentCard
          tenantId={41}
          owner={props.owner === undefined ? owner() : props.owner}
          lastRun={props.lastRun ?? null}
          onFullHistory={() => {}}
        />
      </QueryClientProvider>
    )
  })

  // Settle to a MACROTASK rather than a fixed number of microticks: how many
  // the query layer needs is not this test's business.
  await settle()
}

/** Run to a macrotask, so a query that started on the last click can land. */
const settle = async () => {
  for (let round = 0; round < 5; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

const click = async (label: string) => {
  const button = [...host.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label
  )

  expect(button, `no button labelled ${JSON.stringify(label)}`).toBeTruthy()

  await act(async () => {
    button?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

/**
 * Pick a candidate by id, and prove the pick registered.
 *
 * The options come from a query that is `enabled: panel`, so they do not
 * exist on the tick the opening click returns. Asserting the select's value
 * is what turns "the interaction silently did nothing" into a failure at the
 * line that caused it rather than three assertions later.
 */
const choose = async (id: number) => {
  const select = host.querySelector("select") as HTMLSelectElement

  expect(select, "no select in the open panel").toBeTruthy()

  const option = [...select.options].findIndex((o) => o.value === String(id))

  expect(option, `no option for candidate ${id}`).toBeGreaterThan(-1)

  await act(async () => {
    select.selectedIndex = option
    select.dispatchEvent(new Event("change", { bubbles: true }))
  })

  expect(select.value).toBe(String(id))
}

/** Plain `.value =` never fires React's onChange. */
const type = async (selector: string, value: string) => {
  const field = host.querySelector(selector) as HTMLInputElement

  expect(field, `no field matching ${selector}`).toBeTruthy()

  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set

  await act(async () => {
    setter?.call(field, value)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

beforeEach(() => {
  document.body.innerHTML = ""
  mocks.get.mockReset()
  mocks.put.mockReset()
  mocks.grants.current = ["institutions.read"]
  mocks.get.mockResolvedValue({ data: [] })
  mocks.put.mockResolvedValue({ data: {} })
})

describe("the card as drawn", () => {
  it("draws the kicker, the owner, the pill and the history heading", async () => {
    await render()

    const text = host.textContent ?? ""

    expect(text).toContain("DEPLOYMENT")
    expect(text).toContain("Full change history →")
    expect(text).toContain("t.banda")
    expect(text).toContain("OWNER")
    expect(text).toContain("Deployed with the onboarding wizard")
    expect(text).toContain("Latest changes")
  })

  it("states the gap, in the canvas's words, for a school with no owner", async () => {
    await render({ owner: null })

    const text = host.textContent ?? ""

    expect(text).toContain(
      "Deployed before owners were recorded. Assign one with Transfer ownership once someone takes it on."
    )
    // No owner means no owner row, so no name, no pill and no sub-line.
    expect(text).not.toContain("OWNER")
    expect(text).not.toContain("t.banda")
  })

  /**
   * THE SENTENCE'S OWN INSTRUCTION IS REACHABLE.
   *
   * Asserted on BUTTONS and not on `textContent`, because the drawn sentence
   * itself contains the phrase "Transfer ownership" — a text assertion here
   * passes whether or not the control exists, which is how the dead end this
   * case covers survived being drawn. See the card's note.
   */
  it("offers the control its no-owner sentence names", async () => {
    mocks.grants.current = ["institutions.read", "institutions.update"]

    await render({ owner: null })

    const labels = [...host.querySelectorAll("button")].map((b) =>
      b.textContent?.trim()
    )

    expect(labels).toContain("Transfer ownership")
  })

  it("withholds that control from an account that cannot use it", async () => {
    await render({ owner: null })

    const labels = [...host.querySelectorAll("button")].map((b) =>
      b.textContent?.trim()
    )

    expect(labels).not.toContain("Transfer ownership")
  })
})

describe("the provisioning-failure line", () => {
  it("is absent for a school whose build succeeded", async () => {
    await render({
      lastRun: {
        status: "SUCCEEDED",
        failedAt: null,
        finishedAt: "2026-09-19T08:12:00Z",
      },
    })

    expect(host.textContent ?? "").not.toContain("Provisioning failed")
  })

  it("names the step and points at the tab that can retry it", async () => {
    await render({
      lastRun: {
        status: "FAILED",
        failedAt: "Creating the database",
        finishedAt: "2026-09-19T08:12:00Z",
      },
    })

    const text = host.textContent ?? ""

    expect(text).toContain("Provisioning failed at “Creating the database”")
    expect(text).toContain("Systems Overview → Provisioning")

    /*
     * THE POINTER GOES SOMEWHERE, and to the tab it names. A href of
     * `/platform/overview` alone would land on Tenant Health, making the
     * sentence name a destination it does not reach.
     */
    // `next/link` renders an anchor, so the selector is unchanged.
    const link = host.querySelector("a") as HTMLAnchorElement

    expect(link?.getAttribute("href")).toBe(
      "/platform/overview?tab=provisioning"
    )
  })
})

describe("the transfer panel", () => {
  it("is withheld from an account without institutions.update", async () => {
    await render()

    const labels = [...host.querySelectorAll("button")].map((b) =>
      b.textContent?.trim()
    )

    expect(labels).not.toContain("Transfer ownership")
  })

  it("opens for an account that holds the grant", async () => {
    mocks.grants.current = ["institutions.read", "institutions.update"]

    await render()
    await click("Transfer ownership")

    const text = host.textContent ?? ""

    expect(text).toContain("New owner…")
    expect(text).toContain("Transfer")
  })

  it("refuses an empty draft in the drawn words, and sends nothing", async () => {
    mocks.grants.current = ["institutions.read", "institutions.update"]

    await render()
    await click("Transfer ownership")
    await click("Transfer")

    expect(host.textContent ?? "").toContain("Choose the new owner.")
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it("refuses a reason of spaces, and sends nothing", async () => {
    mocks.grants.current = ["institutions.read", "institutions.update"]
    mocks.get.mockImplementation((path: string) =>
      path.includes("candidates")
        ? Promise.resolve({
            data: [{ id: 9, name: "a.rivera", email: "a.rivera@qhub.io" }],
          })
        : Promise.resolve({ data: [] })
    )

    await render()
    await click("Transfer ownership")
    await settle()

    await choose(9)

    await type('input[type="text"], input:not([type])', "   ")
    await click("Transfer")

    expect(host.textContent ?? "").toContain(
      "Give a reason. It stays on the record."
    )
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it("sends the chosen owner and the TRIMMED reason", async () => {
    mocks.grants.current = ["institutions.read", "institutions.update"]
    mocks.get.mockImplementation((path: string) =>
      path.includes("candidates")
        ? Promise.resolve({
            data: [{ id: 9, name: "a.rivera", email: "a.rivera@qhub.io" }],
          })
        : Promise.resolve({ data: [] })
    )

    await render()
    await click("Transfer ownership")
    await settle()

    await choose(9)

    await type(
      'input[type="text"], input:not([type])',
      "  T. Banda moved to the West Africa team  "
    )
    await click("Transfer")

    expect(mocks.put).toHaveBeenCalledWith(
      "/platform/tenants/41/deployment-owner",
      { ownerId: 9, reason: "T. Banda moved to the West Africa team" },
      { access_token: true }
    )
  })

  it("buys the candidate list only once the panel is open", async () => {
    mocks.grants.current = ["institutions.read", "institutions.update"]

    await render()

    expect(
      mocks.get.mock.calls.some(([path]) => String(path).includes("candidates"))
    ).toBe(false)

    await click("Transfer ownership")

    expect(
      mocks.get.mock.calls.some(([path]) => String(path).includes("candidates"))
    ).toBe(true)
  })
})

describe("Latest changes", () => {
  it("renders four rows at most, newest first, from the shared read", async () => {
    mocks.get.mockImplementation((path: string) =>
      path.includes("candidates")
        ? Promise.resolve({ data: [] })
        : Promise.resolve({
            data: [1, 2, 3, 4, 5, 6].map((n) => ({
              id: n,
              action: "PUBLISH",
              actor: `op${n}`,
              at: `2026-09-${String(10 + n).padStart(2, "0")}T08:12:00Z`,
              entityType: "FeeContract",
              entityId: String(n),
              newValues: null,
              oldValues: null,
            })),
          })
    )

    await render()

    const text = host.textContent ?? ""

    expect(text).toContain("op1")
    expect(text).toContain("op4")
    // Five and six are past the drawn depth.
    expect(text).not.toContain("op5")

    /*
     * THE AUDIT TAB'S OWN DERIVATIONS, not a second description of the same
     * event: `PUBLISH` on a `FeeContract` is "Published the fee contract" and
     * files under "Fees & contract".
     */
    expect(text).toContain("Published the fee contract")
    expect(text).toContain("Fees & contract")
  })

  it("reads the same endpoint the Audit tab reads", async () => {
    await render()

    expect(mocks.get).toHaveBeenCalledWith(
      "/platform/tenants/41/config-history",
      { access_token: true }
    )
  })
})
