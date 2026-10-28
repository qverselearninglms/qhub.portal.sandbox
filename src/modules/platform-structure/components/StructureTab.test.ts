// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * FACULTIES & DEPARTMENTS, MOUNTED — B139 §6b, `Programmes.dc.html:37-58`.
 *
 * The sentences themselves are asserted without a DOM in `drawn.test.ts`.
 * What only a mount shows is which of them reach the screen, that the two
 * empty states draw, that Remove is withheld on a faculty with departments,
 * what each control actually sends, and that a server refusal is rendered in
 * the server's words rather than from a copy kept here.
 *
 * AND THE ONE CONTROL THE CANVAS DOES NOT DRAW. Each add row carries a Code
 * box — a deviation the user sanctioned, because both creates require `code`
 * and the school's own dialogs collect it. What is asserted below is that the
 * EXACT value typed reaches the mutation (nothing derives, uppercases or
 * disambiguates it, as a deleted earlier pass did), that a blank one is NOT
 * refused here but travels so the server's words can land in the drawn slot,
 * that both boxes clear together on success, and that the drawn refusals still
 * run first.
 *
 * Mounted for real rather than matched against its own source: a component can
 * hold the right string and still throw on mount, and a regex over the file
 * would go green either way. `createElement`, so there is no JSX in here.
 */
