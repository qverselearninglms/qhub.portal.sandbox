// ─── Grading Schemes Service ────────────────────────────────────────────────
//
// Read-only, and pointed at the route the API actually registers.
//
// This file used to call a proposed `/grading-schemes` contract (see
// sandbox/schema-moodel-sync-refactor/api-v2.md §"Grading Schemes" and
// sandbox/MISSING_BACKEND_APIS.md). routes/api.php mounts routes/api/
// academic.php under prefix('academic'), and academic.php registers exactly
// one grading-scheme route: GET /academic/grading-schemes. There is no POST
// /grading-schemes and no POST /grading-schemes/{id}/scales, so all three of
// the old calls 404d on every institution.
//
// `list()` is therefore repointed at GET /academic/grading-schemes — the same
// route the programme setup wizard already reads (see
// modules/program-setup/services/program-setup.service.ts:25). `create()` and
// `addScale()` are gone; see the retirement note at the foot of this file.
//
// Does not touch the already-real `GET /results/grade-scales`
// (grades.service.ts's getGradeScales) — that endpoint keeps serving the
// institution's default scheme's scales exactly as before.

import apiClient, { createApiQueryOptions } from "@/lib/clients/apiClient"
import type { GradingScheme, GradingSchemeType } from "../types/grades.types"

const AUTH = { access_token: true } as const

/**
 * What GradingSchemeController::index actually puts on the wire.
 *
 * It names the discriminator `type`, not `schemeType`, and carries neither
 * `isActive` nor `gradeScales` — so mapGradingScheme renames the one and
 * leaves the other two undefined rather than inventing a value for them.
 * `maxGradePoint`, `showsGpa` and `hasClassification` are also on the wire;
 * nothing on this surface draws them, so they are not mapped through.
 */
interface RawGradingScheme {
  id: number
  name: string
  type: GradingSchemeType
  passMark: number | null
  caWeightPercent: number | null
  examWeightPercent: number | null
}

function mapGradingScheme(raw: RawGradingScheme): GradingScheme {
  return {
    id: raw.id,
    name: raw.name,
    schemeType: raw.type,
    passMark: raw.passMark,
    caWeightPercent: raw.caWeightPercent,
    examWeightPercent: raw.examWeightPercent,
  }
}

export const gradingSchemesApi = {
  async list(): Promise<GradingScheme[]> {
    const res = await apiClient.get<{ data: RawGradingScheme[] }>(
      "/academic/grading-schemes",
      AUTH
    )
    return res.data.map(mapGradingScheme)
  },
}

// ── Retired: the two writes this module used to make ──────────────────────
//
// create() posted to `/grading-schemes` and addScale() posted to
// `/grading-schemes/{schemeId}/scales`. Neither route exists, and neither is
// an oversight: GradingSchemeController's own docblock says "Read-only for
// now: the three system schemes are seeded at provisioning and editing their
// bands is a separate concern from choosing one for a programme, which is all
// the setup wizard needs."
//
// There is no equivalent under another path to repoint them at, so they are
// gone rather than repointed — together with the two dialogs they were the
// only caller of (GradingSchemeFormDialog, AddScaleDialog) and the buttons
// that opened them. See the note in _components/shells/GradingSchemes.tsx.

// ── Query keys ────────────────────────────────

export const gradingSchemesKeys = {
  all: ["grading-schemes"] as const,
  list: () => [...gradingSchemesKeys.all, "list"] as const,
}

// ── Query options ─────────────────────────────

export const gradingSchemesQueryOptions = {
  list: () =>
    createApiQueryOptions({
      queryKey: gradingSchemesKeys.list(),
      queryFn: () => gradingSchemesApi.list(),
    }),
}
