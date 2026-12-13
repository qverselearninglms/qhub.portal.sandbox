// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiClientError } from "@/lib/clients/apiClient"

/**
 * THE IDENTITY CARD MOUNTED — what a press actually sends, and what the
 * operator is told when it comes back refused.
 *
 * WHY THIS FILE EXISTS BESIDE `ShortNameCard.test.ts`. That suite renders the
 * card with `renderToStaticMarkup`, so it can assert everything the card DRAWS
 * and nothing it DOES: no handler fires, and `draft` is always null. Mutation
 * scoring made the gap concrete — three mutants survived the whole static
 * suite, every one of them behind a click:
 *
 *   * the rescue button sending the DERIVED name instead of the in-use
 *     segment (the label was pinned; the handler was not);
 *   * the typed confirmation's answer being ignored, so a declined dialog
 *     wrote anyway;
 *   * a cleared field being told what the shape is rather than what is
 *     missing, since clearing it needs a draft.
 *
 * The sentences stay in `ShortNameCard.test.ts`. This file presses things.
 */
const mocks = vi.hoisted(() => ({
  /** Every value `confirm.mutate` was called with, in order. */
  wrote: [] as string[],
  /** What the typed-confirmation dialog answers. */
  agrees: { current: false },
  /** The dialog's request, so its copy and its `ready` can be exercised. */
  asked: [] as Array<Record<string, unknown>>,
  post: vi.fn(),
  read: {
    current: {
      shortName: null as string | null,
      derived: "UN",
      confirmed: false,
      confirmedAt: null as string | null,
      statementCount: 3,
      lockApplies: true,
      inUse: "UON",
    },
  },
}))

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: mocks.read.current, isLoading: false }),
  /*
   * A `useMutation` THIN ENOUGH TO SEE THROUGH. It records what `mutate` was
   * handed and runs the real `mutationFn`, so the assertions below are about
   * the card's own wiring rather than about this stub.
   */
  useMutation: (options: {
    mutationFn: (value: string) => unknown
    onMutate?: () => void
    onError?: (error: unknown) => void
    onSuccess?: (saved: unknown) => void
  }) => ({
    isPending: false,
    mutate: (value: string) => {
      mocks.wrote.push(value)
      options.onMutate?.()
      Promise.resolve(options.mutationFn(value)).then(
        (saved) => options.onSuccess?.(saved),
        (error) => options.onError?.(error)
      )
    },
  }),
  useQueryClient: () => ({
    setQueryData: vi.fn(),
    invalidateQueries: vi.fn(),
  }),
}))

vi.mock("@/lib/clients/apiClient", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/clients/apiClient")>()

  return {
    ...actual,
    default: { post: mocks.post, get: vi.fn() },
  }
})

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => (request: Record<string, unknown>) => {
    mocks.asked.push(request)

    return Promise.resolve(mocks.agrees.current)
  },
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { ShortNameCard } from "@/modules/institutions/drawer/ShortNameCard"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  mocks.wrote.length = 0
  mocks.asked.length = 0
  mocks.agrees.current = false
  mocks.post.mockReset()
  mocks.post.mockResolvedValue({ shortName: "UON" })
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

async function mount(read: Partial<typeof mocks.read.current> = {}) {
  mocks.read.current = { ...mocks.read.current, ...read }

  await act(async () => {
    root.render(<ShortNameCard tenantId={7} school="University of Nairobi" />)
  })
}

function pressing(label: string): HTMLButtonElement {
  const button = [...host.querySelectorAll("button")].find((candidate) =>
    (candidate.textContent ?? "").includes(label)
  )

  if (!button) {
    const seen = [...host.querySelectorAll("button")].map((b) => b.textContent)
    throw new Error(`no button saying ${label} — saw ${JSON.stringify(seen)}`)
  }

  return button as HTMLButtonElement
}

/**
 * React tracks an input's value on the node, so assigning `.value` and firing
 * `input` is swallowed as a no-op. The prototype setter is the documented way
 * round it, and is how this repo's other mounted field tests type.
 */
