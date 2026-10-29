import { describe, expect, it } from "vitest"

import * as drawn from "@/modules/platform-programmes/components/programme-lecturers"

import {
  ADD_A_LECTURER_LINK,
  LECTURER_UNIT_CEILING,
  lecturerDepartment,
  lecturerFigure,
  lecturerSubLineSegments,
  lecturerTeaching,
  lecturerUnitTone,
} from "@/modules/platform-programmes/components/programme-lecturers"
import type { DirectoryPerson } from "@/modules/platform-operations/types"

const aLecturer = (over: Partial<DirectoryPerson> = {}): DirectoryPerson =>
  ({
    id: 9,
    identifier: "UNILAG/STAFF/118",
    name: "Dr. Amina Yusuf",
    email: "amina.yusuf@unilag.edu.ng",
    affiliation: "Microbiology",
    status: null,
    level: null,
    cgpa: null,
    lastActive: null,
    faculty: "Science",
    teachingCount: 3,
    teachingCodes: ["MCB 101", "MCB 102"],
    teachingUnits: 9,
    coordinating: null,
    designation: "Senior Lecturer",
    studentLoad: null,
    mediaCount: null,
    daysSeenThisMonth: null,
    ...over,
  }) as DirectoryPerson

describe("the row's sub-line", () => {
  const text = (person: DirectoryPerson) =>
    lecturerSubLineSegments(person)
      .map((segment) => segment.text)
      .join(" · ")

  /**
   * B109 §1 — the staff number joins the line, between the designation and
   * the email, and it is the only mono segment.
   *
   * IT ARRIVES AS `identifier`, not `staffNumber`: the directory's lecturer
   * branch selects `lecturers.staff_number as identifier` because the same
   * branch serves students, whose identifier is a matric number.
   */
  it("reads designation · staff number · email", () => {
    expect(text(aLecturer())).toBe(
      "Senior Lecturer · UNILAG/STAFF/118 · amina.yusuf@unilag.edu.ng"
    )
  })

  it("sets the staff number in mono, and nothing else", () => {
    const segments = lecturerSubLineSegments(aLecturer())

    expect(segments.filter((s) => s.mono).map((s) => s.text)).toEqual([
      "UNILAG/STAFF/118",
    ])
    expect(segments.filter((s) => !s.mono).map((s) => s.text)).toEqual([
      "Senior Lecturer",
      "amina.yusuf@unilag.edu.ng",
    ])
  })

  /**
   * THE DESIGNATION WAS NOT SERVED UNTIL S8.15, so a row written against an
   * older API has a null there. It drops rather than leading with a dot.
   */
  it("drops an absent designation", () => {
    expect(text(aLecturer({ designation: null }))).toBe(
      "UNILAG/STAFF/118 · amina.yusuf@unilag.edu.ng"
    )
  })

  /**
   * B109 §1 KEEPS THE STAFF NUMBER REQUIRED, so an empty one cannot arrive
   * from the API — but the canvas INVENTS one when its demo row has none
   * (`short + "/SS/" + …`) and production must not. The segment drops, like
   * the other two.
   */
  it("drops an absent staff number rather than inventing one", () => {
    const segments = lecturerSubLineSegments(aLecturer({ identifier: null }))

    expect(segments.map((s) => s.text)).toEqual([
      "Senior Lecturer",
      "amina.yusuf@unilag.edu.ng",
    ])
    expect(segments.some((s) => s.mono)).toBe(false)
  })

  it("drops an absent email", () => {
    expect(text(aLecturer({ email: null }))).toBe(
      "Senior Lecturer · UNILAG/STAFF/118"
    )
  })

  it("answers nothing when it knows nothing", () => {
    expect(
      lecturerSubLineSegments(
        aLecturer({ designation: null, identifier: null, email: null })
      )
    ).toEqual([])
  })

  it("trims each segment rather than drawing a space", () => {
    expect(text(aLecturer({ designation: "  Reader  " }))).toBe(
      "Reader · UNILAG/STAFF/118 · amina.yusuf@unilag.edu.ng"
    )
  })
})

/**
 * B144 §B1's link, which REPLACED B109 §1's read-only card.
 *
 * The card said the console could not add a lecturer and named the school's
 * own portal instead. §B1 withdrew B109 §1 and the card with it, because the
 * console can: "The console has Add lecturer in the drawer's Lecturers tab."
 */
describe("B144 §B1 — the add-a-lecturer link", () => {
  it("is worded exactly as §B1 words it, arrow included", () => {
    expect(ADD_A_LECTURER_LINK).toBe("Add a lecturer in the Lecturers tab →")
  })

  /**
   * THE WITHDRAWN CARD'S SENTENCES MUST NOT COME BACK, and they are named
   * here rather than only deleted: the card told an operator the console
   * could not do a thing the console now does, which is worse than saying
   * nothing. Asserted on this module's whole export surface so a sibling
   * cannot quietly reintroduce them.
   */
  it("keeps none of the withdrawn card's copy", () => {
    const exported = JSON.stringify(
      Object.fromEntries(
        Object.entries(drawn).filter(([, v]) => typeof v === "string")
      )
    )

    expect(exported).not.toContain("Adding lecturers")
    expect(exported).not.toContain("adds lecturers in its own portal")
    expect(exported).not.toContain("Senior Lecturer")
    expect(exported).not.toContain("20 characters")
  })
})

