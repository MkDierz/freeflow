"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Trash2Icon } from "lucide-react"

import {
  deleteWorkflowTemplateAction,
  saveWorkflowTemplateAction,
} from "@/lib/actions/workflows"
import {
  WorkflowBuilder,
  toBuilderStep,
  type WorkflowBuilderStep,
  type WorkflowBuilderTransition,
} from "@/components/commerce/workflow-builder"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export type WorkflowTemplateFormInitial = {
  id: string
  name: string
  description: string
  steps: Array<{
    key: string
    name: string
    instructions: string
    actorType: "STAFF" | "ASSIGNEE" | "PROJECT_MANAGER" | "CLIENT"
    clientVisible: boolean
    isStart: boolean
    requiresPayment: boolean
    estimatedDurationMinutes: number | null
  }>
  transitions: Array<{
    fromKey: string
    toKey: string | null
    label: string
    kind: "COMPLETE" | "APPROVE" | "DECLINE" | "REVERT" | "CUSTOM"
    requiresNote: boolean
  }>
}

/** Editor for a reusable company workflow template. */
export function WorkflowTemplateForm({
  initial,
  offeringCount = 0,
}: {
  initial?: WorkflowTemplateFormInitial | null
  offeringCount?: number
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const [name, setName] = useState(initial?.name ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [steps, setSteps] = useState<WorkflowBuilderStep[]>(
    (initial?.steps ?? []).map(toBuilderStep)
  )
  const [transitions, setTransitions] = useState<WorkflowBuilderTransition[]>(
    initial?.transitions ?? []
  )

  function submit() {
    setError(null)
    setFieldErrors({})
    setSaved(false)
    startTransition(async () => {
      const result = await saveWorkflowTemplateAction(
        {
          name,
          description: description || null,
          workflowSteps: steps.map((s) => ({
            key: s.key,
            name: s.name,
            instructions: s.instructions,
            actorType: s.actorType,
            clientVisible: s.clientVisible,
            isStart: s.isStart,
            isTerminal: false,
            requiresPayment: s.requiresPayment,
            estimatedDurationMinutes:
              s.estimatedMinutes.trim() === ""
                ? null
                : Number(s.estimatedMinutes),
          })),
          workflowTransitions: transitions.map((t) => ({
            fromKey: t.fromKey,
            toKey: t.toKey,
            label: t.label,
            kind: t.kind,
            requiresNote: t.requiresNote,
          })),
        },
        initial?.id
      )
      if (!result.ok) {
        setError(result.formError ?? "Unable to save the template.")
        const messages: Record<string, string> = {}
        for (const [key, values] of Object.entries(result.fieldErrors ?? {})) {
          if (values[0]) messages[key] = values[0]
        }
        setFieldErrors(messages)
        return
      }
      setSaved(true)
      if (result.id && result.id !== initial?.id) {
        router.push(`/admin/workflows/${result.id}/edit`)
      }
      router.refresh()
    })
  }

  function confirmDelete() {
    if (!initial) return
    setError(null)
    startTransition(async () => {
      const result = await deleteWorkflowTemplateAction(initial.id)
      if (!result.ok) {
        setError(result.formError ?? "Unable to delete the template.")
        return
      }
      setConfirmOpen(false)
      router.push("/admin/workflows")
      router.refresh()
    })
  }

  const err = (key: string) =>
    fieldErrors[key] ? (
      <p className="text-sm text-destructive">{fieldErrors[key]}</p>
    ) : null

  return (
    <div className="flex flex-col gap-4">
      <FieldGroup>
        <div className="grid gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="template-name">Name</FieldLabel>
            <Input
              id="template-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isPending}
              placeholder="Landing page delivery"
              required
            />
            {err("name")}
          </Field>
          <Field>
            <FieldLabel htmlFor="template-description">
              Description (optional)
            </FieldLabel>
            <Input
              id="template-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isPending}
              placeholder="What this workflow is for"
            />
            {err("description")}
          </Field>
        </div>
      </FieldGroup>

      <Card>
        <CardHeader>
          <CardTitle>Workflow steps</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Reusable graph — offerings that attach this template run these
            steps. Orders keep their own snapshot, so edits only affect new
            orders.
          </p>
          <WorkflowBuilder
            steps={steps}
            transitions={transitions}
            onChange={(nextSteps, nextTransitions) => {
              setSteps(nextSteps)
              setTransitions(nextTransitions)
            }}
            disabled={isPending}
            stepsError={fieldErrors.workflowSteps}
            transitionsError={fieldErrors.workflowTransitions}
          />
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-muted-foreground">
          Saved.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={isPending} onClick={submit}>
          {isPending ? "Saving…" : "Save template"}
        </Button>
        {initial ? (
          <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <AlertDialogTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending || offeringCount > 0}
                  title={
                    offeringCount > 0
                      ? "Template is in use by offerings."
                      : undefined
                  }
                >
                  <Trash2Icon aria-hidden="true" data-icon="inline-start" />
                  Delete
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete template?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently deletes the template and its workflow graph.
                  This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  disabled={isPending}
                  onClick={confirmDelete}
                >
                  {isPending ? "Deleting…" : "Delete permanently"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
    </div>
  )
}
