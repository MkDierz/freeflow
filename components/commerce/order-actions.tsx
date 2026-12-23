"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import {
  assignOrderManagerAction,
  assignOrderStepAction,
  assignOrderTaskAction,
  cancelOrderAction,
  claimOrderPaymentAction,
  clonePreviousStepTasksAction,
  createOrderTaskAction,
  transitionClientOrderStepAction,
  transitionStaffOrderStepAction,
  transitionWorkerOrderStepAction,
  updateOrderTaskStatusAction,
  verifyOrderPaymentAction,
} from "@/lib/actions/commerce"
import { FieldCombobox } from "@/components/shared/field-combobox"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

function useAction() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [isPending, startTransition] = useTransition()
  function run(fn: () => Promise<{ ok: boolean; formError?: string }>) {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const result = await fn()
      if (!result.ok) {
        setError(result.formError ?? "Something went wrong.")
        return
      }
      setSaved(true)
      router.refresh()
    })
  }
  return { error, saved, isPending, run, setError, setSaved }
}

function Feedback({
  error,
  saved,
  savedText = "Saved.",
}: {
  error: string | null
  saved: boolean
  savedText?: string
}) {
  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-muted-foreground">
          {savedText}
        </p>
      ) : null}
    </>
  )
}

export type TransitionOption = {
  id: string
  label: string
  kind: string
  requiresNote: boolean
  toName: string | null
}

