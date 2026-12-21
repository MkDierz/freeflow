"use client"

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { slugify } from "@/lib/content"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

/**
 * Controlled workflow graph editor (steps + transitions) shared by the
 * offering form (custom workflows) and the workflow template editor.
 * The parent owns the draft state; every edit reports back via onChange.
 */

export type WorkflowBuilderStep = {
  key: string
  name: string
  instructions: string
  actorType: "STAFF" | "ASSIGNEE" | "PROJECT_MANAGER" | "CLIENT"
  clientVisible: boolean
  isStart: boolean
  requiresPayment: boolean
  estimatedDurationMinutes: number | null
  /** String mirror of estimatedDurationMinutes for the number input. */
  estimatedMinutes: string
}

export type WorkflowBuilderTransition = {
  fromKey: string
  toKey: string | null
  label: string
  kind: "COMPLETE" | "APPROVE" | "DECLINE" | "REVERT" | "CUSTOM"
  requiresNote: boolean
}

const ACTOR_OPTIONS = [
  { value: "STAFF", label: "Any staff (orders/tasks)" },
  { value: "ASSIGNEE", label: "Assigned worker / PM / admin" },
  { value: "PROJECT_MANAGER", label: "Project manager / admin" },
  { value: "CLIENT", label: "Client (buyer)" },
] as const

const KIND_OPTIONS = [
  { value: "COMPLETE", label: "Complete" },
  { value: "APPROVE", label: "Approve" },
  { value: "DECLINE", label: "Decline" },
  { value: "REVERT", label: "Revert" },
  { value: "CUSTOM", label: "Custom" },
] as const

export const workflowSelectClass =
  "flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"

function uniqueKey(base: string, taken: Set<string>) {
  const root = slugify(base) || "step"
  let candidate = root
  let suffix = 2
  while (taken.has(candidate)) {
    candidate = `${root}-${suffix}`
    suffix += 1
  }
  taken.add(candidate)
  return candidate
}

/** Convert a stored/API step into the builder's draft shape. */
export function toBuilderStep(
  step: Omit<WorkflowBuilderStep, "estimatedMinutes">
): WorkflowBuilderStep {
  return {
    ...step,
    estimatedMinutes:
      step.estimatedDurationMinutes != null
        ? String(step.estimatedDurationMinutes)
        : "",
  }
}

