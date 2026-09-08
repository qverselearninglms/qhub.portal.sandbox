import { describe, expect, it } from "vitest"

import {
  lecturer,
  meta,
  toCourse,
  toCourses,
} from "@/modules/learn/data/courses"
import type { WireEnrollment } from "@/services/enrollmentsApi"

const teacher = (firstName: string, lastName: string) => ({
  lecturer: { staffNumber: "UNILAG/STAFF/0091", user: { firstName, lastName } },
})

const enrolment = (over: Partial<WireEnrollment> = {}): WireEnrollment => ({
  id: 1,
  offeringId: 2,
  semesterId: 1,
  status: "ENROLLED",
  enrolledAt: "2026-09-06T00:53:43.000000Z",
  droppedAt: null,
  offering: {
    course: {
      id: 1,
      code: "CSC101",
      title: "Introduction to Computing",
      creditUnits: 3,
    },
    lecturers: [teacher("Folake", "Adeyemi")],
  },
  ...over,
})

describe("the course a student actually opens", () => {
  it("takes its identity from the enrolment, not a fixture", () => {
    const c = toCourse(enrolment())

    expect(c.code).toBe("CSC101")
    expect(c.title).toBe("Introduction to Computing")
    expect(c.lecturer).toBe("Folake Adeyemi")
  })

  it("carries the code the grades response uses, exactly", () => {
    // Load-bearing: the course's Grades tab matches on this string. The two
    // responses agreed as "CSC101" when checked against the live API, and a
    // space or a case difference would put every course back on em dashes.
    expect(toCourse(enrolment()).code).toBe("CSC101")
    expect(toCourse(enrolment()).code).not.toBe("CSC 101")
  })

  it("never claims progress, because nothing measures it", () => {
    // Q99. Null is not zero: zero is a measurement, and the ring and the bar
    // have drawn unmeasured forms for exactly this.
    const c = toCourse(enrolment())

    expect(c.percent).toBeNull()
    expect(c.percent).not.toBe(0)
  })

  it("carries no modules, because nothing stores one", () => {
    // The fixture asserted "Module 1 — Foundations · 4 lessons · complete"
    // for every student in the estate. No table, route or Moodle mirror holds
    // a module, a lesson or a lesson page.
    expect(toCourse(enrolment()).modules).toEqual([])
  })

  it("carries no note, because nothing counts what is left", () => {
    expect(toCourse(enrolment()).note).toBe("")
  })
})

describe("who teaches it", () => {
  it("names every lecturer rather than picking one arbitrarily", () => {
    // The enrolment carries no primary-lecturer flag and no guaranteed order,
    // so taking [0] would name one of two teachers by accident of ordering.
    const c = toCourse(
      enrolment({
        offering: {
          course: {
            id: 1,
            code: "CSC101",
            title: "Introduction to Computing",
            creditUnits: 3,
          },
          lecturers: [
            teacher("Folake", "Adeyemi"),
            teacher("Ibrahim", "Lawal"),
          ],
        },
      })
    )

    expect(c.lecturer).toBe("Folake Adeyemi · Ibrahim Lawal")
  })

  it("says nothing at all where nobody is assigned", () => {
    const c = toCourse(
      enrolment({
        offering: {
          course: {
            id: 1,
            code: "CSC101",
            title: "Introduction to Computing",
            creditUnits: 3,
          },
          lecturers: [],
        },
      })
    )

    expect(c.lecturer).toBe("")
    expect(c.meta).toBe("3 credit units")
  })

  it("drops a lecturer whose name is blank rather than printing a gap", () => {
    expect(
      lecturer(
        enrolment({
          offering: {
            course: { id: 1, code: "X", title: "X", creditUnits: 1 },
            lecturers: [teacher("", ""), teacher("Folake", "Adeyemi")],
          },
        })
      )
    ).toBe("Folake Adeyemi")
  })
})

describe("the header's meta line", () => {
  it("states the lecturer and the credit units", () => {
    expect(meta(enrolment())).toBe("Folake Adeyemi · 3 credit units")
  })

  it("agrees with itself on one unit", () => {
    const one = enrolment({
      offering: {
        course: {
          id: 1,
          code: "GST101",
          title: "Use of English",
          creditUnits: 1,
        },
        lecturers: [teacher("Folake", "Adeyemi")],
      },
    })

    expect(meta(one)).toBe("Folake Adeyemi · 1 credit unit")
  })

  it("drops the units clause rather than printing a zero", () => {
    const none = enrolment({
      offering: {
        course: {
          id: 1,
          code: "GST101",
          title: "Use of English",
          creditUnits: 0,
        },
        lecturers: [teacher("Folake", "Adeyemi")],
      },
    })

    expect(meta(none)).toBe("Folake Adeyemi")
  })
})

describe("which enrolments become courses", () => {
  it("keeps only the ones the student is actually on", () => {
    const rows = [
      enrolment(),
      enrolment({ id: 2, status: "DROPPED" }),
      enrolment({ id: 3, status: "WITHDRAWN" }),
    ]

    expect(toCourses(rows)).toHaveLength(1)
  })

  it("returns an empty list for a student enrolled on nothing", () => {
    // The case the old `?? COURSES[0]!` could never produce and the page
    // therefore never handled.
    expect(toCourses([])).toEqual([])
  })
})
