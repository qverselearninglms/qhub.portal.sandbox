import { create } from "zustand"

/** The console's four tabs — B218 §2.9 cut release 1 to exactly these. */
export type AlumniOfficeTab = "mem" | "evt" | "req" | "set"

interface AlumniUiState {
  tab: AlumniOfficeTab
  setTab: (tab: AlumniOfficeTab) => void

  /** Which event the composer is open on — null when it is closed. */
  composingEventId: number | null
  composingNew: boolean
  openComposer: (eventId: number | null) => void
  closeComposer: () => void
}

/**
 * UI state only.
 *
 * Nothing that came from the API lives here — CONVENTIONS.md §4 puts server
 * data in the React Query cache, and the office's lists are all served whole
 * by writes that would go stale the moment a copy sat in a second store.
 */
export const useAlumniUi = create<AlumniUiState>((set) => ({
  tab: "req",
  setTab: (tab) => set({ tab }),

  composingEventId: null,
  composingNew: false,

  openComposer: (eventId) =>
    set({ composingEventId: eventId, composingNew: eventId === null }),

  closeComposer: () => set({ composingEventId: null, composingNew: false }),
}))
