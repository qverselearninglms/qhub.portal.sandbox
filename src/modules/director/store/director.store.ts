import { create } from "zustand"
import { devtools } from "zustand/middleware"
import { DirectorStore, DirectorFilter } from "../types/director.types"
import { directorService } from "../services/director.service"
import { errorMessage } from "@/lib/api-error"

const DEFAULT_FILTER: DirectorFilter = {
  faculty: "all",
  department: "all",
  academicYear: "2024/2025",
  semester: "all",
  level: "all",
  status: "all",
  search: "",
}

export const useDirectorStore = create<DirectorStore>()(
  devtools(
    (set, get) => ({
      // ── State ──────────────────────────────────────────────────────────────
      overview: null,
      enrollmentData: [],
      facultyDistribution: [],
      financialSummary: null,
      paymentRecords: [],
      statisticalReport: null,
      filter: DEFAULT_FILTER,
      pagination: { page: 1, pageSize: 20, total: 0 },
      loading: {},
      errors: {},

      // ── Helpers ────────────────────────────────────────────────────────────
      setLoading: (key, value) =>
        set((s) => ({ loading: { ...s.loading, [key]: value } })),

      setError: (key, error) =>
        set((s) => ({ errors: { ...s.errors, [key]: error } })),

      setFilter: (partial) =>
        set((s) => ({
          filter: { ...s.filter, ...partial },
          pagination: { ...s.pagination, page: 1 },
        })),

      resetFilter: () =>
        set({
          filter: DEFAULT_FILTER,
          pagination: { page: 1, pageSize: 20, total: 0 },
        }),

      setPagination: (partial) =>
        set((s) => ({ pagination: { ...s.pagination, ...partial } })),

      // ── Fetch Actions ──────────────────────────────────────────────────────

      // Overview composes 2 independently-mature endpoints (real faculty/
      // program counts and a proposed /users/stats) — allSettled so one
      // unshipped/failing proposed endpoint doesn't blank out the part that
      // is already real. The enrollment trend used to be a third: it read
      // GET /enrollments/trend, a route that does not exist, so it never
      // returned anything and `enrollmentData` was always []. The call is
      // gone (see ../services/director.service.ts) and the value stays [].
      fetchOverview: async () => {
        const { setLoading, setError } = get()
        setLoading("overview", true)
        setError("overview", null)
        const [overviewResult] = await Promise.allSettled([
          directorService.fetchOverview(),
        ])

        if (overviewResult.status === "fulfilled")
          set({ overview: overviewResult.value })
        set({
          enrollmentData: [],
          // Same story as enrollmentData: fetchFacultyDistribution read
          // GET /users/stats, which does not exist, so this was always [].
          facultyDistribution: [],
        })
        if (overviewResult.status === "rejected") {
          setError(
            "overview",
            errorMessage(overviewResult.reason, "Failed to load overview")
          )
        }
        setLoading("overview", false)
      },

      // Same reasoning as fetchOverview — the fees summary (mostly real)
      // and payment records (proposed admin-list shape) are independent
      // enough in maturity that one failing shouldn't blank the other.
      fetchFinancialSummary: async (filter) => {
        const { setLoading, setError } = get()
        setLoading("financial", true)
        setError("financial", null)
        const f = filter ?? get().filter
        const [summaryResult, paymentResult] = await Promise.allSettled([
          directorService.fetchFinancialSummary(f),
          directorService.fetchPaymentRecords(f),
        ])

        if (summaryResult.status === "fulfilled")
          set({ financialSummary: summaryResult.value })
        if (paymentResult.status === "fulfilled") {
          set({
            paymentRecords: paymentResult.value.records,
            pagination: {
              ...get().pagination,
              total: paymentResult.value.total,
            },
          })
        } else {
          set({ paymentRecords: [] })
        }
        if (
          summaryResult.status === "rejected" &&
          paymentResult.status === "rejected"
        ) {
          setError("financial", "Failed to load financial data")
        }
        setLoading("financial", false)
      },

      fetchStatisticalReport: async (filter) => {
        const { setLoading, setError } = get()
        setLoading("statistical", true)
        setError("statistical", null)
        try {
          const f = filter ?? get().filter
          const report = await directorService.fetchStatisticalReport(f)
          set({ statisticalReport: report })
        } catch (err: unknown) {
          setError(
            "statistical",
            errorMessage(err, "Failed to load statistical report")
          )
        } finally {
          setLoading("statistical", false)
        }
      },

      // Grade report data fetching has moved to React Query
      // (../hooks/use-director-grades.ts) — this store still owns the
      // shared `filter` state that screen reads from, but no longer
      // fetches or caches the report itself.
    }),
    { name: "DirectorStore" }
  )
)
