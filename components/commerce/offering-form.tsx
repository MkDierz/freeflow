"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { upsertOfferingAction } from "@/lib/actions/commerce"
import { loadWorkflowTemplateGraphAction } from "@/lib/actions/workflows"
import { slugify } from "@/lib/content"
import type { WorkflowTemplateOption } from "@/lib/commerce/workflow-templates"
import { UploadCoverButton } from "@/components/shared/upload-cover-button"
import {
  WorkflowBuilder,
  toBuilderStep,
  type WorkflowBuilderStep,
  type WorkflowBuilderTransition,
} from "@/components/commerce/workflow-builder"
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
  workflowTemplateId: string | null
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

const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"

export function OfferingForm({
  initial,
  currencies,
  componentOptions,
  templates,
}: {
  initial?: OfferingFormInitial | null
  currencies: OfferingCurrencyOption[]
  componentOptions: ComponentOption[]
  templates: WorkflowTemplateOption[]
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
  const [steps, setSteps] = useState<WorkflowBuilderStep[]>(
    (initial?.steps ?? []).map(toBuilderStep)
  )
  const [transitions, setTransitions] = useState<WorkflowBuilderTransition[]>(
    initial?.transitions ?? []
  )
  const [workflowMode, setWorkflowMode] = useState<"custom" | "template">(
    initial?.workflowTemplateId ? "template" : "custom"
  )
  const [templateId, setTemplateId] = useState(
    initial?.workflowTemplateId ?? ""
  )

  const currency = useMemo(
    () => currencies.find((c) => c.id === currencyId),
    [currencies, currencyId]
  )

  function copyTemplateToCustom() {
    if (!templateId) return
    setError(null)
    startTransition(async () => {
      const graph = await loadWorkflowTemplateGraphAction(templateId)
      if (!graph) {
        setError("Workflow template not found.")
        return
      }
      setSteps(graph.steps.map(toBuilderStep))
      setTransitions(graph.transitions)
      setWorkflowMode("custom")
    })
  }

  function submit(intent: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
    if (workflowMode === "template" && !templateId) {
      setError("Choose a workflow template, or switch to a custom workflow.")
      return
    }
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
          workflowTemplateId:
            workflowMode === "template" ? templateId || null : null,
          workflowSteps:
            workflowMode === "template"
              ? []
              : steps.map((s) => ({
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
          workflowTransitions:
            workflowMode === "template"
              ? []
              : transitions.map((t) => ({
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
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={workflowMode === "custom" ? "default" : "outline"}
              disabled={isPending}
              onClick={() => setWorkflowMode("custom")}
            >
              Custom workflow
            </Button>
            <Button
              type="button"
              size="sm"
              variant={workflowMode === "template" ? "default" : "outline"}
              disabled={isPending}
              onClick={() => setWorkflowMode("template")}
            >
              Use a template
            </Button>
          </div>
          {workflowMode === "template" ? (
            templates.length ? (
              <div className="flex flex-col gap-3">
                <Field>
                  <FieldLabel htmlFor="offering-workflow-template">
                    Workflow template
                  </FieldLabel>
                  <select
                    id="offering-workflow-template"
                    className={selectClass}
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                    disabled={isPending}
                  >
                    <option value="">Choose a template…</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.stepCount}{" "}
                        {t.stepCount === 1 ? "step" : "steps"})
                      </option>
                    ))}
                  </select>
                </Field>
                {err("workflowTemplateId")}
                <p className="text-sm text-muted-foreground">
                  Orders from this offering run the template&apos;s steps.
                  Template edits apply here too — orders keep their own
                  snapshot.
                </p>
                {templateId ? (
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={copyTemplateToCustom}
                    >
                      Copy template to custom
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No workflow templates yet. Create one under{" "}
                <Link
                  href="/admin/workflows/new"
                  className="font-medium hover:underline"
                >
                  Workflows
                </Link>
                , or switch to a custom workflow.
              </p>
            )
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Steps run in order on each order. Add transitions to loop back —
                e.g. a client-review <em>Decline</em> transition pointing at the
                Design step, or Bug fixing → Testing. Orders keep a snapshot of
                this workflow, so edits only affect new orders.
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
            </>
          )}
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