const mocks = vi.hoisted(() => ({
  structure: vi.fn(),
  addFaculty: vi.fn(),
  addDepartment: vi.fn(),
  removeFaculty: vi.fn(),
  setActive: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock("@/modules/platform-structure/hooks/use-tenant-structure", () => ({
  useTenantStructure: () => mocks.structure(),
}))

vi.mock("@/modules/platform-structure/hooks/use-structure-mutations", () => ({
  useCreateFaculty: () => ({ mutate: mocks.addFaculty, isPending: false }),
  useCreateDepartment: () => ({
    mutate: mocks.addDepartment,
    isPending: false,
  }),
  useRemoveFaculty: () => ({ mutate: mocks.removeFaculty, isPending: false }),
  useSetDepartmentActive: () => ({
    mutate: mocks.setActive,
    isPending: false,
  }),
}))

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

import { StructureTab } from "@/modules/platform-structure/components/StructureTab"

/** The shape `TenantStructureService::read()` answers. */
const department = (over: Record<string, unknown> = {}) => ({
  id: 10,
  name: "Agricultural Economics",
  code: "AE",
  isActive: true,
  programmes: 2,
  ...over,
})

const faculty = (over: Record<string, unknown> = {}) => ({
  id: 1,
  name: "Agriculture",
  code: "AGR",
  isActive: true,
  departments: [department()],
  ...over,
})

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  mocks.structure.mockReturnValue({
    data: [faculty()],
    isPending: false,
    isError: false,
    error: null,
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

async function mount(
  answer: Record<string, unknown> = {},
  props: { tenantId?: number; shortName?: string } = {}
) {
  if (Object.keys(answer).length > 0) {
    mocks.structure.mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      ...answer,
    })
  }

  await act(async () => {
    root.render(
      createElement(StructureTab, { tenantId: 11, shortName: "KASU", ...props })
    )
  })
}

const text = () => host.textContent ?? ""

const buttonNamed = (name: string) =>
  Array.from(host.querySelectorAll("button")).find(
    (button) => (button.textContent ?? "").trim() === name
  )

const press = async (name: string) => {
  await act(async () => {
    buttonNamed(name)?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

const inputNamed = (label: string) =>
  host.querySelector<HTMLInputElement>(`input[aria-label='${label}']`)

/**
 * Every inline declaration on an element except the ones named — so two boxes
 * can be compared on everything but the sizing that makes one narrower.
 *
 * Read off the element rather than off the component's source: the style
 * objects are spread at render time, and a token changed in a copy of `FIELD`
 * would read identically in the file and differently here.
 */
const declarationsExcept = (
  element: HTMLElement,
  ignore: string[]
): Record<string, string> => {
  const out: Record<string, string> = {}

  for (let index = 0; index < element.style.length; index += 1) {
    const property = element.style.item(index)

    if (!ignore.includes(property)) {
      out[property] = element.style.getPropertyValue(property)
    }
  }

  return out
}

/** The flex/width properties the code box is allowed to differ on. */
const SIZING = [
  "flex",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "width",
  "min-width",
]

/**
 * TYPED THROUGH THE PROTOTYPE SETTER, which is what the sign-in page's own
 * suite established and explains: React patches `value` on a mounted input to
 * track what it last rendered, so a plain `el.value = x` moves the tracker as
 * well as the field and the change looks, to React, like nothing at all — the
 * state never moves and every refusal below would read as an empty field.
 * Going through the prototype leaves the tracker stale, as a keystroke does.
 */
const type = async (label: string, value: string) => {
  const input = inputNamed(label)
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!

  await act(async () => {
    if (input !== null) {
      setter.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    }
  })
}

/** The same, for the one select — a `<select>` has the same tracker. */
const pick = async (value: string) => {
  const select = host.querySelector<HTMLSelectElement>("select")
  const setter = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    "value"
  )!.set!

  await act(async () => {
    if (select !== null) {
      setter.call(select, value)
      select.dispatchEvent(new Event("change", { bubbles: true }))
    }
  })
}

/** The last options a `mutate` call carried, so a success can be simulated. */
const settle = async (
  call: { mock: { calls: unknown[][] } },
  outcome: "onSuccess" | "onError",
  payload?: unknown
) => {
  const options = call.mock.calls[0]?.[1] as Record<
    string,
    ((value?: unknown) => void) | undefined
  >

  await act(async () => {
    options?.[outcome]?.(payload)
  })
}

describe("before a school is chosen", () => {
  it("asks for one, as both sibling tabs do", async () => {
    await mount({}, { tenantId: undefined })

    expect(text()).toContain("Choose an institution")
  })
})

describe("while the read is in flight", () => {
  it("draws the canvas's own loading line and nothing else", async () => {
    await mount({ isPending: true, data: undefined })

    expect(text()).toBe("Loading…")
  })
})

describe("when the read fails", () => {
  /**
   * NOT AN EMPTY SCHOOL. Both empty states are assertions — "no faculties
   * yet", "no departments yet" — and drawing either over a refusal would tell
   * an operator to add what is already there.
   */
  it("says the server's words and draws neither empty state", async () => {
    await mount({
      isError: true,
      data: undefined,
      error: {
        status: 403,
        data: { message: "Your role can't see this." },
      },
    })

    expect(text()).toBe("Your role can't see this.")
    expect(text()).not.toContain("No faculties yet")
    expect(text()).not.toContain("No departments yet")
  })
})

describe("the two cards", () => {
  it("draws both drawn sentences, character for character", async () => {
    await mount()

    expect(text()).toContain(
      "Use KASU's own names. A faculty with departments can't be removed."
    )
    expect(text()).toContain(
      "Every programme sits in a department. An inactive one stays on its programmes but can't be chosen for new ones."
    )
  })

  it("names the school from the prop, not from a default", async () => {
    await mount({}, { shortName: "Kano Poly" })

    expect(text()).toContain("Use Kano Poly's own names.")
  })

  it("draws the four drawn column heads", async () => {
    await mount()

    for (const column of ["DEPARTMENT", "FACULTY", "PROGRAMMES", "STATUS"]) {
      expect(text()).toContain(column)
    }
  })

  /** §6b: the prefix is added on display, and the count sits under it. */
  it("dresses a faculty and counts its departments", async () => {
    await mount()

    expect(text()).toContain("Faculty of Agriculture")
    expect(text()).toContain("1 department")
  })

  it("draws a department row with its faculty and programme count", async () => {
    await mount()

    expect(text()).toContain("Agricultural Economics")
    expect(text()).toContain("Faculty of Agriculture")
    expect(text()).toContain("Active")
  })
})

describe("the empty states", () => {
  it("draws both when the school has no structure at all", async () => {
    await mount({ data: [] })

    expect(text()).toContain("No faculties yet. Add the first one below.")
    expect(text()).toContain(
      "No departments yet — programmes can't be created until there's one."
    )
  })

  /** A school with a faculty and nothing in it draws only the second. */
  it("draws only the departments one once a faculty exists", async () => {
    await mount({ data: [faculty({ departments: [] })] })

    expect(text()).not.toContain("No faculties yet")
    expect(text()).toContain(
      "No departments yet — programmes can't be created until there's one."
    )
  })

  it("draws neither once a department exists", async () => {
    await mount()

    expect(text()).not.toContain("No faculties yet")
    expect(text()).not.toContain("No departments yet")
  })
})

describe("Remove", () => {
  /** §6b: "A faculty can be removed only while it has no departments." */
  it("is withheld while the faculty has a department", async () => {
    await mount()

    expect(buttonNamed("Remove")).toBeUndefined()
  })

  it("is offered once the faculty is empty", async () => {
    await mount({ data: [faculty({ departments: [] })] })

    expect(buttonNamed("Remove")).toBeDefined()
  })

  it("sends the school and the faculty", async () => {
    await mount({ data: [faculty({ id: 4, departments: [] })] })
    await press("Remove")

    expect(mocks.removeFaculty.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      facultyId: 4,
    })
  })

  it("names the faculty in the drawn toast", async () => {
    await mount({ data: [faculty({ name: "Law", departments: [] })] })
    await press("Remove")
    await settle(mocks.removeFaculty, "onSuccess")

    expect(mocks.toastSuccess).toHaveBeenCalledWith("Faculty of Law removed.")
  })

  /**
   * THE REFUSAL IS THE SERVER'S, WORD FOR WORD.
   *
   * The count this card drew is stale the moment somebody else adds a
   * department, so the 409 is the authority — and this module keeps no copy of
   * its sentence to compose from the code.
   */
  it("renders the server's refusal rather than a copy of it", async () => {
    await mount({ data: [faculty({ departments: [] })] })
    await press("Remove")
    await settle(mocks.removeFaculty, "onError", {
      status: 409,
      data: {
        message: "A faculty with departments can't be removed.",
        error: { code: "FACULTY_HAS_DEPARTMENTS", departments: 3 },
      },
    })

    expect(mocks.toastError).toHaveBeenCalledWith(
      "A faculty with departments can't be removed."
    )
  })
})

describe("the Active/Inactive toggle", () => {
  it("sends false for a department that is on", async () => {
    await mount()
    await press("Active")

    expect(mocks.setActive.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      departmentId: 10,
      isActive: false,
    })
  })

  it("sends true for one that is off", async () => {
    await mount({
      data: [faculty({ departments: [department({ isActive: false })] })],
    })
    await press("Inactive")

    expect(mocks.setActive.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      departmentId: 10,
      isActive: true,
    })
  })

  /** §6b's second toast — the one that says the programmes stayed put. */
  it("reassures about the programmes when it goes inactive", async () => {
    await mount()
    await press("Active")
    await settle(mocks.setActive, "onSuccess")

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Agricultural Economics made inactive. Existing programmes keep it."
    )
  })

  it("says the other direction in the canvas's words", async () => {
    await mount({
      data: [faculty({ departments: [department({ isActive: false })] })],
    })
    await press("Inactive")
    await settle(mocks.setActive, "onSuccess")

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Agricultural Economics made active."
    )
  })
})