async function type(value: string) {
  const field = host.querySelector("input") as HTMLInputElement
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  )?.set

  await act(async () => {
    setter?.call(field, value)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

describe("the rescue press", () => {
  const nairobi = {
    shortName: null,
    derived: "UN",
    confirmed: false,
    statementCount: 3,
    lockApplies: true,
    inUse: "UON",
  }

  /*
   * THE VALUE THE DOCUMENTS CARRY, NOT THE ONE THE NAME IMPLIES. A mutation
   * that swapped this handler to the derived name survived the whole static
   * suite: the label was pinned, and the label is not what gets sent.
   */
  it("sends the segment the statements already carry", async () => {
    await mount(nairobi)

    await act(async () => {
      pressing("Use UON").click()
    })

    expect(mocks.wrote).toEqual(["UON"])
    expect(mocks.wrote).not.toContain("UN")
    expect(mocks.post).toHaveBeenCalledWith(
      "/platform/tenants/7/short-name",
      { shortName: "UON" },
      { access_token: true }
    )
  })

  /*
   * AND IT ASKS NOTHING FIRST — B208 Q6. The value being confirmed is the one
   * those statements already carry, so nothing diverges and there is nothing
   * to warn about.
   */
  it("opens no dialog", async () => {
    await mount(nairobi)

    await act(async () => {
      pressing("Use UON").click()
    })

    expect(mocks.asked).toHaveLength(0)
    expect(mocks.wrote).toEqual(["UON"])
  })
})

describe("the stood-down press", () => {
  const addis = {
    shortName: null,
    derived: "AAU",
    confirmed: false,
    statementCount: 4,
    lockApplies: false,
    inUse: "A.A.U",
  }

  /*
   * THE DECLINED DIALOG WRITES NOTHING. A mutant that ignored the answer —
   * `if (agreed !== undefined)` in place of `if (agreed)` — survived the
   * static suite, because a dialog nobody opens cannot be declined.
   */
  it("writes nothing when the operator backs out", async () => {
    mocks.agrees.current = false
    await mount(addis)

    await act(async () => {
      pressing("Use AAU").click()
    })

    expect(mocks.asked).toHaveLength(1)
    expect(mocks.wrote).toEqual([])
    expect(mocks.post).not.toHaveBeenCalled()
  })

  it("writes once the operator agrees", async () => {
    mocks.agrees.current = true
    await mount(addis)

    await act(async () => {
      pressing("Use AAU").click()
    })

    expect(mocks.wrote).toEqual(["AAU"])
  })

  /*
   * WHAT THE DIALOG IS ASKED FOR, checked against the drawn copy rather than
   * re-stated: the title names the school, the body quotes both references,
   * and `ready` holds the affirmative shut until the name is typed.
   */
  it("asks with the drawn copy and an armed-on-match field", async () => {
    mocks.agrees.current = true
    await mount(addis)

    await act(async () => {
      pressing("Use AAU").click()
    })

    const request = mocks.asked[0] as {
      title: string
      body: string
      label: string
      field: { ready: (typed: string) => boolean }
    }

    expect(request.title).toBe(
      "Use AAU on University of Nairobi's statements from now on?"
    )
    expect(request.body).toContain("RS-A.A.U-202610")
    expect(request.body).toContain("RS-AAU-202611")
    expect(request.label).toBe("Use AAU")
    expect(request.field.ready("AAU")).toBe(true)
    expect(request.field.ready("aau")).toBe(true)
    expect(request.field.ready("AA")).toBe(false)
  })
})

describe("the drawn refusal line", () => {
  const editable = {
    shortName: null,
    derived: "KSU",
    confirmed: false,
    statementCount: 0,
    lockApplies: false,
    inUse: "",
  }

  /*
   * A CLEARED FIELD IS TOLD WHAT IS MISSING, not what the shape is — MI:8097
   * draws two messages and the lift had collapsed them into one. Needs a
   * draft, so the static suite could never reach it.
   */
  it("says what is missing when the field is cleared", async () => {
    await mount(editable)
    await type("")

    expect(host.textContent).toContain("Enter a short name.")
    expect(host.textContent).not.toContain(
      "Use 2–20 capital letters or numbers."
    )
  })

  it("says what the shape is when the value has the wrong one", async () => {
    await mount(editable)
    await type("K")

    expect(host.textContent).toContain("Use 2–20 capital letters or numbers.")
    expect(host.textContent).not.toContain("Enter a short name.")
  })

  /*
   * AND THE FIELD ITSELF IS MARKED — MI:8099 `snBrd`. The border and the line
   * are one predicate in the card, and this is what makes that worth saying:
   * without it, dropping the border leaves every other assertion green.
   */
  it("marks the field while it is refused, and only then", async () => {
    await mount(editable)
    const field = host.querySelector("input") as HTMLInputElement
    /*
     * READ OFF THE `style` ATTRIBUTE, not `style.border`. happy-dom parses the
     * shorthand `1px solid var(--neg)` into longhands and leaves
     * `style.border` as the bare "1px solid", so an assertion on the shorthand
     * is false whatever the colour is. The attribute is what ships.
     */
    const marked = () => (field.getAttribute("style") ?? "").includes("--neg")

    expect(marked()).toBe(false)
    expect(field.getAttribute("aria-invalid")).toBeNull()

    await type("K")

    expect(marked()).toBe(true)
    expect(field.getAttribute("aria-invalid")).toBe("true")

    await type("KASU")

    expect(marked()).toBe(false)
    expect(field.getAttribute("aria-invalid")).toBeNull()
  })

  it("says neither once the value is a short name", async () => {
    await mount(editable)
    await type("KASU")

    expect(host.textContent).not.toContain("Enter a short name.")
    expect(host.textContent).not.toContain(
      "Use 2–20 capital letters or numbers."
    )
  })

  /*
   * AND THE SERVER'S OWN REFUSAL LANDS HERE TOO — B208 Q4. It names the other
   * school, which this screen cannot see, so it is the one refusal that has to
   * come back from the write. `short-name-invalidation.test.ts` pins that it
   * is no longer handed to a toast; this pins where it goes instead.
   */
  it("renders the write's refusal under the field", async () => {
    /*
     * THE SENTENCE TRAVELS IN THE ENVELOPE, not in `.message` — `apiWords`
     * (api-error.ts:50) reads `envelopeOf(error)?.message` then `data.message`
     * then `data.error`, and falls back only when all three are empty. An
     * `ApiClientError` built with the sentence as its JS message alone renders
     * the generic last resort, which is how this fixture was wrong first.
     */
    mocks.post.mockRejectedValue(
      new ApiClientError("Conflict", undefined, 409, {
        success: false,
        message: "KASU is already used by Kaduna State University.",
      })
    )
    await mount(editable)

    await act(async () => {
      pressing("Use KSU").click()
    })

    expect(host.textContent).toContain(
      "KASU is already used by Kaduna State University."
    )
  })
})
