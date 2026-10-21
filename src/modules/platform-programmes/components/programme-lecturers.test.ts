import { describe, expect, it } from "vitest"

import {
  LECTURER_UNIT_CEILING,
  lecturerDepartment,
  lecturerFigure,
  lecturerSubLine,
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
  it("reads rank · email", () => {
    expect(lecturerSubLine(aLecturer())).toBe(
      "Senior Lecturer · amina.yusuf@unilag.edu.ng"
    )
  })

  /**
   * THE RANK WAS NOT SERVED UNTIL THIS SESSION, so every row written against
   * an older API has a null there. It drops rather than printing "· email".
   */
  it("drops an absent rank", () => {
    const line = lecturerSubLine(aLecturer({ designation: null }))

    expect(line).toBe("amina.yusuf@unilag.edu.ng")
    expect(line.startsWith("·")).toBe(false)
  })

  it("drops an absent email", () => {
    expect(lecturerSubLine(aLecturer({ email: null }))).toBe("Senior Lecturer")
  })

  it("is empty when it knows neither", () => {
    expect(lecturerSubLine(aLecturer({ designation: null, email: null }))).toBe(
      ""
    )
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
