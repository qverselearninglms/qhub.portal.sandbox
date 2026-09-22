"use client"

import { motion } from "framer-motion"
import { Layers, Loader2, Settings2 } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import EmptyState from "@/components/custom/EmptyState"
import StatusBadge from "@/components/custom/StatusBadge"
import { useGradingSchemes } from "../../hooks/use-grading-schemes"
import type { GradingSchemeType } from "../../types/grades.types"

interface GradingSchemesPageProps {
  /** Still accepted by the shell; nothing on this page reads it now. */
  canManage?: boolean
}

const SCHEME_TYPE_BADGE: Record<
  GradingSchemeType,
  { label: string; variant: "success" | "info" | "purple" }
> = {
  CREDIT_WEIGHTED_GPA: { label: "Credit-Weighted GPA", variant: "success" },
  SIMPLE_AVERAGE: { label: "Simple Average", variant: "info" },
  PASS_FAIL: { label: "Pass / Fail", variant: "purple" },
}

// The institution's grading schemes, as GET /academic/grading-schemes serves
// them. A Program opts into one via `gradingSchemeId` in the programme setup
// wizard; leaving it unset keeps today's institution-default GPA behavior.
//
// This page no longer writes. "New Scheme" (both copies), the per-scheme
// "Add" scale button and the two dialogs behind them were the only callers of
// POST /grading-schemes and POST /grading-schemes/{id}/scales, routes
// routes/api/academic.php never registered — GradingSchemeController is
// read-only by design, the three system schemes being seeded at provisioning.
// The buttons 404d wherever they were pressed, so they are gone rather than
// repointed; there is no write endpoint to repoint them at.
//
// Two things the controller does not serialise are therefore left undrawn
// rather than filled in: `isActive` (the Inactive pill only draws on an
// explicit `false`, so an absent field does not brand every scheme inactive)
// and `gradeScales` (the Scales block draws only when scales actually
// arrive — claiming "No scales yet." for a scheme whose scales are simply not
// on the wire would be a false statement, not a degraded one).
//
// The strap line under the heading went with the buttons: "Configure how each
// Program is graded …" promised configuration this page can no longer do.
export default function GradingSchemesPage(_props: GradingSchemesPageProps) {
  const { data, isLoading } = useGradingSchemes()

  const schemes = data ?? []

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-start justify-between gap-3"
      >
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Grading Schemes
          </h2>
        </div>
      </motion.div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : schemes.length === 0 ? (
        <EmptyState icon={Settings2} title="No grading schemes yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {schemes.map((scheme, index) => (
            <motion.div
              key={scheme.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card>
                <CardContent className="space-y-3 pt-6">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {scheme.name}
                      </p>
                      <StatusBadge
                        {...SCHEME_TYPE_BADGE[scheme.schemeType]}
                        dot
                      />
                    </div>
                    {scheme.isActive === false && (
                      <StatusBadge label="Inactive" variant="destructive" dot />
                    )}
                  </div>

                  {scheme.schemeType !== "CREDIT_WEIGHTED_GPA" && (
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      {scheme.passMark !== null && (
                        <span>Pass mark: {scheme.passMark}</span>
                      )}
                      {scheme.caWeightPercent !== null && (
                        <span>CA {scheme.caWeightPercent}%</span>
                      )}
                      {scheme.examWeightPercent !== null && (
                        <span>Exam {scheme.examWeightPercent}%</span>
                      )}
                    </div>
                  )}

                  {scheme.gradeScales && scheme.gradeScales.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                          <Layers size={12} /> Scales
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {scheme.gradeScales.map((s) => (
                          <span
                            key={s.id}
                            className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground"
                          >
                            {s.grade} ({s.minScore}–{s.maxScore})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
