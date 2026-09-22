"use client"

import { motion } from "framer-motion"
import { BookOpen, User } from "lucide-react"
import type { EnrollmentRecord } from "../types"

// This card used to be the button that opened the course on Moodle: it called
// GET /students/me/courses/{id}/launch for a one-time SSO URL. That route was
// never built, and /student/courses — the only page that renders this — is
// redirected to the student app by src/lib/legacy/routeMap.ts. The call and
// the affordance that promised it are gone; what the card still knows about
// the enrolment it keeps showing.

interface MyCourseLaunchCardProps {
  enrollment: EnrollmentRecord
  index?: number
}

export function MyCourseLaunchCard({
  enrollment,
  index = 0,
}: MyCourseLaunchCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.04 }}
      className="group flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 text-left transition-all duration-200"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
        <BookOpen size={18} className="text-primary" />
      </div>

      <div className="min-w-0">
        <p className="font-mono text-xs font-semibold text-primary">
          {enrollment.courseCode}
        </p>
        <h3 className="mt-0.5 line-clamp-2 text-sm leading-snug font-semibold text-foreground transition-colors group-hover:text-primary">
          {enrollment.courseTitle}
        </h3>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span>
          {enrollment.creditUnits} unit{enrollment.creditUnits !== 1 ? "s" : ""}
        </span>
        {enrollment.lecturerName && (
          <span className="flex items-center gap-1">
            <User size={12} />
            {enrollment.lecturerName}
          </span>
        )}
      </div>
    </motion.div>
  )
}
