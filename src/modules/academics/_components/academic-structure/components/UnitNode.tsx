"use client"

import { useState } from "react"
import { ChevronDown, ChevronRight, Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import StatusBadge from "@/components/custom/StatusBadge"
import { useAcademicUnits } from "@/hooks/useAcademicStructure"
import type { AcademicUnit } from "@/types/school"

interface UnitNodeProps {
  unit: AcademicUnit
  canManage: boolean
  depth: number
  onAddChild: (parent: AcademicUnit) => void
}

// Adding a child is the only thing that can be done to a node: the API has no
// route that edits or deletes one, so the pencil and the bin that used to sit
// beside it are gone with the calls behind them (see academicStructureApi.ts).
//
// A node used to be badged either with the record it mirrors or as
// "structural". `GET /academic/units` carries neither: the tree's
// `legacy_table`/`legacy_id` columns — which the migration's
// backfillFromLegacyTables() fills for every faculty and department it
// mirrors — are not serialised by AcademicUnitController::index, so
// `linkedEntity` is null on every node regardless of what backs it. Badging
// them all "structural" would tell an admin that a mirrored Faculty has no
// record behind it, so the badge is gone rather than wrong.
export function UnitNode({
  unit,
  canManage,
  depth,
  onAddChild,
}: UnitNodeProps) {
  const [expanded, setExpanded] = useState(false)
  const hasChildren = unit.childCount > 0
  const { data, isLoading } = useAcademicUnits(
    { parentId: unit.id },
    { enabled: expanded }
  )
  const children = data?.data ?? []

  return (
    <div>
      <div
        className="group flex items-center gap-2 rounded-xl border border-transparent px-2 py-2 hover:border-border hover:bg-muted/40"
        style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
      >
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          disabled={!hasChildren}
          className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground disabled:opacity-0"
        >
          {expanded ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">
            {unit.name}
          </span>
          <StatusBadge label={unit.typeCode} variant="info" />
          {!unit.isActive && (
            <StatusBadge label="Inactive" variant="destructive" dot />
          )}
        </div>

        {canManage && (
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onAddChild(unit)}
              title="Add child node"
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {expanded && (
        <div>
          {isLoading ? (
            <div
              className="flex items-center gap-2 py-2 text-xs text-muted-foreground"
              style={{ paddingLeft: `${(depth + 1) * 1.5 + 0.5}rem` }}
            >
              <Loader2 className="size-3.5 animate-spin" /> Loading…
            </div>
          ) : children.length === 0 ? (
            <p
              className="py-2 text-xs text-muted-foreground"
              style={{ paddingLeft: `${(depth + 1) * 1.5 + 0.5}rem` }}
            >
              No child nodes.
            </p>
          ) : (
            children.map((child) => (
              <UnitNode
                key={child.id}
                unit={child}
                canManage={canManage}
                depth={depth + 1}
                onAddChild={onAddChild}
              />
            ))
          )}
        </div>
      )}
    </div>
  )
}
