"use client"

import { motion } from "framer-motion"
import { GraduationCap, ShieldOff } from "lucide-react"

import { PermissionGate } from "@/lib/permissions/PermissionGate"
import { AlumniOfficePanel } from "@/modules/alumni/components/admin/alumni-office-panel"

/**
 * The alumni office console — B219 §23.
 *
 * THE GATE IS `students.update`, WHICH IS WHAT THE SERVER ASKS FOR. The whole
 * office API mounts behind `['auth:api', 'feature:alumni,operator',
 * 'permission:students.update']`, so gating this page on anything else would
 * either show an officer screens whose every call 403s, or hide the console
 * from somebody the API would have served.
 *
 * The add-on's feature flag is NOT checked here: a tenant without the alumni
 * add-on has no officers to reach this route, and a client-side flag check
 * would be a second source for a decision the server already makes on every
 * call.
 */
export default function AdminAlumniPage() {
  return (
    <PermissionGate
      require={{ resource: "students", action: "update" }}
      fallback={
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted-foreground">
          <ShieldOff size={40} className="opacity-40" />
          <p className="text-sm">
            You do not have permission to view the alumni office.
          </p>
        </div>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3"
        >
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10">
            <GraduationCap size={18} className="text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Alumni office</h1>
            <p className="text-xs text-muted-foreground">
              Requests, events, and the membership tiers.
            </p>
          </div>
        </motion.div>

        <AlumniOfficePanel />
      </div>
    </PermissionGate>
  )
}
