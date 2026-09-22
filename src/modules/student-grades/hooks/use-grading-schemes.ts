"use client"

import { useQuery } from "@tanstack/react-query"
import { gradingSchemesQueryOptions } from "../services/grading-schemes.service"

// useCreateGradingScheme and useAddGradingSchemeScale are gone with the two
// calls behind them — POST /grading-schemes and POST /grading-schemes/{id}/
// scales are not registered, and GradingSchemeController is read-only by
// design. See services/grading-schemes.service.ts.

export function useGradingSchemes() {
  return useQuery({
    ...gradingSchemesQueryOptions.list(),
    staleTime: 5 * 60 * 1000,
  })
}
