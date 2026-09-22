"use client"

import { motion } from "framer-motion"
import { ArrowLeft, ShieldOff } from "lucide-react"
import Link from "next/link"
import { PermissionGate } from "@/lib/permissions/PermissionGate"

export default function AdminAssessmentsSyncStatusPage() {
  return (
    <PermissionGate
      require={{ resource: "assessments", action: "sync" }}
      fallback={
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted-foreground">
          <ShieldOff size={40} className="opacity-40" />
          <p className="text-sm">
            You do not have permission to manage assessment sync.
          </p>
        </div>
      }
    >
      <div className="space-y-6 p-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <Link
            href="/admin/assessments"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} /> Back to Assessments
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold">Moodle Sync Status</h1>
            </div>
          </div>
        </motion.div>

        {/* The table that stood here read GET
            /moodle-sync/assessments/sync-status, a route
            routes/api/moodle_sync.php never registered, so it never loaded on
            any institution. Nothing else measures per-course assessment sync,
            and the strap line that promised monitoring went with it rather
            than stay false. The per-course pulls it offered are real (POST
            /moodle-sync/assessments/pull-all and /pull/:moodleCourseId) and
            still run from /admin/moodle-sync/courses, which lists the same
            offerings off a route that exists. */}
      </div>
    </PermissionGate>
  )
}
