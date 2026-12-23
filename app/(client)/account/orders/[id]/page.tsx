import Link from "next/link"
import { notFound } from "next/navigation"

import {
  ClaimPaymentForm,
  WorkflowTransitionForm,
  type TransitionOption,
} from "@/components/commerce/order-actions"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireSession } from "@/lib/auth/session"
import { getClientOrder } from "@/lib/commerce/queries"
import { prisma } from "@/lib/db"
import { formatMoney } from "@/lib/finance/money"
import { formatDateTimeInSiteTimeZone } from "@/lib/finance/time"

export default async function ClientOrderPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const session = await requireSession()
  const order = await getClientOrder(id, session.user.id)
  if (!order) notFound()

  const settings = await prisma.companyCommerceSettings.findUnique({
    where: { companyId: order.companyId },
    select: { paymentInstructions: true },
  })

  const closed = order.status === "COMPLETED" || order.status === "CANCELLED"
  const activeStep = order.steps.find((s) => s.status === "ACTIVE")
  const clientTransitions: TransitionOption[] =
    activeStep?.actorType === "CLIENT"
      ? activeStep.transitionsFrom.map((t) => ({
          id: t.id,
          label: t.label,
          kind: t.kind,
          requiresNote: t.requiresNote,
          toName:
            t.toStepId != null
              ? (order.steps.find((s) => s.id === t.toStepId)?.name ?? null)
              : null,
        }))
      : []

  const visibleSteps = order.steps.filter((s) => s.clientVisible)

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 lg:px-6">
      <Link
        href="/account/orders"
        className="text-sm font-medium hover:underline"
      >
        ← My orders
      </Link>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {order.offeringTitle}
          </h1>
          <Badge variant="outline">{order.offeringType}</Badge>
          <Badge
            variant={
              order.status === "COMPLETED"
                ? "default"
                : order.status === "CANCELLED"
                  ? "destructive"
                  : "secondary"
            }
          >
            {order.status.replace("_", " ")}
          </Badge>
          <Badge
            variant={order.paymentStatus === "PAID" ? "default" : "outline"}
          >
            {order.paymentStatus.replace("_", " ")}
          </Badge>
        </div>
        <p className="text-muted-foreground">
          from{" "}
          <Link
            href={`/company/${order.company.slug}/shop`}
            className="font-medium hover:underline"
          >
            {order.company.name}
          </Link>{" "}
          · {formatMoney(order.totalAmount, order.currency)} · qty{" "}
          {order.quantity} · ordered{" "}
          {formatDateTimeInSiteTimeZone(order.createdAt)}
          {order.estimatedCompletionAt
            ? ` · estimated ${formatDateTimeInSiteTimeZone(order.estimatedCompletionAt)}`
            : ""}
        </p>
        {order.requirementsNote ? (
          <p className="text-sm text-muted-foreground">
            Your note: {order.requirementsNote}
          </p>
        ) : null}
        {order.bundleLines.length ? (
          <p className="text-sm text-muted-foreground">
            Includes:{" "}
            {order.bundleLines
              .map((l) => `${l.nameSnapshot} × ${l.quantity}`)
              .join(", ")}
          </p>
        ) : null}
      </div>

      {order.paymentStatus !== "PAID" && order.status !== "CANCELLED" ? (
        <Card>
          <CardHeader>
            <CardTitle>Payment</CardTitle>
            <CardDescription>
              {order.paymentTiming === "BEFORE_FULFILLMENT"
                ? "Pay manually, then submit the reference below. Work starts once the company verifies it."
                : "Pay manually before handover, then submit the reference below."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm">
              Amount due:{" "}
              <strong>{formatMoney(order.totalAmount, order.currency)}</strong>
            </p>
            {settings?.paymentInstructions ? (
              <p className="rounded-md bg-muted p-3 text-sm whitespace-pre-wrap">
                {settings.paymentInstructions}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Follow the payment instructions the company gave you, then
                submit the reference.
              </p>
            )}
            {order.paymentStatus === "PAYMENT_CLAIMED" ? (
              <p className="text-sm text-muted-foreground">
                Waiting for the company to verify your payment
                {order.paymentReference
                  ? ` (ref ${order.paymentReference})`
                  : ""}
                . You can resubmit if you paid with a different reference.
              </p>
            ) : null}
            <ClaimPaymentForm orderId={order.id} />
          </CardContent>
        </Card>
      ) : order.paymentStatus === "PAID" ? (
        <Card>
          <CardHeader>
            <CardTitle>Payment confirmed</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>
              {formatMoney(order.totalAmount, order.currency)} received
              {order.paidVerifiedAt
                ? ` · verified ${formatDateTimeInSiteTimeZone(order.paidVerifiedAt)}`
                : ""}
              .
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Progress</CardTitle>
          <CardDescription>
            {activeStep?.clientVisible
              ? `Current step: ${activeStep.name}`
              : activeStep
                ? "The company is working on your order"
                : closed
                  ? "This order is closed"
                  : "Waiting for payment to start"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {visibleSteps.length ? (
            <ol className="flex flex-col gap-2">
              {visibleSteps.map((step) => (
                <li
                  key={step.id}
                  className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <span className="font-medium">{step.name}</span>
                  <Badge
                    variant={
                      step.status === "ACTIVE"
                        ? "default"
                        : step.status === "COMPLETED"
                          ? "secondary"
                          : "outline"
                    }
                    className="ms-auto"
                  >
                    {step.status.replace("_", " ")}
                  </Badge>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">
              Progress details appear here as the company updates your order.
            </p>
          )}

          {activeStep?.actorType === "CLIENT" && !closed ? (
            <div className="flex flex-col gap-2 rounded-md bg-muted p-3">
              <p className="text-sm font-medium">
                Your turn: {activeStep.name}
              </p>
              {activeStep.instructions ? (
                <p className="text-sm text-muted-foreground">
                  {activeStep.instructions}
                </p>
              ) : null}
              <WorkflowTransitionForm
                key={activeStep.id}
                orderId={order.id}
                transitions={clientTransitions}
                actor="client"
                actorLabel="Your response"
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {order.history.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-2 text-sm">
              {order.history.map((h) => (
                <li key={h.id} className="rounded-md border p-2">
                  <p className="font-medium">{h.label}</p>
                  <p className="text-muted-foreground">
                    {formatDateTimeInSiteTimeZone(h.createdAt)}
                    {h.actorType === "CLIENT" ? " · you" : " · company"}
                    {h.note ? ` · ${h.note}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
