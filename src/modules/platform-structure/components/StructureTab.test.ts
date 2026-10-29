// @vitest-environment happy-dom
import { readFileSync } from "node:fs"
import path from "node:path"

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
 * AND THE CODE BOX, WHICH B142 §2 AND §3 NOW DRAW. It began as a deviation
 * the user sanctioned, because both creates require `code` and the school's
 * own dialogs collect it; §2 then replaced our placeholders, drew a helper
 * line and gave blank and too-long their sentences, and §3 gave the taken
 * code three. What is asserted below is that the EXACT value typed reaches
 * the mutation (nothing derives, uppercases or disambiguates it, as a deleted
 * earlier pass did), that a blank one is now refused HERE in Design's words
 * instead of travelling, that both boxes clear together on success, and that
 * the name's refusal still wins the single error slot.
 *
 * AND THAT NO 422 REACHES THE OPERATOR IN THE SERVER'S WORDS. §3's last line
 * is "Never `message` from the response", so the two tests that used to prove
 * the opposite — rendering "The code field is required." and "The code has
 * already been taken." — now prove it cannot happen.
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

import { codeHelper } from "@/modules/platform-structure/drawn"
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
  /* B142 §4 — the stored name is the whole name. */
  name: "Faculty of Agriculture",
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
    await mount({
      data: [faculty({ name: "Faculty of Law", departments: [] })],
    })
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

  /**
   * THE WHOLE NAME IS COMPARED NOW — B142 §4. This typed "agriculture" and
   * matched, because `typedFacultyName()` normalised both sides to the bare
   * word. §4 compares the stored name as typed, so the duplicate is the whole
   * "faculty of agriculture" — and the case-insensitivity is what is still
   * being asserted here.
   */
  it("refuses a duplicate, whatever its case", async () => {
    await mount()
    await type("Add faculty", "faculty of agriculture")
    await press("Add faculty")

    expect(mocks.addFaculty).not.toHaveBeenCalled()
    expect(text()).toContain("That faculty already exists.")
  })

  /**
   * AND A BARE NAME IS A DIFFERENT FACULTY, which is the behaviour change §4
   * brings rather than an accident of it. Nothing on either host strips a
   * prefix any more, so a school really can hold both — and the console must
   * not refuse the second as a duplicate of the first.
   */
  it("treats a bare name as a different faculty", async () => {
    await mount()
    await type("Add faculty", "Agriculture")
    await type("Faculty code", "AGR2")
    await press("Add faculty")

    expect(mocks.addFaculty.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      name: "Agriculture",
      code: "AGR2",
    })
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
   * THE WHOLE NAME GOES UP, AND THE CODE AS TYPED.
   *
   * The exact value, not "a code was sent": the pass this replaced derived one
   * from the name out of sight, and an assertion that something arrived would
   * have gone green on the derivation too.
   */
  it("sends the whole name and the exact code the operator typed", async () => {
    await mount()
    await type("Add faculty", "Faculty of Law")
    await type("Faculty code", "LAW")
    await press("Add faculty")

    /*
     * "Faculty of Law", NOT "Law" — B142 §4. This assertion was the strip's:
     * `typedFacultyName()` removed the prefix so the stored name stayed bare.
     * §4 overturned that, so the strip is gone and this is the test that
     * catches its return.
     */
    expect(mocks.addFaculty.mock.calls[0]?.[0]).toEqual({
      tenantId: 11,
      name: "Faculty of Law",
      code: "LAW",
    })
  })

  /**
   * UPPERCASED, AND STILL NOT DERIVED — B144 §B3.
   *
   * THIS TEST USED TO ASSERT THE OPPOSITE, and said why: B142 §6 ruled the
   * case was kept as typed, while the school's own write path uppercased —
   * so the same code typed in two places became two codes, and this file
   * recorded the contradiction as Design's to settle. §B3 settled it: "Codes
   * are uppercased on the way in, on both hosts."
   *
   * BOTH HALVES ARE ASSERTED. The box uppercases as you type (§B3's own
   * clause) and the payload is uppercase whatever the box holds — a version
   * that did only the first would send mixed case from a paste the change
   * handler never saw.
   *
   * The last assertion is the deleted derivation's own answer for this name
   * ("Agricultural Economics" → AE): if anything starts deriving again, this
   * is where it shows.
   */
  it("uppercases the code in the box and on the wire, deriving nothing", async () => {
    await mount()
    await type("Add faculty", "Agricultural Economics")
    await type("Faculty code", "agric")

    expect(inputNamed("Faculty code")?.value).toBe("AGRIC")

    await press("Add faculty")

    const sent = mocks.addFaculty.mock.calls[0]?.[0] as { code: string }

    expect(sent.code).toBe("AGRIC")
    expect(sent.code).not.toBe("agric")
    expect(sent.code).not.toBe("AE")
  })

  /** §B3: "any characters up to 10; 'CSC-BSC' stays legal." */
  it("keeps a hyphen, and the ten characters around it", async () => {
    await mount()
    await type("Add faculty", "B.Sc. Computer Science")
    await type("Faculty code", "csc-bsc")
    await press("Add faculty")

    expect((mocks.addFaculty.mock.calls[0]?.[0] as { code: string }).code).toBe(
      "CSC-BSC"
    )
  })

  /**
   * A BLANK CODE IS REFUSED HERE NOW — B142 §2.
   *
   * This test used to assert the opposite, and said why: §6b drew no code
   * field, so there was no sentence for a blank one and the request travelled
   * with an empty code so that Laravel's "The code field is required." could
   * land in the drawn slot. §2 drew "Add a code.", so nothing is sent and the
   * server's English never gets the chance.
   *
   * THE REQUEST NOT BEING MADE IS HALF THE ASSERTION. A version that showed
   * the sentence AND sent the request would look identical on screen.
   */
  it("refuses a blank code in Design's words and sends nothing", async () => {
    await mount()
    await type("Add faculty", "Faculty of Law")
    await press("Add faculty")

    expect(mocks.addFaculty).not.toHaveBeenCalled()
    expect(text()).toContain("Add a code.")
  })

  it("clears the name and the code on success", async () => {
    await mount()
    await type("Add faculty", "Faculty of Law")
    await type("Faculty code", "LAW")
    await press("Add faculty")
    await settle(mocks.addFaculty, "onSuccess")

    expect(inputNamed("Add faculty")?.value).toBe("")
    expect(inputNamed("Faculty code")?.value).toBe("")

    /*
     * THE RENDERED SENTENCE IS UNCHANGED, and that is the point of §4's
     * template edit: "Faculty of" came out of `facultyAdded` and arrived in
     * the stored name instead.
     */
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Faculty of Law added.")
  })

  /**
   * THE TAKEN-CODE REFUSAL IS DRAWN NOW, COMPOSED FROM THE SERVER'S OPERANDS
   * — B142 §3. This used to render the server's `message` verbatim, which was
   * Laravel's "The code has already been taken." and named no holder.
   */
  it("composes the drawn sentence from the refusal's operands", async () => {
    await mount()
    await type("Add faculty", "Faculty of Fine Art")
    await type("Faculty code", "AGR")
    await press("Add faculty")
    await settle(mocks.addFaculty, "onError", {
      status: 422,
      data: {
        message: "Another faculty already uses AGR.",
        error: {
          code: "CODE_ALREADY_USED",
          subject: "faculty",
          value: "AGR",
          holder: "Faculty of Agriculture",
        },
      },
    })

    expect(text()).toContain("AGR is already used by Faculty of Agriculture.")

    /*
     * AND THE SERVER'S OWN SENTENCE IS NOT ON SCREEN. §3: "Never `message`
     * from the response." The envelope carries one and it must not be shown —
     * without this assertion, a component that rendered `message` instead
     * would still contain the holder's name and pass the line above.
     */
    expect(text()).not.toContain("Another faculty already uses AGR.")
  })

  /**
   * AND AN UNMAPPED 422 GETS THE DRAWN CATCH-ALL, never the server's words.
   *
   * This is the half of §3 that is easy to leave out: mapping the one code
   * and letting `envelopeMessage` handle the rest would pass the test above
   * and still put Laravel's English on screen for every other refusal.
   */
  it("shows the drawn catch-all for any other refusal", async () => {
    await mount()
    await type("Add faculty", "Faculty of Law")
    await type("Faculty code", "LAW")
    await press("Add faculty")
    await settle(mocks.addFaculty, "onError", {
      status: 422,
      data: { message: "The name field is required." },
    })

    expect(text()).toContain(
      "That didn't save. Try again, or raise a ticket if it keeps happening."
    )
    expect(text()).not.toContain("The name field is required.")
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

  /** The same as the faculty row, and for the same reason — B142 §2. */
  it("refuses a blank code in Design's words and sends nothing", async () => {
    await mount()
    await type("Add department", "Soil Science")
    await pick("1")
    await press("Add department")

    expect(mocks.addDepartment).not.toHaveBeenCalled()
    expect(text()).toContain("Add a code.")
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
    /* §4 — the prefix is in the stored name, so the rendering is unchanged. */
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Soil Science added to Faculty of Agriculture."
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

  /** B142 §2's placeholders, which replaced the two we had authored. */
  it("draw the drawn placeholders", async () => {
    await mount()

    expect(inputNamed("Faculty code")?.getAttribute("placeholder")).toBe(
      "e.g. SCI"
    )
    expect(inputNamed("Department code")?.getAttribute("placeholder")).toBe(
      "e.g. CSC"
    )
  })

  /**
   * §2's HELPER LINE IS ON SCREEN, under both boxes.
   *
   * It is the only thing that warns an operator the code is permanent before
   * they commit to one — §5 makes the server refuse a change afterwards — so
   * a line that exists in `drawn.ts` and never mounts would ship the refusal
   * with no warning in front of it.
   */
  it("draw the helper line that warns the code is permanent", async () => {
    await mount()

    /*
     * COMPOSED BY THE DRAWN FUNCTION, not retyped here, so the sentence
     * cannot drift between this assertion and the screen. The mount's school
     * is KASU, and §2's line names the school.
     */
    const helper = codeHelper("KASU")

    expect(helper).toContain("can't be changed later")

    /* TWICE — once under each add row, as §2 says ("under both boxes"). */
    expect(text().split(helper).length - 1).toBe(2)
  })

  /** And it names the school, so a school with none still gets the warning. */
  it("stands in for a school with no short name rather than dropping the line", async () => {
    await mount({}, { shortName: undefined })

    expect(text()).toContain(codeHelper(null))
    expect(text()).toContain("can't be changed later")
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

describe("B144 §B3 — the guarantee on the wire", () => {
  /**
   * BOTH PAYLOADS GO THROUGH `codeToSend`, asserted off the shipped source.
   *
   * THIS IS A SOURCE GUARD BECAUSE NOTHING RENDERED CAN TELL. The code box
   * uppercases as you type (§B3's own clause), so by the time a payload is
   * composed the state is already uppercase and `codeToSend` is redundant
   * through every path a test can drive — mutants that deleted it from both
   * mutate calls survived the whole module.
   *
   * The call is kept because the box is where an operator SEES the value and
   * this is the guarantee: a paste the change handler never saw, or a control
   * that set the state directly, would otherwise send mixed case to a column
   * whose uniqueness check assumes uppercase. `codeToSend`'s own behaviour is
   * pinned in `drawn.test.ts`; this is the wiring.
   */
  it("sends both codes through codeToSend and never the raw state", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/modules/platform-structure/components/StructureTab.tsx"
      ),
      "utf8"
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")

    expect(source.match(/code: codeToSend\(/gu)?.length).toBe(2)
    expect(source).not.toContain("code: facultyCodeTyped")
    expect(source).not.toContain("code: departmentCodeTyped")
  })
})
