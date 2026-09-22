import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Assessment Detail",
}

// Nothing is left to show here. This page rendered AssessmentDetailView, whose
// only read was GET /moodle-sync/assessments/{id} — a route routes/api/
// moodle_sync.php never registered, and one with no equivalent elsewhere. The
// page itself is redirected to the student app's Quizzes & exams by
// src/lib/legacy/routeMap.ts, so no reader reaches this; the file stays only
// because routeMap.test.ts enumerates the pages on disk against the map.
export default function AssessmentDetailPage() {
  return null
}