describe("adding a faculty", () => {
  it("refuses an empty name in the card's own slot, and sends nothing", async () => {
    await mount({ data: [] })
    await press("Add faculty")

    expect(mocks.addFaculty).not.toHaveBeenCalled()
    expect(text()).toContain("Enter the faculty's name.")
  })

  it("refuses a duplicate", async () => {
    await mount()
    await type("Add faculty", "agriculture")
    await press("Add faculty")

    expect(mocks.addFaculty).not.toHaveBeenCalled()
    expect(text()).toContain("That faculty already exists.")
  })

  /** A code typed does not buy a blank name a request. */
  it("still refuses a blank name in Design's words with a code typed", async () => {
    await mount({ data: [] })
    await type("Faculty code", "LAW")
    await press("Add faculty")

    expect(mocks.addFaculty).not.toHaveBeenCalled()
    expect(text()).toContain("Enter the faculty's name.")
  })

  /**
   * THE NAME GOES UP BARE AND THE CODE GOES UP AS TYPED.
   *
   * The exact value, not "a code was sent": the pass this replaced derived one
   * from the name out of sight, and an assertion that something arrived would
   * have gone green on the derivation too.
   */
  it("sends the stripped name and the exact code the operator typed", async () => {
    await mount()
    await type("Add faculty", "Faculty of Law")
    await type("Faculty code", "LAW")
    await press("Add faculty")

    expect(mocks.addFaculty.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      name: "Law",
      code: "LAW",
    })
  })

  /**
   * NOT NORMALISED AND NOT DERIVED. The second assertion is the deleted
   * derivation's own answer for this name ("Agricultural Economics" → AE):
   * if anything starts deriving again, this is where it shows.
   */
  it("sends a lower-case code unchanged and derives nothing from the name", async () => {
    await mount()
    await type("Add faculty", "Agricultural Economics")
    await type("Faculty code", "agric")
    await press("Add faculty")

    const sent = mocks.addFaculty.mock.calls[0]?.[0] as { code: string }

    expect(sent.code).toBe("agric")
    expect(sent.code).not.toBe("AE")
  })

  /**
   * A BLANK CODE IS NOT REFUSED HERE. §6b has no sentence for a field it does
   * not draw, so none is written: the request goes with an empty code, and the
   * server's own refusal is what the drawn slot shows.
   */
  it("sends a blank code rather than refusing it, and renders the server's words", async () => {
    await mount()
    await type("Add faculty", "Law")
    await press("Add faculty")

    expect(mocks.addFaculty).toHaveBeenCalledTimes(1)
    expect(mocks.addFaculty.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      name: "Law",
      code: "",
    })
    /* Nothing of ours was said about the code before the request. */
    expect(text()).not.toMatch(/code/i)

    await settle(mocks.addFaculty, "onError", {
      status: 422,
      data: { message: "The code field is required." },
    })

    expect(text()).toContain("The code field is required.")
  })

  it("clears the name and the code on success", async () => {
    await mount()
    await type("Add faculty", "Law")
    await type("Faculty code", "LAW")
    await press("Add faculty")
    await settle(mocks.addFaculty, "onSuccess")

    expect(inputNamed("Add faculty")?.value).toBe("")
    expect(inputNamed("Faculty code")?.value).toBe("")
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Faculty of Law added.")
  })

  /** The taken-code refusal is the server's too, in the same slot. */
  it("puts a server refusal in the same slot", async () => {
    await mount()
    await type("Add faculty", "Law")
    await type("Faculty code", "AGR")
    await press("Add faculty")
    await settle(mocks.addFaculty, "onError", {
      status: 422,
      data: { message: "The code has already been taken." },
    })

    expect(text()).toContain("The code has already been taken.")
  })
})

