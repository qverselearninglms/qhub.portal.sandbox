"use client"

import { Loader2, Tag } from "lucide-react"
import Modal from "@/components/custom/Modal"
import EmptyState from "@/components/custom/EmptyState"
import { useUnitTypes } from "@/hooks/useAcademicStructure"

interface UnitTypeManagerDialogProps {
  open: boolean
  onClose: () => void
}

// The node types this institution's structure tree can use. The seeded set
// (Faculty/Department/School/Section/Stream/Class Arm) is all there is: the
// API has no route for adding one, so the "Add a custom node type" form that
// used to sit under this list is gone with the call behind it.
export function UnitTypeManagerDialog({
  open,
  onClose,
}: UnitTypeManagerDialogProps) {
  const { data, isLoading } = useUnitTypes()

  const types = data?.data ?? []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Node Types"
      subtitle="The kinds of node your structure tree can contain"
      size="md"
    >
      <div className="space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="size-5 animate-spin text-primary" />
          </div>
        ) : types.length === 0 ? (
          <EmptyState icon={Tag} title="No node types yet" />
        ) : (
          <div className="flex flex-wrap gap-2">
            {types.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-medium text-foreground"
              >
                {t.label}
                <span className="text-muted-foreground">{t.code}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
