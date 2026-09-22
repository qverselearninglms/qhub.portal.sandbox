// Nothing is left to show here. This page's list came from GET /moodle-sync/
// assessments/my — a route routes/api/moodle_sync.php never registered. The
// institution-wide GET /moodle-sync/assessments is not an equivalent: it is
// the admin's browse over the whole Moodle mirror, not this student's own
// papers. The page is redirected to the student app's Quizzes & exams by
// src/lib/legacy/routeMap.ts, so no reader reaches this; the file stays only
// because routeMap.test.ts enumerates the pages on disk against the map.
export default function MyAssessmentsPage() {
  return null
}