describe("adding a department", () => {
  it("asks for a faculty first when the school has none", async () => {
    await mount({ data: [] })
    await press("Add department")

    expect(mocks.addDepartment).not.toHaveBeenCalled()
    expect(text()).toContain(
      "Add a faculty first — every department sits in one."
    )
  })

  it("asks for the name second", async () => {
    await mount()
    await press("Add department")

    expect(text()).toContain("Enter the department's name.")
  })

  it("asks which faculty third", async () => {
    await mount()
    await type("Add department", "Soil Science")
    await press("Add department")

    expect(mocks.addDepartment).not.toHaveBeenCalled()
    expect(text()).toContain("Choose the faculty it belongs to.")
  })

  it("refuses a duplicate within the chosen faculty", async () => {
    await mount()
    await type("Add department", "agricultural economics")
    await pick("1")
    await press("Add department")

    expect(mocks.addDepartment).not.toHaveBeenCalled()
    expect(text()).toContain("That department already exists in this faculty.")
  })

  /** A code typed does not buy an unchosen faculty a request either. */
  it("still asks which faculty, in Design's words, with a code typed", async () => {
    await mount()
    await type("Add department", "Soil Science")
    await type("Department code", "SSC")
    await press("Add department")

    expect(mocks.addDepartment).not.toHaveBeenCalled()
    expect(text()).toContain("Choose the faculty it belongs to.")
  })

  it("sends the faculty, the name and the exact code typed", async () => {
    await mount()
    await type("Add department", "Soil Science")
    await type("Department code", "SSC")
    await pick("1")
    await press("Add department")

    expect(mocks.addDepartment.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      facultyId: 1,
      name: "Soil Science",
      code: "SSC",
    })
  })

  /** The same as the faculty row: no client refusal, the server's words. */
  it("sends a blank code rather than refusing it, and renders the server's words", async () => {
    await mount()
    await type("Add department", "Soil Science")
    await pick("1")
    await press("Add department")

    expect(mocks.addDepartment).toHaveBeenCalledTimes(1)
    expect(mocks.addDepartment.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      facultyId: 1,
      name: "Soil Science",
      code: "",
    })

    await settle(mocks.addDepartment, "onError", {
      status: 422,
      data: { message: "The code field is required." },
    })

    expect(text()).toContain("The code field is required.")
  })

  /**
   * `:240` — the name clears and the faculty stays chosen. THE CODE CLEARS
   * WITH THE NAME: it is per-department and unique, so one left behind is the
   * next row's "already taken".
   */
  it("clears the name and the code, keeps the faculty, and toasts both names", async () => {
    await mount()
    await type("Add department", "Soil Science")
    await type("Department code", "SSC")
    await pick("1")
    await press("Add department")
    await settle(mocks.addDepartment, "onSuccess")

    expect(inputNamed("Add department")?.value).toBe("")
    expect(inputNamed("Department code")?.value).toBe("")
    expect(host.querySelector("select")?.value).toBe("1")
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Soil Science added to the Faculty of Agriculture."
    )
  })

  /** `:238` — the select says which of two things is wrong. */
  it("offers the faculties, or says to add one first", async () => {
    await mount()

    expect(
      Array.from(host.querySelectorAll("option")).map((o) => o.textContent)
    ).toEqual(["Choose a faculty", "Faculty of Agriculture"])

    await mount({ data: [] })

    expect(
      Array.from(host.querySelectorAll("option")).map((o) => o.textContent)
    ).toEqual(["Add a faculty first"])
  })
})

