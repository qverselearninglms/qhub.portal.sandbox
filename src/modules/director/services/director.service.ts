/**
 * Director Service
 * ─────────────────────────────────────────────────────────────────────────────
 * Real backend contract per bruno/{user,academic,fee,enrollment}/*.bru and
 * sandbox/MISSING_BACKEND_APIS.md §2.8 (the sole source of truth — see
 * CONVENTIONS.md §13). No `bruno/director/` collection exists, so this module
 * composes real endpoints from the User, Academic, and Fee modules wherever
 * possible instead of inventing bespoke Director endpoints — per §2.8's own
 * recommendation. A handful of genuine aggregates (enrollment trend, revenue
 * trend, faculty/level/gender/designation breakdowns) have no real backing
 * anywhere yet. The ones with no route at all have been removed rather than
 * left calling a designed contract nothing serves — the enrollment trend and
 * the director grade summary; see the per-function notes below. The
 * faculty/level/gender/designation breakdowns went the same way.
 *
 * This paragraph used to end "the breakdowns that ride on /users/stats stay,
 * because that route exists and simply does not carry those fields yet". That
 * was wrong, and it contradicted the note at fetchStatisticalReport below,
 * which is the one that is right: GET /users/stats was never registered on
 * the API at all. Two sentences in one file disagreeing about whether a route
 * exists is how a retired call gets reinstated, so the false one is gone.
 * Those breakdowns now return null and empty arrays, and a figure nobody
 * counted reads "—" rather than 0.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import apiClient from "@/lib/clients/apiClient"
import { usersApi } from "@/services/usersApi"
import { facultiesApi, programsApi } from "@/services/courseStructureApi"
import type {
  Student,
  Tutor,
  StudentQueryFilters,
  UserQueryFilters,
} from "@/types/users"
import {
  DashboardOverview,
  DashboardMetric,
  FinancialSummary,
  PaymentRecord,
  PaymentStatus,
  StatisticalReport,
  StudentRecord,
  TutorRecord,
  DirectorFilter,
} from "../types/director.types"

const AUTH = { access_token: true } as const

// ─── Shared mappers ──────────────────────────────────────────────────────────

function mapInvoiceStatus(status: string): PaymentStatus {
  switch (status) {
    case "PAID":
      return "paid"
    case "PARTIALLY_PAID":
      return "partial"
    case "OVERDUE":
      return "overdue"
    default:
      return "unpaid" // PENDING, CANCELLED, WAIVED
  }
}

function mapStudentStatus(status: string): StudentRecord["status"] {
  switch (status) {
    case "GRADUATED":
      return "graduated"
    case "WITHDRAWN":
      return "withdrawn"
    case "DEFERRED":
      return "deferred"
    default:
      return "active" // ACTIVE, SUSPENDED, RUSTICATED
  }
}

function mapStudentRecord(s: Student): StudentRecord {
  const fullName =
    [s.user.first_name, s.user.last_name].filter(Boolean).join(" ") ||
    s.user.username
  return {
    id: String(s.id),
    matricNumber: s.matric_number,
    fullName,
    email: s.user.email,
    phone: s.user.phone_number ?? "—",
    faculty: s.faculty_name,
    department: s.department_name,
    program: s.program_name,
    level: s.current_level,
    academicYear: s.admission_date
      ? new Date(s.admission_date).getFullYear().toString()
      : "—",
    cgpa: s.current_cgpa ?? 0,
    status: mapStudentStatus(s.status),
    gender: s.gender === "MALE" ? "Male" : "Female",
  }
}

function mapTutorRecord(t: Tutor): TutorRecord {
  const fullName =
    [t.user.first_name, t.user.last_name].filter(Boolean).join(" ") ||
    t.user.username
  return {
    id: String(t.id),
    staffId: t.staff_number,
    fullName,
    email: t.user.email,
    phone: t.user.phone_number ?? "—",
    faculty: t.faculty_name,
    department: t.department_name,
    designation: t.designation,
    status: t.user.is_active ? "active" : "inactive",
  }
}

function facultyNameParam(filter?: DirectorFilter): string | undefined {
  return filter?.faculty && filter.faculty !== "all"
    ? filter.faculty
    : undefined
}

function departmentNameParam(filter?: DirectorFilter): string | undefined {
  return filter?.department && filter.department !== "all"
    ? filter.department
    : undefined
}

// ─── Fees composition (shared by Overview + Financial) ──────────────────────
// Real: GET /fees/reports/outstanding (confirmed shape, grouped by fee type —
// see payment_README.md). GET /fees/reports/summary answers every invoice's
// totals as { invoiceCount, totalInvoiced, totalCollected }
// (ReportController::summary); what was invoiced is what is expected. Both
// are queried in parallel so a failing summary call doesn't sink the whole
// tab — totalExpected/totalCollected fall back to summing the Outstanding
// data (unpaid invoices only) if summary is unavailable.

async function fetchFeesSummaryData(filter?: DirectorFilter): Promise<{
  totalExpected: number
  totalCollected: number
  totalOutstanding: number
  byFeeType: FinancialSummary["byFeeType"]
}> {
  const params: Record<string, unknown> = {
    facultyName: facultyNameParam(filter),
    departmentName: departmentNameParam(filter),
  }

  const [summaryRes, outstandingRes] = await Promise.allSettled([
    apiClient.get<{
      data?: {
        totalInvoiced?: string | number
        totalCollected?: string | number
      }
    }>("/fees/reports/summary", { ...AUTH, params }),
    apiClient.get<{
      data: {
        feeTypeId: number
        feeTypeName: string
        totalInvoiced: string
        totalPaid: string
        totalOutstanding: string
        studentCount: number
      }[]
    }>("/fees/reports/outstanding", { ...AUTH, params }),
  ])

  const byFeeType: FinancialSummary["byFeeType"] =
    outstandingRes.status === "fulfilled"
      ? outstandingRes.value.data.map((r) => ({
          feeTypeId: r.feeTypeId,
          feeType: r.feeTypeName,
          invoiced: Number(r.totalInvoiced),
          paid: Number(r.totalPaid),
          outstanding: Number(r.totalOutstanding),
          studentCount: r.studentCount,
        }))
      : []

  const totalOutstanding = byFeeType.reduce((a, f) => a + f.outstanding, 0)
  const summaryData =
    summaryRes.status === "fulfilled" ? summaryRes.value.data : undefined
  const totalExpected =
    summaryData?.totalInvoiced != null
      ? Number(summaryData.totalInvoiced)
      : byFeeType.reduce((a, f) => a + f.invoiced, 0)
  const totalCollected =
    summaryData?.totalCollected != null
      ? Number(summaryData.totalCollected)
      : byFeeType.reduce((a, f) => a + f.paid, 0)

  return { totalExpected, totalCollected, totalOutstanding, byFeeType }
}

export const directorService = {
  // ── Dashboard Overview ────────────────────────────────────────────────────

  async fetchOverview(): Promise<DashboardOverview> {
    const [statsRes, facultiesRes, programsRes, graduatedRes, feesRes] =
      await Promise.allSettled([
        usersApi.getStats(),
        facultiesApi.list(),
        programsApi.list(),
        usersApi.listStudents({ status: "GRADUATED", limit: 1 }),
        fetchFeesSummaryData(),
      ])

    const stats = statsRes.status === "fulfilled" ? statsRes.value.data : null
    const totalStudents = stats?.total_students ?? 0
    const totalTutors = stats?.total_tutors ?? 0
    const totalFaculties =
      facultiesRes.status === "fulfilled"
        ? facultiesRes.value.data.filter((f) => f.isActive).length
        : 0
    const activePrograms =
      programsRes.status === "fulfilled"
        ? programsRes.value.data.filter((p) => p.isActive).length
        : 0
    const graduatedCount =
      graduatedRes.status === "fulfilled" ? graduatedRes.value.total : 0
    const graduationRate =
      totalStudents > 0
        ? parseFloat(((graduatedCount / totalStudents) * 100).toFixed(1))
        : 0
    const totalRevenue =
      feesRes.status === "fulfilled" ? feesRes.value.totalCollected : 0
    const pendingPayments =
      feesRes.status === "fulfilled" ? feesRes.value.totalOutstanding : 0

    // No historical snapshot exists anywhere for any of these KPIs (see
    // DashboardMetric's comment) — cards show the real current value only,
    // no fabricated "vs last period" trend.
    const metrics: DashboardMetric[] = [
      { label: "Total Students", value: totalStudents, icon: "users" },
      { label: "Total Tutors", value: totalTutors, icon: "book-open" },
      {
        label: "Total Revenue",
        value: `₦${(totalRevenue / 1_000_000).toFixed(1)}M`,
        icon: "banknote",
      },
      {
        label: "Outstanding Fees",
        value: `₦${(pendingPayments / 1_000_000).toFixed(1)}M`,
        icon: "alert-circle",
      },
      {
        label: "Active Programs",
        value: activePrograms,
        icon: "graduation-cap",
      },
      {
        label: "Graduation Rate",
        value: `${graduationRate}%`,
        icon: "trending-up",
      },
    ]

    return {
      totalStudents,
      totalTutors,
      totalRevenue,
      pendingPayments,
      activePrograms,
      totalFaculties,
      graduationRate,
      metrics,
    }
  },

  // fetchEnrollmentData — retired. It called GET /enrollments/trend?months=,
  // the time-series designed in MISSING_BACKEND_APIS.md §2.8.
  // routes/api/enrollment.php registers the attendance prefix, /student/{id},
  // /offering/{id}, /bulk, the index, store, show and /{id}/drop — no
  // aggregate of any kind — so the call always 404d. The only page that read
  // it, /director/dashboard, is redirected to the portal's Overview by
  // src/lib/legacy/routeMap.ts; the store now leaves `enrollmentData` empty,
  // which is the value it already held every time this call failed.

  // fetchFacultyDistribution — retired, for the same reason as
  // fetchEnrollmentData above. It read `byFaculty` off GET /users/stats, a
  // "proposed extension" of a route that was itself never built: /users/stats
  // is absent from all 1008 routes the API prints, and
  // `git log -S'users/stats' -- routes/` is empty. Unlike its neighbours this
  // one had no allSettled of its own, so it threw on every call; the store's
  // allSettled absorbed it and `facultyDistribution` was always []. The only
  // page that read it, /director/dashboard, is redirected to the portal's
  // Overview by src/lib/legacy/routeMap.ts. The store now leaves the value [],
  // which is what it already held every time this call failed.

  // ── Financial ─────────────────────────────────────────────────────────────

  async fetchFinancialSummary(
    filter?: DirectorFilter
  ): Promise<FinancialSummary> {
    const { totalExpected, totalCollected, totalOutstanding, byFeeType } =
      await fetchFeesSummaryData(filter)
    const collectionRate =
      totalExpected > 0
        ? parseFloat(((totalCollected / totalExpected) * 100).toFixed(1))
        : 0

    // GET /fees/reports/collections-trend (ReportController::collectionsTrend):
    // one row a month, oldest first, in integer minor units (kobo) of one
    // currency, NGN unless asked otherwise. The chart reads naira, so each
    // amount is divided by 100 here. `expected` is null while nothing
    // measures a monthly target, and stays null — an unmeasured figure is
    // never 0. Degrades to an empty chart rather than sinking the whole tab
    // if the call fails.
    let monthlyTrend: FinancialSummary["monthlyTrend"] = []
    try {
      const res = await apiClient.get<{
        data: {
          month: string
          collected: number
          expected: number | null
          currency: string
        }[]
      }>("/fees/reports/collections-trend", { ...AUTH, params: { months: 12 } })
      monthlyTrend = res.data.map((row) => ({
        month: row.month,
        collected: row.collected / 100,
        expected: row.expected === null ? null : row.expected / 100,
      }))
    } catch {
      monthlyTrend = []
    }

    return {
      totalExpected,
      totalCollected,
      totalOutstanding,
      collectionRate,
      byFeeType,
      monthlyTrend,
    }
  },

  // Real endpoint (GET /fees/invoices, fee_README.md), but the admin list
  // response shape (student/faculty/department nesting) is only confirmed
  // for the student-scoped `/fees/invoices/my` variant — see §2.8 for the
  // exact shape requested. `facultyName`/`departmentName`/`level` filters are
  // proposed additions alongside the confirmed `status`/`feeTypeId`/
  // `sessionId`/`studentId`.
  async fetchPaymentRecords(
    filter?: DirectorFilter
  ): Promise<{ records: PaymentRecord[]; total: number }> {
    const params: Record<string, unknown> = {
      facultyName: facultyNameParam(filter),
      departmentName: departmentNameParam(filter),
      level:
        filter?.level && filter.level !== "all"
          ? Number(filter.level)
          : undefined,
      search: filter?.search || undefined,
      page: 1,
      limit: 100,
    }

    const res = await apiClient.get<{
      data: {
        id: number
        amount: string
        amountPaid: string
        dueDate: string
        status: string
        paidAt?: string | null
        feeType?: { name: string }
        session?: { name: string } | null
        student?: {
          id: number
          matricNumber: string
          facultyName?: string
          departmentName?: string
          programName?: string
          level?: number
          user?: { firstName: string | null; lastName: string | null }
        }
      }[]
      meta: { total: number; page: number; limit: number }
    }>("/fees/invoices", { ...AUTH, params })

    const records: PaymentRecord[] = res.data.map((inv) => {
      const student = inv.student
      const fullName =
        [student?.user?.firstName, student?.user?.lastName]
          .filter(Boolean)
          .join(" ") || "—"
      const amount = Number(inv.amount)
      const amountPaid = Number(inv.amountPaid)
      return {
        id: String(inv.id),
        studentId: student ? String(student.id) : "",
        studentName: fullName,
        matricNumber: student?.matricNumber ?? "—",
        faculty: student?.facultyName ?? "—",
        department: student?.departmentName ?? "—",
        program: student?.programName ?? "—",
        level: student?.level ?? 0,
        feeType: inv.feeType?.name ?? "—",
        academicYear: inv.session?.name ?? "—",
        amount,
        amountPaid,
        balance: amount - amountPaid,
        status: mapInvoiceStatus(inv.status),
        paymentDate: inv.paidAt ?? undefined,
        dueDate: inv.dueDate,
      }
    })

    return { records, total: res.meta.total }
  },

  // ── Statistical Reports ───────────────────────────────────────────────────

  async fetchStatisticalReport(
    filter?: DirectorFilter
  ): Promise<StatisticalReport> {
    const facultyName = facultyNameParam(filter)
    const departmentName = departmentNameParam(filter)
    const level =
      filter?.level && filter.level !== "all" ? Number(filter.level) : undefined

    const studentFilters: StudentQueryFilters = {
      search: filter?.search || undefined,
      level,
      faculty_name: facultyName,
      department_name: departmentName,
      limit: 100,
    }
    const tutorFilters: UserQueryFilters = {
      search: filter?.search || undefined,
      faculty_name: facultyName,
      department_name: departmentName,
      limit: 50,
    }

    const [studentsRes, tutorsRes] = await Promise.allSettled([
      usersApi.listStudents(studentFilters),
      usersApi.listTutors(tutorFilters),
    ])

    const students =
      studentsRes.status === "fulfilled"
        ? studentsRes.value.data.map(mapStudentRecord)
        : []
    const totalStudents =
      studentsRes.status === "fulfilled" ? studentsRes.value.total : 0
    const tutors =
      tutorsRes.status === "fulfilled"
        ? tutorsRes.value.data.map(mapTutorRecord)
        : []
    const totalTutors =
      tutorsRes.status === "fulfilled" ? tutorsRes.value.total : 0

    return {
      students,
      tutors,
      totalStudents,
      totalTutors,
      // INSTITUTION-WIDE BREAKDOWNS: NOT MEASURED, AND NOW SAYING SO.
      //
      // These three read GET /users/stats, which the API has never
      // registered. allSettled meant the rejection was invisible: `stats` was
      // null on every single load of /director/scholars — a page that IS
      // reachable, unlike this file's other retired calls — and all three
      // fell to their defaults.
      //
      // The gender default was the harmful one. `{ male: 0, female: 0 }` is a
      // measurement, and the page drew it as one: two stat tiles reporting
      // ZERO male and ZERO female students institution-wide, for a figure
      // nobody had counted. The page already carried the right fallback
      // (`?? "—"`) and it could never fire — a non-null object makes
      // `.male.toLocaleString()` return the string "0", and "0" is not
      // nullish. Returning null is what puts the drawn "—" back within reach.
      //
      // The call is gone rather than repointed, following fetchEnrollmentData
      // and fetchGradeReport. There is no equivalent to point at:
      // api/v1/institution/overview exists but serves none of these fields.
      studentsByLevel: [],
      studentsByGender: null,
      tutorsByDesignation: [],
    }
  },

  // ── Grade Reports — retired ───────────────────────────────────────────────
  //
  // fetchGradeReport called GET /results/reports/director-grade-summary, the
  // contract designed in sandbox/result/missing_grade_apis.readme.md §8. That
  // route was never built: routes/api/result.php has no `reports` prefix at
  // all, so every call 404d.
  //
  // It has no equivalent under another path either. The one real grades list,
  // GET /results/grades, filters on studentId/courseId/semesterId/status only
  // and pages at 100 rows — it cannot answer a faculty/department/programme
  // question, which is the whole of what this report is. So the call is gone
  // rather than repointed, and /director/grades now reads "—" for every
  // figure until a real aggregate exists to put there.
}
