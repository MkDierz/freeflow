"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { upsertOfferingAction } from "@/lib/actions/commerce"
import { slugify } from "@/lib/content"
import { UploadCoverButton } from "@/components/upload-cover-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export type OfferingFormInitial = {
  id: string
  title: string
  slug: string
  type: "PRODUCT" | "SERVICE" | "BUNDLE"
  summary: string
  description: string
  coverImage: string | null
  coverImageAlt: string | null
  price: string
  currencyId: string
  processingTimeDays: number
  processingTimeLabel: string | null
  paymentTiming: "BEFORE_FULFILLMENT" | "BEFORE_COMPLETION"
  isFeatured: boolean
  sortOrder: number
  componentIds: string[]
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

export type OfferingCurrencyOption = {
  id: string
  code: string
  symbol: string
  decimalPlaces: number
  isDefault: boolean
}

export type ComponentOption = {
  id: string
  title: string
  type: string
  status: string
}

type StepState = OfferingFormInitial["steps"][number] & {
  estimatedMinutes: string
}
type TransitionState = OfferingFormInitial["transitions"][number]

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

const selectClass =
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

export function OfferingForm({
  initial,
  currencies,
  componentOptions,
}: {
  initial?: OfferingFormInitial | null
  currencies: OfferingCurrencyOption[]
  componentOptions: ComponentOption[]
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)

  const [title, setTitle] = useState(initial?.title ?? "")
  const [slug, setSlug] = useState(initial?.slug ?? "")
  const [type, setType] = useState<string>(initial?.type ?? "SERVICE")
  const [summary, setSummary] = useState(initial?.summary ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [coverImage, setCoverImage] = useState(initial?.coverImage ?? "")
  const [coverImageAlt, setCoverImageAlt] = useState(
    initial?.coverImageAlt ?? ""
  )
  const [price, setPrice] = useState(initial?.price ?? "")
  const [currencyId, setCurrencyId] = useState(
    initial?.currencyId ??
      currencies.find((c) => c.isDefault)?.id ??
      currencies[0]?.id ??
      ""
  )
  const [processingDays, setProcessingDays] = useState(
    String(initial?.processingTimeDays ?? 0)
  )
  const [processingLabel, setProcessingLabel] = useState(
    initial?.processingTimeLabel ?? ""
  )
  const [paymentTiming, setPaymentTiming] = useState(
    initial?.paymentTiming ?? "BEFORE_FULFILLMENT"
  )
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false)
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? 0))
  const [componentIds, setComponentIds] = useState<string[]>(
    initial?.componentIds ?? []
  )
  const [steps, setSteps] = useState<StepState[]>(
    (initial?.steps ?? []).map((s) => ({
      ...s,
      estimatedMinutes:
        s.estimatedDurationMinutes != null
          ? String(s.estimatedDurationMinutes)
          : "",
    }))
  )
  const [transitions, setTransitions] = useState<TransitionState[]>(
    initial?.transitions ?? []
  )

  const currency = useMemo(
    () => currencies.find((c) => c.id === currencyId),
    [currencies, currencyId]
  )

  function updateStep(index: number, patch: Partial<StepState>) {
    setSteps((prev) =>
      prev.map((s, i) => (i === index ? { ...s, ...patch } : s))
    )
  }

  function addStep() {
    setSteps((prev) => {
      const taken = new Set(prev.map((s) => s.key))
      const name = `Step ${prev.length + 1}`
      return [
        ...prev,
        {
          key: uniqueKey(name, taken),
          name,
          instructions: "",
          actorType: "STAFF" as const,
          clientVisible: false,
          isStart: prev.length === 0,
          requiresPayment: false,
          estimatedDurationMinutes: null,
          estimatedMinutes: "",
        },
      ]
    })
  }

  function removeStep(index: number) {
    const removed = steps[index]
    setSteps((prev) => prev.filter((_, i) => i !== index))
    setTransitions((prev) =>
      prev.filter((t) => t.fromKey !== removed.key && t.toKey !== removed.key)
    )
  }

  function moveStep(index: number, delta: 1 | -1) {
    const target = index + delta
    if (target < 0 || target >= steps.length) return
    setSteps((prev) => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next
    })
  }

  function generateSequential() {
    setSteps((prev) => prev.map((s, i) => ({ ...s, isStart: i === 0 })))
    setTransitions(
      steps.map((step, i) => ({
        fromKey: step.key,
        toKey: i + 1 < steps.length ? steps[i + 1].key : null,
        label: i + 1 < steps.length ? "Complete step" : "Complete order",
        kind: "COMPLETE" as const,
        requiresNote: false,
      }))
    )
  }

  function submit(intent: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
    setError(null)
    setFieldErrors({})
    setSaved(false)
    startTransition(async () => {
      const result = await upsertOfferingAction(
        {
          title,
          slug: slug || null,
          type,
          summary,
          description,
          coverImage: coverImage || null,
          coverImageAlt: coverImageAlt || null,
          price,
          currencyId,
          processingTimeDays: Number(processingDays) || 0,
          processingTimeLabel: processingLabel || null,
          paymentTiming,
          isFeatured,
          sortOrder: Number(sortOrder) || 0,
          componentIds: type === "BUNDLE" ? componentIds : [],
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
          intent,
        },
        initial?.id
      )
      if (!result.ok) {
        setError(result.formError ?? "Unable to save the offering.")
        const messages: Record<string, string> = {}
        for (const [key, values] of Object.entries(result.fieldErrors ?? {})) {
          if (values[0]) messages[key] = values[0]
        }
        setFieldErrors(messages)
        return
      }
      setSaved(true)
      if (result.id && result.id !== initial?.id) {
        router.push(`/admin/offerings/${result.id}/edit`)
      }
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
            <FieldLabel htmlFor="offering-title">Title</FieldLabel>
            <Input
              id="offering-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isPending}
              required
            />
            {err("title")}
          </Field>
          <Field>
            <FieldLabel htmlFor="offering-slug">
              Slug (blank = from title)
            </FieldLabel>
            <Input
              id="offering-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              disabled={isPending}
              placeholder={slugify(title) || "my-offering"}
            />
            {err("slug")}
          </Field>
          <Field>
            <FieldLabel htmlFor="offering-type">Type</FieldLabel>
            <select
              id="offering-type"
              className={selectClass}
              value={type}
              onChange={(e) => setType(e.target.value)}
              disabled={isPending}
            >
              <option value="PRODUCT">Product</option>
              <option value="SERVICE">Service</option>
              <option value="BUNDLE">Bundle</option>
            </select>
            {err("type")}
          </Field>
          <Field>
            <FieldLabel htmlFor="offering-sort">Sort order</FieldLabel>
            <Input
              id="offering-sort"
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              disabled={isPending}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="offering-summary">Summary</FieldLabel>
          <Textarea
            id="offering-summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            disabled={isPending}
            rows={2}
            required
          />
          {err("summary")}
        </Field>
        <Field>
          <FieldLabel htmlFor="offering-description">
            Description (HTML kept: headings, lists, links…)
          </FieldLabel>
          <Textarea
            id="offering-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isPending}
            rows={6}
            required
          />
          {err("description")}
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="offering-cover">Cover image</FieldLabel>
            <div className="flex flex-wrap items-start gap-2">
              <Input
                id="offering-cover"
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                disabled={isPending}
                placeholder="https://…"
                className="min-w-0 flex-1"
              />
              <UploadCoverButton
                domain="offerings"
                onUploaded={setCoverImage}
              />
            </div>
            {err("coverImage")}
          </Field>
          <Field>
            <FieldLabel htmlFor="offering-cover-alt">Cover alt text</FieldLabel>
            <Input
              id="offering-cover-alt"
              value={coverImageAlt}
              onChange={(e) => setCoverImageAlt(e.target.value)}
              disabled={isPending}
            />
            {err("coverImageAlt")}
          </Field>
        </div>
      </FieldGroup>

      <Card>
        <CardHeader>
          <CardTitle>Price &amp; processing</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid gap-4 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="offering-currency">Currency</FieldLabel>
                <select
                  id="offering-currency"
                  className={selectClass}
                  value={currencyId}
                  onChange={(e) => setCurrencyId(e.target.value)}
                  disabled={isPending}
                >
                  {currencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
                {err("currencyId")}
              </Field>
              <Field>
                <FieldLabel htmlFor="offering-price">
                  Price{" "}
                  {currency
                    ? `(${currency.code}, ${currency.decimalPlaces} decimals)`
                    : ""}
                </FieldLabel>
                <Input
                  id="offering-price"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  disabled={isPending}
                  inputMode="decimal"
                  placeholder={
                    currency?.decimalPlaces === 0 ? "50000" : "49.99"
                  }
                  required
                />
                {err("price")}
              </Field>
              <Field>
                <FieldLabel htmlFor="offering-days">
                  Processing time (days)
                </FieldLabel>
                <Input
                  id="offering-days"
                  type="number"
                  min={0}
                  value={processingDays}
                  onChange={(e) => setProcessingDays(e.target.value)}
                  disabled={isPending}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="offering-days-label">
                  Processing label (optional)
                </FieldLabel>
                <Input
                  id="offering-days-label"
                  value={processingLabel}
                  onChange={(e) => setProcessingLabel(e.target.value)}
                  disabled={isPending}
                  placeholder="e.g. 3–5 business days"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="offering-payment-timing">
                  Payment timing
                </FieldLabel>
                <select
                  id="offering-payment-timing"
                  className={selectClass}
                  value={paymentTiming}
                  onChange={(e) =>
                    setPaymentTiming(e.target.value as typeof paymentTiming)
                  }
                  disabled={isPending}
                >
                  <option value="BEFORE_FULFILLMENT">
                    Before fulfillment starts
                  </option>
                  <option value="BEFORE_COMPLETION">
                    Before completion / handover
                  </option>
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={isFeatured}
                onCheckedChange={(c) => setIsFeatured(c === true)}
                disabled={isPending}
              />
              Featured in storefront
            </label>
          </FieldGroup>
        </CardContent>
      </Card>

      {type === "BUNDLE" ? (
        <Card>
          <CardHeader>
            <CardTitle>Bundle components</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {componentOptions.length ? (
              componentOptions.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={componentIds.includes(c.id)}
                    onCheckedChange={(checked) => {
                      setComponentIds((prev) =>
                        checked === true
                          ? [...prev, c.id]
                          : prev.filter((id) => id !== c.id)
                      )
                    }}
                    disabled={isPending}
                  />
                  {c.title}{" "}
                  <span className="text-muted-foreground">
                    ({c.type} · {c.status})
                  </span>
                </label>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                No non-bundle offerings yet. Create and publish the component
                products/services first.
              </p>
            )}
            {err("componentIds")}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Workflow</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Steps run in order on each order. Add transitions to loop back —
            e.g. a client-review <em>Decline</em> transition pointing at the
            Design step, or Bug fixing → Testing. Orders keep a snapshot of this
            workflow, so edits only affect new orders.
          </p>
          {err("workflowSteps")}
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
                    disabled={isPending || index === 0}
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
                    disabled={isPending || index === steps.length - 1}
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
                    disabled={isPending}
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
                    onChange={(e) =>
                      updateStep(index, { name: e.target.value })
                    }
                    disabled={isPending}
                  />
                </Field>
                <Field>
                  <FieldLabel>Who acts on this step?</FieldLabel>
                  <select
                    className={selectClass}
                    value={step.actorType}
                    onChange={(e) =>
                      updateStep(index, {
                        actorType: e.target.value as StepState["actorType"],
                      })
                    }
                    disabled={isPending}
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
                    disabled={isPending}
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
                  disabled={isPending}
                  rows={2}
                />
              </Field>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={step.isStart}
                    onCheckedChange={(c) => {
                      if (c === true) {
                        setSteps((prev) =>
                          prev.map((s, i) => ({
                            ...s,
                            isStart: i === index,
                          }))
                        )
                      }
                    }}
                    disabled={isPending}
                  />
                  Starting step
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={step.clientVisible}
                    onCheckedChange={(c) =>
                      updateStep(index, { clientVisible: c === true })
                    }
                    disabled={isPending}
                  />
                  Visible to client
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={step.requiresPayment}
                    onCheckedChange={(c) =>
                      updateStep(index, { requiresPayment: c === true })
                    }
                    disabled={isPending}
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
              disabled={isPending}
              onClick={addStep}
            >
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              Add step
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isPending || !steps.length}
              onClick={generateSequential}
            >
              Generate sequential flow
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">Transitions</p>
            {err("workflowTransitions")}
            {transitions.map((t, index) => (
              <div
                key={index}
                className="grid items-end gap-3 rounded-lg border p-3 md:grid-cols-[1fr_1fr_1fr_auto]"
              >
                <Field>
                  <FieldLabel>From</FieldLabel>
                  <select
                    className={selectClass}
                    value={t.fromKey}
                    onChange={(e) =>
                      setTransitions((prev) =>
                        prev.map((x, i) =>
                          i === index ? { ...x, fromKey: e.target.value } : x
                        )
                      )
                    }
                    disabled={isPending}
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
                    className={selectClass}
                    value={t.toKey ?? ""}
                    onChange={(e) =>
                      setTransitions((prev) =>
                        prev.map((x, i) =>
                          i === index
                            ? { ...x, toKey: e.target.value || null }
                            : x
                        )
                      )
                    }
                    disabled={isPending}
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
                        setTransitions((prev) =>
                          prev.map((x, i) =>
                            i === index ? { ...x, label: e.target.value } : x
                          )
                        )
                      }
                      disabled={isPending}
                      placeholder="Approve"
                    />
                    <select
                      className={selectClass}
                      value={t.kind}
                      onChange={(e) =>
                        setTransitions((prev) =>
                          prev.map((x, i) =>
                            i === index
                              ? {
                                  ...x,
                                  kind: e.target
                                    .value as TransitionState["kind"],
                                }
                              : x
                          )
                        )
                      }
                      disabled={isPending}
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
                        setTransitions((prev) =>
                          prev.map((x, i) =>
                            i === index ? { ...x, requiresNote: c === true } : x
                          )
                        )
                      }
                      disabled={isPending}
                    />
                    Note required
                  </label>
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  disabled={isPending}
                  aria-label="Remove transition"
                  onClick={() =>
                    setTransitions((prev) => prev.filter((_, i) => i !== index))
                  }
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="outline"
                disabled={isPending || !steps.length}
                onClick={() =>
                  setTransitions((prev) => [
                    ...prev,
                    {
                      fromKey: steps[0].key,
                      toKey: steps[1]?.key ?? null,
                      label: "Complete step",
                      kind: "COMPLETE",
                      requiresNote: false,
                    },
                  ])
                }
              >
                <PlusIcon aria-hidden="true" data-icon="inline-start" />
                Add transition
              </Button>
            </div>
          </div>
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
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={isPending}
          onClick={() => submit("DRAFT")}
        >
          {isPending ? "Saving…" : "Save draft"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={isPending}
          onClick={() => submit("PUBLISHED")}
        >
          Publish
        </Button>
        {initial ? (
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => submit("ARCHIVED")}
          >
            Save &amp; archive
          </Button>
        ) : null}
      </div>
    </div>
  )
}
