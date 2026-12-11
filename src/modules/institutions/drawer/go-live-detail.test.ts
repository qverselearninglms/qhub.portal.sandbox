import { describe, expect, it } from "vitest"

import {
  UNEVALUATABLE,
  detailLine,
} from "@/modules/institutions/drawer/go-live-detail"

describe("B207 asks 9 and 10 · the line under a go-live row", () => {
  it("prints the server's reason on a row still to do", () => {
    expect(
      detailLine({ state: "todo", detail: "No verified settlement account." })
    ).toBe("No verified settlement account.")
  })

  it("prints it on a met row too, where there is one", () => {
    /*
     * Ask 10. This is the change from the old rule, which hid every met row's
     * line "so the card stays quiet" — and so threw away a reason the server
     * had written. Row 13's recorded reference used to need a carve-out by
     * key to survive that; now it simply has a detail.
     */
    expect(
      detailLine({ state: "done", detail: "✓ REG-KASU-00001 · settled" })
    ).toBe("✓ REG-KASU-00001 · settled")
  })

  it("draws nothing where the server said nothing", () => {
    // The paired half. A rule that always drew a line would satisfy both
    // cases above and still be wrong here.
    expect(detailLine({ state: "todo", detail: null })).toBeNull()
    expect(detailLine({ state: "done", detail: null })).toBeNull()
  })

  it("falls back only for an unevaluatable row with nothing to say", () => {
    expect(detailLine({ state: "unavailable", detail: null })).toBe(
      UNEVALUATABLE
    )
    expect(detailLine({ state: "unavailable", detail: "   " })).toBe(
      UNEVALUATABLE
    )
  })

  it("lets an unevaluatable row's own reason win over the fallback", () => {
    /*
     * Ask 9, and the whole point of it: "This can't be checked right now."
     * replacing a reason the server actually gave would cost the operator the
     * only words on the row that say what happened.
     */
    expect(
      detailLine({
        state: "unavailable",
        detail: "The gateway did not answer.",
      })
    ).toBe("The gateway did not answer.")
  })
})
