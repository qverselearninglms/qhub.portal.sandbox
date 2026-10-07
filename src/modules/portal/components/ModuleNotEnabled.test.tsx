// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { ModuleNotEnabled } from "@/modules/portal/components/ModuleNotEnabled"
import { portalModuleNotice } from "@/modules/portal/data/moduleGate"

/**
 * The isn't-enabled card, mounted in a document.
 *
 * The copy is pinned in `moduleGate.test.ts`; what only a mount can prove is
 * that the card puts it on screen, that the one card drawn with a button has a
 * REAL button a keyboard can reach — the canvas draws a div with an onClick —
 * and that pressing it hands back the pre-filled ticket rather than an empty
 * composer (README B75 GATING: "the portal offers a pre-filled support
 * ticket").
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

describe("the Accommodation card", () => {
  it("draws the heading and the sentence", () => {
    const notice = portalModuleNotice("acc", SCHOOL)
    if (notice === null) throw new Error("the Accommodation notice is drawn")

    mount(<ModuleNotEnabled notice={notice} onRaiseTicket={() => {}} />)

    expect(host.textContent).toContain(
      "Accommodation isn't enabled for University of Lagos"
    )
    expect(host.textContent).toContain(
      "Raise a support ticket naming “Accommodation & hostels”"
    )
  })

  it("offers the button as a button, and hands back the drawn ticket", () => {
    const notice = portalModuleNotice("acc", SCHOOL)
    if (notice === null) throw new Error("the Accommodation notice is drawn")

    const raised: { subject: string; body: string }[] = []
    mount(
      <ModuleNotEnabled
        notice={notice}
        onRaiseTicket={(ticket) => raised.push(ticket)}
      />
    )

    const button = host.querySelector("button")
    expect(button?.textContent).toBe("Raise a support ticket")

    act(() => {
      button?.click()
    })

    expect(raised).toEqual([
      {
        subject: "Enable Accommodation & hostels",
        body: "Please switch on the Accommodation & hostels module for University of Lagos (it needs Fee payments on).",
      },
    ])
  })
})

describe("the Instalments card", () => {
  it("draws its own sentences and NO control", () => {
    const notice = portalModuleNotice("inst", SCHOOL)
    if (notice === null) throw new Error("the Instalments notice is drawn")

    mount(<ModuleNotEnabled notice={notice} onRaiseTicket={() => {}} />)

    expect(host.textContent).toContain(
      "Instalment plans aren't enabled for University of Lagos"
    )
    expect(host.textContent).toContain(
      "Raise a support ticket naming “Installment plans”."
    )
    // The sentence tells the reader to raise a ticket; the canvas draws no
    // button on this card, and a control nobody drew is not added.
    expect(host.querySelector("button")).toBeNull()
  })
})