describe("the department column", () => {
  it("reads faculty · department, in the drawn order", () => {
    expect(lecturerDepartment(aLecturer())).toBe("Science · Microbiology")
  })

  /** `affiliation` is the department; a swap would read "Microbiology · Science". */
  it("puts the faculty first", () => {
    expect(lecturerDepartment(aLecturer())).not.toBe("Microbiology · Science")
  })

  it("drops either half when absent", () => {
    expect(lecturerDepartment(aLecturer({ faculty: null }))).toBe(
      "Microbiology"
    )
    expect(lecturerDepartment(aLecturer({ affiliation: null }))).toBe("Science")
  })
})

describe("the teaching column", () => {
  it("lists the course codes", () => {
    expect(lecturerTeaching(aLecturer())).toBe("MCB 101, MCB 102")
  })

  /** The empty case is a sentence, not a blank cell. */
  it("says nothing is assigned when nothing is", () => {
    expect(lecturerTeaching(aLecturer({ teachingCodes: null }))).toBe(
      "Nothing assigned"
    )
    expect(lecturerTeaching(aLecturer({ teachingCodes: [] }))).toBe(
      "Nothing assigned"
    )
  })

  /**
   * THE CLAUSE NAMES THE PROGRAMMES, which is what the server serves them for:
   * it concatenates on a unit separator rather than a comma precisely so a
   * programme name containing one survives for this clause. The canvas renders
   * a COUNT ("Coordinator of 2") because its fixture has no names to hand.
   */
  it("names the programmes a coordinator runs", () => {
    const line = lecturerTeaching(
      aLecturer({ coordinating: ["B.Sc. Microbiology"] })
    )

    expect(line).toBe("Coordinator of B.Sc. Microbiology · MCB 101, MCB 102")
    expect(line).not.toContain("Coordinator of 1")
  })

  it("names more than one", () => {
    expect(
      lecturerTeaching(
        aLecturer({ coordinating: ["B.Sc. Microbiology", "M.Sc. Virology"] })
      )
    ).toBe(
      "Coordinator of B.Sc. Microbiology, M.Sc. Virology · MCB 101, MCB 102"
    )
  })

  /** A programme name containing a comma survives intact, as the server intends. */
  it("keeps a comma inside a programme name", () => {
    expect(
      lecturerTeaching(
        aLecturer({ coordinating: ["Civil Engineering, Structural"] })
      )
    ).toContain("Coordinator of Civil Engineering, Structural ·")
  })

  /** The clause is omitted entirely when they coordinate nothing. */
  it("omits the clause for a non-coordinator", () => {
    expect(lecturerTeaching(aLecturer())).not.toContain("Coordinator")
  })

  /** A coordinator teaching nothing still reads. */
  it("names the programme even with no courses", () => {
    expect(
      lecturerTeaching(
        aLecturer({ coordinating: ["B.Sc. Microbiology"], teachingCodes: [] })
      )
    ).toBe("Coordinator of B.Sc. Microbiology · Nothing assigned")
  })
})

describe("the unit tone", () => {
  /**
   * STRICTLY ABOVE 18. The footnote says "Units turn amber above 18 per
   * session", so 18 itself is inside the normal range — an off-by-one here
   * would amber every fully-loaded lecturer in the school.
   */
  it("leaves exactly the ceiling alone", () => {
    expect(lecturerUnitTone(LECTURER_UNIT_CEILING)).toBe("var(--txt)")
    expect(lecturerUnitTone(18)).toBe("var(--txt)")
  })

  it("ambers above it", () => {
    expect(lecturerUnitTone(19)).toBe("var(--warn)")
  })

  it("leaves a light load alone", () => {
    expect(lecturerUnitTone(0)).toBe("var(--txt)")
    expect(lecturerUnitTone(9)).toBe("var(--txt)")
  })

  /** An unanswered figure is not a heavy one. */
  it("does not amber a null", () => {
    expect(lecturerUnitTone(null)).toBe("var(--txt)")
  })
})

describe("the two mono figures", () => {
  it("prints the number", () => {
    expect(lecturerFigure(3)).toBe("3")
    expect(lecturerFigure(0)).toBe("0")
  })

  /**
   * NULL IS NOT ZERO. The directory serves one shape for both kinds, so these
   * are null for a student; printing "0" would claim a lecturer teaches
   * nothing where the truth is that nothing was answered.
   */
  it("does not print a null as zero", () => {
    expect(lecturerFigure(null)).toBe("—")
    expect(lecturerFigure(null)).not.toBe("0")
  })
})