export function WorkflowBuilder({
  steps,
  transitions,
  onChange,
  disabled = false,
  stepsError,
  transitionsError,
}: {
  steps: WorkflowBuilderStep[]
  transitions: WorkflowBuilderTransition[]
  onChange: (
    steps: WorkflowBuilderStep[],
    transitions: WorkflowBuilderTransition[]
  ) => void
  disabled?: boolean
  stepsError?: string
  transitionsError?: string
}) {
  function updateStep(index: number, patch: Partial<WorkflowBuilderStep>) {
    onChange(
      steps.map((s, i) => (i === index ? { ...s, ...patch } : s)),
      transitions
    )
  }

  function setStartStep(index: number) {
    onChange(
      steps.map((s, i) => ({ ...s, isStart: i === index })),
      transitions
    )
  }

  function addStep() {
    const taken = new Set(steps.map((s) => s.key))
    const name = `Step ${steps.length + 1}`
    onChange(
      [
        ...steps,
        {
          key: uniqueKey(name, taken),
          name,
          instructions: "",
          actorType: "STAFF" as const,
          clientVisible: false,
          isStart: steps.length === 0,
          requiresPayment: false,
          estimatedDurationMinutes: null,
          estimatedMinutes: "",
        },
      ],
      transitions
    )
  }

  function removeStep(index: number) {
    const removed = steps[index]
    onChange(
      steps.filter((_, i) => i !== index),
      transitions.filter(
        (t) => t.fromKey !== removed.key && t.toKey !== removed.key
      )
    )
  }

  function moveStep(index: number, delta: 1 | -1) {
    const target = index + delta
    if (target < 0 || target >= steps.length) return
    const next = [...steps]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChange(next, transitions)
  }

  function generateSequential() {
    onChange(
      steps.map((s, i) => ({ ...s, isStart: i === 0 })),
      steps.map((step, i) => ({
        fromKey: step.key,
        toKey: i + 1 < steps.length ? steps[i + 1].key : null,
        label: i + 1 < steps.length ? "Complete step" : "Complete order",
        kind: "COMPLETE" as const,
        requiresNote: false,
      }))
    )
  }

  function updateTransition(
    index: number,
    patch: Partial<WorkflowBuilderTransition>
  ) {
    onChange(
      steps,
      transitions.map((t, i) => (i === index ? { ...t, ...patch } : t))
    )
  }

  function addTransition() {
    onChange(steps, [
      ...transitions,
      {
        fromKey: steps[0].key,
        toKey: steps[1]?.key ?? null,
        label: "Complete step",
        kind: "COMPLETE",
        requiresNote: false,
      },
    ])
  }

  function removeTransition(index: number) {
    onChange(
      steps,
      transitions.filter((_, i) => i !== index)
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {stepsError ? (
        <p className="text-sm text-destructive">{stepsError}</p>
      ) : null}
      {steps.map((step, index) => (
        <div
          key={step.key}
          className="flex flex-col gap-3 rounded-lg border p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">
              Step {index + 1}: {step.name || "Untitled"}
            </p>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                disabled={disabled || index === 0}
                onClick={() => moveStep(index, -1)}
                aria-label="Move step up"
              >
                <ArrowUpIcon aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                disabled={disabled || index === steps.length - 1}
                onClick={() => moveStep(index, 1)}
                aria-label="Move step down"
              >
                <ArrowDownIcon aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                disabled={disabled}
                onClick={() => removeStep(index)}
                aria-label="Remove step"
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field>
              <FieldLabel>Step name</FieldLabel>
              <Input
                value={step.name}
                onChange={(e) => updateStep(index, { name: e.target.value })}
                disabled={disabled}
              />
            </Field>
            <Field>
              <FieldLabel>Who acts on this step?</FieldLabel>
              <select
                className={workflowSelectClass}
                value={step.actorType}
                onChange={(e) =>
                  updateStep(index, {
                    actorType: e.target
                      .value as WorkflowBuilderStep["actorType"],
                  })
                }
                disabled={disabled}
              >
                {ACTOR_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel>Estimated minutes (optional)</FieldLabel>
              <Input
                type="number"
                min={0}
                value={step.estimatedMinutes}
                onChange={(e) =>
                  updateStep(index, { estimatedMinutes: e.target.value })
                }
                disabled={disabled}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel>Instructions</FieldLabel>
            <Textarea
              value={step.instructions}
              onChange={(e) =>
                updateStep(index, { instructions: e.target.value })
              }
              disabled={disabled}
              rows={2}
            />
          </Field>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={step.isStart}
                onCheckedChange={() => setStartStep(index)}
                disabled={disabled}
              />
              Starting step
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={step.clientVisible}
                onCheckedChange={(c) =>
                  updateStep(index, { clientVisible: c === true })
                }
                disabled={disabled}
              />
              Visible to client
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={step.requiresPayment}
                onCheckedChange={(c) =>
                  updateStep(index, { requiresPayment: c === true })
                }
                disabled={disabled}
              />
              Requires verified payment to finish
            </label>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={addStep}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          Add step
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !steps.length}
          onClick={generateSequential}
        >
          Generate sequential flow
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">Transitions</p>
        {transitionsError ? (
          <p className="text-sm text-destructive">{transitionsError}</p>
        ) : null}
        {transitions.map((t, index) => (
          <div
            key={index}
            className="grid items-end gap-3 rounded-lg border p-3 md:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <Field>
              <FieldLabel>From</FieldLabel>
              <select
                className={workflowSelectClass}
                value={t.fromKey}
                onChange={(e) =>
                  updateTransition(index, { fromKey: e.target.value })
                }
                disabled={disabled}
              >
                {steps.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel>To</FieldLabel>
              <select
                className={workflowSelectClass}
                value={t.toKey ?? ""}
                onChange={(e) =>
                  updateTransition(index, {
                    toKey: e.target.value || null,
                  })
                }
                disabled={disabled}
              >
                <option value="">Complete order</option>
                {steps.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel>Label / kind</FieldLabel>
              <div className="flex gap-2">
                <Input
                  value={t.label}
                  onChange={(e) =>
                    updateTransition(index, { label: e.target.value })
                  }
                  disabled={disabled}
                  placeholder="Approve"
                />
                <select
                  className={workflowSelectClass}
                  value={t.kind}
                  onChange={(e) =>
                    updateTransition(index, {
                      kind: e.target.value as WorkflowBuilderTransition["kind"],
                    })
                  }
                  disabled={disabled}
                  aria-label="Transition kind"
                >
                  {KIND_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm">
                <Checkbox
                  checked={t.requiresNote}
                  onCheckedChange={(c) =>
                    updateTransition(index, { requiresNote: c === true })
                  }
                  disabled={disabled}
                />
                Note required
              </label>
            </Field>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={disabled}
              aria-label="Remove transition"
              onClick={() => removeTransition(index)}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || !steps.length}
            onClick={addTransition}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            Add transition
          </Button>
        </div>
      </div>
    </div>
  )
}