export function WorkflowTransitionForm({
  orderId,
  transitions,
  actor,
  actorLabel,
}: {
  orderId: string
  transitions: TransitionOption[]
  actor: "staff" | "worker" | "client"
  actorLabel: string
}) {
  const { error, saved, isPending, run } = useAction()
  const [transitionId, setTransitionId] = useState(transitions[0]?.id ?? "")
  const [note, setNote] = useState("")
  const [overrideTasks, setOverrideTasks] = useState(false)
  const selected = transitions.find((t) => t.id === transitionId)

  if (!transitions.length) return null

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const input = { transitionId, note: note || null, overrideTasks }
        run(() =>
          actor === "client"
            ? transitionClientOrderStepAction(orderId, input)
            : actor === "worker"
              ? transitionWorkerOrderStepAction(orderId, input)
              : transitionStaffOrderStepAction(orderId, input)
        )
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`transition-${actor}`}>{actorLabel}</FieldLabel>
          <FieldCombobox
            id={`transition-${actor}`}
            options={transitions.map((t) => ({
              value: t.id,
              label: t.toName
                ? `${t.label} → ${t.toName}`
                : `${t.label} (complete order)`,
            }))}
            value={transitionId}
            onChange={setTransitionId}
            disabled={isPending}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`transition-note-${actor}`}>
            Note{selected?.requiresNote ? " (required)" : " (optional)"}
          </FieldLabel>
          <Textarea
            id={`transition-note-${actor}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isPending}
            rows={2}
          />
        </Field>
        {actor !== "client" ? (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={overrideTasks}
              onCheckedChange={(checked) => setOverrideTasks(checked === true)}
              disabled={isPending}
            />
            Override open required tasks (PM/admin, audited in history)
          </label>
        ) : null}
      </FieldGroup>
      <Feedback error={error} saved={saved} savedText="Step updated." />
      <div>
        <Button type="submit" disabled={isPending || !transitionId}>
          {isPending ? "Applying…" : (selected?.label ?? "Apply")}
        </Button>
      </div>
    </form>
  )
}

export type MemberOption = { id: string; label: string }

export function OrderManagerAssign({
  orderId,
  value,
  members,
}: {
  orderId: string
  value: string | null
  members: MemberOption[]
}) {
  const { error, isPending, run } = useAction()
  const [current, setCurrent] = useState(value ?? "")
  return (
    <div className="flex flex-col gap-2">
      <FieldCombobox
        aria-label="Project manager"
        options={[
          { value: "", label: "Unassigned" },
          ...members.map((m) => ({ value: m.id, label: m.label })),
        ]}
        value={current}
        disabled={isPending}
        onChange={(next) => {
          setCurrent(next)
          run(() =>
            assignOrderManagerAction(orderId, {
              projectManagerMembershipId: next || null,
            })
          )
        }}
      />
      <Feedback error={error} saved={false} />
    </div>
  )
}

export function StepAssigneeSelect({
  orderId,
  stepId,
  value,
  members,
}: {
  orderId: string
  stepId: string
  value: string | null
  members: MemberOption[]
}) {
  const { error, isPending, run } = useAction()
  const [current, setCurrent] = useState(value ?? "")
  return (
    <div className="flex flex-col gap-1">
      <FieldCombobox
        aria-label="Step assignee"
        options={[
          { value: "", label: "Unassigned" },
          ...members.map((m) => ({ value: m.id, label: m.label })),
        ]}
        value={current}
        disabled={isPending}
        className="w-40"
        onChange={(next) => {
          setCurrent(next)
          run(() => assignOrderStepAction(orderId, stepId, next || null))
        }}
      />
      <Feedback error={error} saved={false} />
    </div>
  )
}

export function TaskAssigneeSelect({
  taskId,
  value,
  members,
}: {
  taskId: string
  value: string | null
  members: MemberOption[]
}) {
  const { error, isPending, run } = useAction()
  const [current, setCurrent] = useState(value ?? "")
  return (
    <div className="flex flex-col gap-1">
      <FieldCombobox
        aria-label="Task assignee"
        options={[
          { value: "", label: "Unassigned" },
          ...members.map((m) => ({ value: m.id, label: m.label })),
        ]}
        value={current}
        disabled={isPending}
        className="w-40"
        onChange={(next) => {
          setCurrent(next)
          run(() => assignOrderTaskAction(taskId, next || null))
        }}
      />
      <Feedback error={error} saved={false} />
    </div>
  )
}

export function TaskStatusSelect({
  taskId,
  status,
}: {
  taskId: string
  status: string
}) {
  const { error, isPending, run } = useAction()
  const [current, setCurrent] = useState(status)
  return (
    <div className="flex flex-col gap-1">
      <FieldCombobox
        aria-label="Task status"
        options={["TODO", "IN_PROGRESS", "BLOCKED", "DONE", "CANCELLED"].map(
          (s) => ({ value: s, label: s.replace("_", " ") })
        )}
        value={current}
        disabled={isPending}
        className="w-36"
        onChange={(next) => {
          setCurrent(next)
          run(() => updateOrderTaskStatusAction(taskId, { status: next }))
        }}
      />
      <Feedback error={error} saved={false} />
    </div>
  )
}

export type TaskStepOption = { id: string; label: string }
export type TaskParentOption = { id: string; label: string }

export function CreateTaskForm({
  orderId,
  steps,
  parents,
  members,
}: {
  orderId: string
  steps: TaskStepOption[]
  parents: TaskParentOption[]
  members: MemberOption[]
}) {
  const { error, saved, isPending, run } = useAction()
  const [title, setTitle] = useState("")
  const [stepId, setStepId] = useState("")
  const [parentId, setParentId] = useState("")
  const [assignee, setAssignee] = useState("")
  const [priority, setPriority] = useState("NORMAL")
  const [dueAt, setDueAt] = useState("")
  const [isRequired, setIsRequired] = useState(true)

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        run(async () => {
          const result = await createOrderTaskAction(orderId, {
            title,
            description: "",
            orderStepId: stepId || null,
            parentTaskId: parentId || null,
            assigneeMembershipId: assignee || null,
            priority,
            isRequired,
            dueAt: dueAt || null,
          })
          if (result.ok) {
            setTitle("")
            setParentId("")
            setDueAt("")
          }
          return result
        })
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="task-title">Task title</FieldLabel>
          <Input
            id="task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isPending}
            required
            placeholder="e.g. Build API endpoints"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="task-step">Workflow step</FieldLabel>
            <FieldCombobox
              id="task-step"
              options={[
                { value: "", label: "General order task" },
                ...steps.map((s) => ({ value: s.id, label: s.label })),
              ]}
              value={stepId}
              onChange={setStepId}
              disabled={isPending}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-parent">Subtask of</FieldLabel>
            <FieldCombobox
              id="task-parent"
              options={[
                { value: "", label: "None (top-level task)" },
                ...parents.map((p) => ({ value: p.id, label: p.label })),
              ]}
              value={parentId}
              onChange={setParentId}
              disabled={isPending}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-assignee">Assignee</FieldLabel>
            <FieldCombobox
              id="task-assignee"
              options={[
                { value: "", label: "Unassigned" },
                ...members.map((m) => ({ value: m.id, label: m.label })),
              ]}
              value={assignee}
              onChange={setAssignee}
              disabled={isPending}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-priority">Priority</FieldLabel>
            <FieldCombobox
              id="task-priority"
              options={["LOW", "NORMAL", "HIGH", "URGENT"].map((p) => ({
                value: p,
                label: p,
              }))}
              value={priority}
              onChange={setPriority}
              disabled={isPending}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-due">Due (site time)</FieldLabel>
            <Input
              id="task-due"
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              disabled={isPending}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={isRequired}
            onCheckedChange={(checked) => setIsRequired(checked === true)}
            disabled={isPending}
          />
          Required to complete the step
        </label>
      </FieldGroup>
      <Feedback error={error} saved={saved} savedText="Task created." />
      <div>
        <Button type="submit" disabled={isPending || !title.trim()}>
          {isPending ? "Creating…" : "Add task"}
        </Button>
      </div>
    </form>
  )
}

export function ClonePreviousTasksButton({
  orderId,
  stepId,
}: {
  orderId: string
  stepId: string
}) {
  const { error, saved, isPending, run } = useAction()
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={() => run(() => clonePreviousStepTasksAction(orderId, stepId))}
      >
        {isPending ? "Cloning…" : "Clone tasks from previous visit"}
      </Button>
      <Feedback error={error} saved={saved} savedText="Tasks cloned." />
    </div>
  )
}

export function PaymentVerifyForm({
  orderId,
  wallets,
  categories,
  defaultWalletId,
  defaultCategoryId,
  occurredAtDefault,
}: {
  orderId: string
  wallets: Array<{ id: string; name: string; isMain: boolean }>
  categories: Array<{ id: string; label: string }>
  defaultWalletId?: string | null
  defaultCategoryId?: string | null
  occurredAtDefault: string
}) {
  const { error, saved, isPending, run } = useAction()
  const [walletId, setWalletId] = useState(
    defaultWalletId ?? wallets.find((w) => w.isMain)?.id ?? wallets[0]?.id ?? ""
  )
  const [categoryId, setCategoryId] = useState(defaultCategoryId ?? "")
  const [occurredAt, setOccurredAt] = useState(occurredAtDefault)
  const [note, setNote] = useState("")

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        run(() =>
          verifyOrderPaymentAction(orderId, {
            walletId,
            categoryId: categoryId || null,
            occurredAt: occurredAt || null,
            note: note || null,
          })
        )
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="verify-wallet">Wallet</FieldLabel>
          <FieldCombobox
            id="verify-wallet"
            options={wallets.map((w) => ({
              value: w.id,
              label: w.isMain ? `${w.name} (main)` : w.name,
            }))}
            value={walletId}
            onChange={setWalletId}
            disabled={isPending}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="verify-category">
            Income category (blank = sales)
          </FieldLabel>
          <FieldCombobox
            id="verify-category"
            options={[
              { value: "", label: "sales (default)" },
              ...categories.map((c) => ({ value: c.id, label: c.label })),
            ]}
            value={categoryId}
            onChange={setCategoryId}
            disabled={isPending}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="verify-occurred">
            Received at (site time)
          </FieldLabel>
          <Input
            id="verify-occurred"
            type="datetime-local"
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
            disabled={isPending}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="verify-note">Note (optional)</FieldLabel>
          <Input
            id="verify-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isPending}
          />
        </Field>
      </FieldGroup>
      <Feedback
        error={error}
        saved={saved}
        savedText="Payment verified and recorded in finance."
      />
      <div>
        <Button type="submit" disabled={isPending || !walletId}>
          {isPending ? "Recording…" : "Verify payment & record income"}
        </Button>
      </div>
    </form>
  )
}

export function ClaimPaymentForm({ orderId }: { orderId: string }) {
  const { error, saved, isPending, run } = useAction()
  const [reference, setReference] = useState("")
  const [note, setNote] = useState("")
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        run(() =>
          claimOrderPaymentAction(orderId, {
            reference,
            note: note || null,
          })
        )
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="claim-reference">
            Payment reference / transaction ID
          </FieldLabel>
          <Input
            id="claim-reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            disabled={isPending}
            required
            placeholder="e.g. bank transfer ref 88213"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="claim-note">Note (optional)</FieldLabel>
          <Input
            id="claim-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isPending}
          />
        </Field>
      </FieldGroup>
      <Feedback
        error={error}
        saved={saved}
        savedText="Sent for verification."
      />
      <div>
        <Button type="submit" disabled={isPending || !reference.trim()}>
          {isPending ? "Sending…" : "I've paid — send for verification"}
        </Button>
      </div>
    </form>
  )
}

export function CancelOrderForm({
  orderId,
  isPaid,
}: {
  orderId: string
  isPaid: boolean
}) {
  const { error, saved, isPending, run } = useAction()
  const [note, setNote] = useState("")
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (
          !window.confirm(
            isPaid
              ? "Cancel this paid order and record a refund expense in finance?"
              : "Cancel this order?"
          )
        ) {
          return
        }
        run(() => cancelOrderAction(orderId, { note: note || null }))
      }}
    >
      <Field>
        <FieldLabel htmlFor="cancel-note">
          Cancellation note (optional)
        </FieldLabel>
        <Input
          id="cancel-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={isPending}
        />
      </Field>
      <Feedback error={error} saved={saved} savedText="Order cancelled." />
      <div>
        <Button
          type="submit"
          variant="destructive"
          disabled={isPending || saved}
        >
          {isPending
            ? "Cancelling…"
            : isPaid
              ? "Cancel order & refund"
              : "Cancel order"}
        </Button>
      </div>
    </form>
  )
}