describe("the two code boxes", () => {
  /**
   * THE SANCTIONED DEVIATION IS A DEVIATION IN ONE RESPECT ONLY.
   *
   * The box reuses the add row's own `FIELD` object and differs from the name
   * box beside it on sizing alone — no new token, radius, padding or
   * font-size, and no `outline: none`, which two repo-wide sweeps hold at zero
   * and the drawn markup carries.
   */
  it("reuse the name box's declarations, differing only on sizing", async () => {
    await mount()

    const facultyName = inputNamed("Add faculty")!
    const facultyCode = inputNamed("Faculty code")!
    const departmentName = inputNamed("Add department")!
    const departmentCode = inputNamed("Department code")!

    expect(declarationsExcept(facultyCode, SIZING)).toEqual(
      declarationsExcept(facultyName, SIZING)
    )
    expect(declarationsExcept(departmentCode, SIZING)).toEqual(
      declarationsExcept(departmentName, SIZING)
    )

    /* And the sizing is the only thing that differs at all. */
    expect(facultyCode.style.flex).not.toBe(facultyName.style.flex)
    expect(facultyCode.style.outline).toBe("")
    expect(departmentCode.style.outline).toBe("")
  })

  /** Name first, on the one row, in both cards. */
  it("sit after the name box in both add rows", async () => {
    await mount()

    const labels = Array.from(host.querySelectorAll("input")).map((input) =>
      input.getAttribute("aria-label")
    )

    expect(labels).toEqual([
      "Add faculty",
      "Faculty code",
      "Add department",
      "Department code",
    ])
  })

  /**
   * CAPPED AT THE COLUMN'S TEN, so the schema's own `max(10)` can never fire
   * from this surface — a ZodError carries no sentence, and the slot would
   * fall back to "That change did not save." for a refusal with no words.
   */
  it("cap the typed code at the column's ten characters", async () => {
    await mount()

    expect(inputNamed("Faculty code")?.getAttribute("maxlength")).toBe("10")
    expect(inputNamed("Department code")?.getAttribute("maxlength")).toBe("10")
  })

  /** The two code boxes carry the authored placeholders and nothing else. */
  it("draw the authored placeholders", async () => {
    await mount()

    expect(inputNamed("Faculty code")?.getAttribute("placeholder")).toBe(
      "e.g. AGR"
    )
    expect(inputNamed("Department code")?.getAttribute("placeholder")).toBe(
      "e.g. AEC"
    )
  })
})

describe("the controls themselves", () => {
  /**
   * The canvas draws every one of these as a clickable `<div>` or `<span>`.
   * This repo holds that at zero, and holds inline `outline: none` at zero
   * too — the focus ring is the sheet's.
   */
  it("are real buttons with an inherited font and no inline outline", async () => {
    await mount({ data: [faculty({ departments: [] })] })

    const buttons = Array.from(host.querySelectorAll("button"))

    expect(buttons.length).toBeGreaterThan(2)

    for (const button of buttons) {
      expect(button.tagName).toBe("BUTTON")
      expect(button.getAttribute("type")).toBe("button")
      expect(button.style.fontFamily).not.toBe("")
      expect(button.style.outline).toBe("")
    }

    for (const field of Array.from(
      host.querySelectorAll("input, select")
    ) as HTMLElement[]) {
      expect(field.style.outline).toBe("")
    }
  })

  /** The STATUS cell IS the toggle, so it carries the pressed state. */
  it("reports the department's state on the toggle", async () => {
    await mount()

    expect(buttonNamed("Active")?.getAttribute("aria-pressed")).toBe("true")
  })
})
