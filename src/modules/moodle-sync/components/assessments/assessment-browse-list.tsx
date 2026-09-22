"use client"

import { AnimatePresence, motion } from "framer-motion"
import EmptyState from "@/components/custom/EmptyState"
import { ClipboardList } from "lucide-react"
import { AssessmentCard } from "./assessment-card"
import type { AssessmentResponse } from "../../types"

// The per-row "Visible / Hidden" toggle is gone. It was the only caller of
// PATCH /moodle-sync/assessments/{id}/visibility, a route
// routes/api/moodle_sync.php never registered, so pressing it always failed;
// nothing else writes an assessment's visibility. The list itself reads the
// real GET /moodle-sync/assessments and is unchanged.

interface AssessmentBrowseListProps {
  items: AssessmentResponse[]
  isLoading?: boolean
  /** If provided, each card links to the detail page */
  baseHref?: string
}

function SkeletonCard() {
  return (
    <div className="flex animate-pulse gap-4 rounded-2xl border border-border bg-card p-5">
      <div className="h-10 w-10 shrink-0 rounded-xl bg-muted/60" />
      <div className="flex-1 space-y-2">
        <div className="flex gap-2">
          <div className="h-4 w-16 rounded-full bg-muted/60" />
          <div className="h-4 w-12 rounded-full bg-muted/60" />
        </div>
        <div className="h-4 w-3/4 rounded bg-muted/60" />
        <div className="h-3 w-full rounded bg-muted/60" />
        <div className="mt-2 flex gap-3">
          <div className="h-3 w-20 rounded bg-muted/60" />
          <div className="h-3 w-16 rounded bg-muted/60" />
        </div>
      </div>
    </div>
  )
}

export function AssessmentBrowseList({
  items,
  isLoading = false,
  baseHref,
}: AssessmentBrowseListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="No assessments found"
        description="Try adjusting your filters or check back after the next Moodle sync."
      />
    )
  }

  return (
    <AnimatePresence mode="popLayout">
      <div className="space-y-3">
        {items.map((item, idx) => (
          <motion.div key={item.id} layout>
            <AssessmentCard
              assessment={item}
              index={idx}
              href={baseHref ? `${baseHref}/${item.id}` : undefined}
            />
          </motion.div>
        ))}
      </div>
    </AnimatePresence>
  )
}
