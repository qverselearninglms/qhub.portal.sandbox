// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { ModuleNotEnabled } from "@/modules/learn/components/ModuleNotEnabled"
import { learnModuleNotice } from "@/modules/learn/data/moduleGate"

/**
 * The student app's isn't-enabled card, mounted in a document.
 *
 * The copy is pinned in `moduleGate.test.ts`; what only a mount can prove is
 * that the card puts it on screen and that it offers NO control — neither
 * drawn card has one, and a student is not the person who asks QHub to switch
 * a module on.
 */

const SCHOOL = "University of Lagos"

let host: HTMLDivElement

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
})

afterEach(() => {
  host.remove()
})

function mount(element: ReactElement): void {
  const root = createRoot(host)
  act(() => {
    root.render(element)
  })
}

describe("the Payments card", () => {
  it("draws the drawn sentences and nothing to click", () => {
    const notice = learnModuleNotice("payments", SCHOOL)
    if (notice === null) throw new Error("the Payments notice is drawn")

    mount(<ModuleNotEnabled notice={notice} />)

    expect(host.textContent).toContain("Payments aren't available here yet")
    expect(host.textContent).toContain(
      "Your invoices and receipts are with the bursary."
    )
    expect(host.querySelector("button")).toBeNull()
  })
})

describe("the Accommodation card", () => {
  it("draws the drawn sentences and nothing to click", () => {
    const notice = learnModuleNotice("acc", SCHOOL)
    if (notice === null) throw new Error("the Accommodation notice is drawn")

    mount(<ModuleNotEnabled notice={notice} />)

    expect(host.textContent).toContain("Accommodation isn't available here yet")
    expect(host.textContent).toContain("go to the Student Affairs hall office.")
    expect(host.querySelector("button")).toBeNull()
  })
})
