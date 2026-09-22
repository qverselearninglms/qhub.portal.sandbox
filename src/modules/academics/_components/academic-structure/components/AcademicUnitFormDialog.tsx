"use client"

import { useState } from "react"
import { toast } from "sonner"
import { errorMessage } from "@/lib/api-error"
import { Loader2 } from "lucide-react"
import Modal from "@/components/custom/Modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  useCreateAcademicUnit,
  useUnitTypes,
} from "@/hooks/useAcademicStructure"
import type { AcademicUnit } from "@/types/school"

interface AcademicUnitFormDialogProps {
  open: boolean
  onClose: () => void
  parent: AcademicUnit | null // null = creating a root node
}

// Create only. `PATCH /academic-structure/units/{id}` never existed and the
// API has no route that edits a node at any path, so the edit path this
// dialog used to carry is gone with the call behind it
// (see academicStructureApi.ts).

// A node carries a type, a name and a parent, and nothing else: `academic_units`
// has no sort_order column and no linked-entity columns
// (2026_08_25_000004_create_academic_unit_tree.php), and
// AcademicUnitController::store validates name/code/typeCode/parentId only. The
// Sort Order field and the "Link to an existing faculty/department/…" picker
// this form used to carry were therefore collected, dropped by the service and
// still answered with "Node created" — so they are gone with the columns they
// never had (see academicStructureApi.ts).

// Thin wrapper that only owns the Modal shell. `Body` is keyed on the
// target it's editing/creating under so it remounts fresh per target —
// letting its useState hooks read initial values straight from props
// instead of syncing them back in an effect (see
// https://react.dev/learn/you-might-not-need-an-effect).
export function AcademicUnitFormDialog({
  open,
  onClose,
  parent,
}: AcademicUnitFormDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={parent ? `Add child of "${parent.name}"` : "Add Root Node"}
      subtitle="Add a node to the institution's structure tree."
      size="md"
    >
      {open && (
        <FormBody
          key={`new-${parent?.id ?? "root"}`}
          onClose={onClose}
          parent={parent}
        />
      )}
    </Modal>
  )
}

function FormBody({
  onClose,
  parent,
}: {
  onClose: () => void
  parent: AcademicUnit | null
}) {
  const { data: typesData } = useUnitTypes()
  const types = typesData?.data ?? []

  const createUnit = useCreateAcademicUnit()
  const isPending = createUnit.isPending

  const [typeCode, setTypeCode] = useState("")
  const [name, setName] = useState("")

  const handleSubmit = async () => {
    if (!typeCode.trim() || !name.trim()) {
      toast.error("Pick a node type and enter a name.")
      return
    }
    try {
      await createUnit.mutateAsync({
        typeCode,
        parentId: parent?.id ?? null,
        name: name.trim(),
      })
      toast.success("Node created")
      onClose()
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save node"))
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label>Node Type</Label>
        <Select value={typeCode} onValueChange={setTypeCode}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a type" />
          </SelectTrigger>
          <SelectContent>
            {types.map((t) => (
              <SelectItem key={t.id} value={t.code}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="unit-name">Name</Label>
        <Input
          id="unit-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Senior Secondary"
        />
      </div>

      <div className="-mx-5 mt-4 -mb-5 flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-5 py-4">
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button onClick={handleSubmit} disabled={isPending}>
          {isPending && (
            <Loader2 className="size-4 animate-spin" data-icon="inline-start" />
          )}
          Create Node
        </Button>
      </div>
    </div>
  )
}
