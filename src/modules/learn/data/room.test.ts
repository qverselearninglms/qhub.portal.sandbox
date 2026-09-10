import { describe, expect, it } from "vitest"

import {
  hostInitials,
  hostTag,
  offLine,
} from "@/modules/learn/components/LiveRoom"

/**
 * What the room says about who is teaching it, and about the audio.
 *
 * Both carry a rule that is easy to lose: an absent name must never become an
 * invented person, and the card must never claim audio is fine while the
 * browser has it paused.
 */
describe("naming the host", () => {
  it("initials the name the ticket carried", () => {
    expect(hostInitials("Folake Adeyemi")).toBe("FA")
    expect(hostTag("Folake Adeyemi")).toBe("Folake Adeyemi · host")
  })

  it("takes only the first two, however many names there are", () => {
    expect(hostInitials("Ada Chidinma Nwosu Okeke")).toBe("AC")
  })

  it("names the ROLE when the ticket carried no name", () => {
    // The hardcoded "Dr. F. Adeyemi" used to ship to every institution. An
    // absent name is a real case and it must not become a person.
    expect(hostTag("")).toBe("Your lecturer · host")
    expect(hostTag("   ")).toBe("Your lecturer · host")
  })

  it("draws an em dash rather than initials of nothing", () => {
    expect(hostInitials("")).toBe("—")
    expect(hostInitials("   ")).toBe("—")
  })
})

describe("the video-off line", () => {
  it("says audio continues while it does", () => {
    expect(offLine("Folake Adeyemi", false)).toBe(
      "Folake Adeyemi · camera is off — audio continues"
    )
  })

  it("never says audio continues while the browser has paused it", () => {
    // The one sentence this card must not show: it is the difference between
    // a camera being off and nothing working at all.
    const line = offLine("Folake Adeyemi", true)

    expect(line).toBe(
      "Folake Adeyemi · camera is off — audio is paused by your browser"
    )
    expect(line).not.toContain("audio continues")
  })

  it("drops the name and its separator when there is none", () => {
    expect(offLine("", false)).toBe("camera is off — audio continues")
  })
})
