"use client"

import { useEffect, useRef } from "react"
import { motion } from "framer-motion"
import gsap from "gsap"
import { Hash } from "lucide-react"
import SectionCard from "@/components/custom/SectionCard"
import { useGradeScales } from "../../hooks/use-grades-data"

// What this page used to show, and why it no longer does.
//
// The stats cards, the Grade Distribution / Program Performance / GPA Trend
// charts and the Top Performers list were the only callers of GET
// /results/dashboard, /results/grades/distribution, /results/programs/
// performance, /results/cgpa/trends and /results/students/top-performers.
// None of those five routes exists — routes/api/result.php never registered
// them — so every one of them 404d on real data, and none has an equivalent
// under another path (GET /results/grades filters on studentId/courseId/
// semesterId/status only, and pages at 100 rows; it cannot answer an
// institution-wide question). The calls and the controls they served are
// gone together.
//
// The Grade Scale Reference below is the one part of this page with a real
// route behind it — GET /results/grade-scales — so it stays.

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.07 } },
}
const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: "spring" as const, damping: 18, stiffness: 140 },
  },
}

interface GradesSummaryPageProps {
  canViewOwn?: boolean
}

export default function GradesSummaryPage({
  canViewOwn = true,
}: GradesSummaryPageProps) {
  const { scales, loading } = useGradeScales()
  const headerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!headerRef.current) return
    gsap.from(headerRef.current, { y: -18, duration: 0.6, ease: "power3.out" })
  }, [])

  // If user doesn't have permission, show nothing
  if (!canViewOwn) return null

  return (
    <div className="space-y-5">
      {!loading && (
        <motion.div
          ref={headerRef as unknown as React.RefObject<HTMLDivElement>}
          variants={container}
          initial="hidden"
          animate="show"
          className="space-y-5"
        >
          {/* Grade scale reference */}
          <motion.div variants={fadeUp}>
            <SectionCard title="Grade Scale Reference" icon={Hash}>
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      {[
                        "Grade",
                        "Range (%)",
                        "Grade Points",
                        "Description",
                      ].map((h) => (
                        <th
                          key={h}
                          className="px-3 py-2.5 text-left text-[10px] font-semibold tracking-wide text-muted-foreground uppercase"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {scales.map((s, i) => (
                      <tr
                        key={s.grade}
                        className={`border-b border-border/30 last:border-0 ${i % 2 === 0 ? "" : "bg-muted/10"}`}
                      >
                        <td className="px-3 py-2.5">
                          <span
                            className="font-mono text-sm font-bold"
                            style={{
                              color: s.color
                                ? `var(--color-${s.color}-500, #64748b)`
                                : "var(--foreground)",
                            }}
                          >
                            {s.grade}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-foreground">
                          {s.minScore}–{s.maxScore}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-foreground">
                          {s.gradePoint.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {s.description}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </motion.div>
        </motion.div>
      )}

      {/* Skeleton while loading */}
      {loading && (
        <div className="animate-pulse space-y-4">
          <div className="h-64 rounded-2xl bg-muted" />
        </div>
      )}
    </div>
  )
}
