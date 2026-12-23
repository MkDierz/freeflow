import Link from "next/link"
import { notFound } from "next/navigation"

import {
  CancelOrderForm,
  ClonePreviousTasksButton,
  CreateTaskForm,
  OrderManagerAssign,
  PaymentVerifyForm,
  StepAssigneeSelect,
  TaskAssigneeSelect,
  TaskStatusSelect,
  WorkflowTransitionForm,
  type TransitionOption,
} from "@/components/commerce/order-actions"
import { SiteHeader } from "@/components/shared/site-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getTenantContext, requireSession } from "@/lib/auth/session"
import {
  getCompanyMembers,
  getPaymentOptions,
  getStaffOrder,
  type OrderDetail,
} from "@/lib/commerce/queries"
import { formatMoney } from "@/lib/finance/money"
import {
  formatDateTimeInSiteTimeZone,
  formatInstantForInput,
} from "@/lib/finance/time"

type Task = OrderDetail["tasks"][number]
type Step = OrderDetail["steps"][number]

function memberName(
  membership:
    { user: { name: string; publicName: string | null } } | null | undefined
) {
  if (!membership) return "—"
  return membership.user.publicName ?? membership.user.name
}

function TaskRow({
  task,
  members,
  canManage,
  depth = 0,
}: {
  task: Task
  members: Array<{ id: string; label: string }>
  canManage: boolean
  depth?: number
}) {
  return (
    <li
      className="flex flex-col gap-2 rounded-md border p-3"
      style={depth ? { marginLeft: depth * 24 } : undefined}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{task.title}</span>
        <Badge variant="outline">{task.priority}</Badge>
        {task.isRequired ? <Badge variant="secondary">Required</Badge> : null}
        {task.dueAt ? (
          <span className="text-sm text-muted-foreground">
            Due {formatDateTimeInSiteTimeZone(task.dueAt)}
          </span>
        ) : null}
      </div>
      {task.description ? (
        <p className="text-sm text-muted-foreground">{task.description}</p>
      ) : null}
      {canManage ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <TaskStatusSelect taskId={task.id} status={task.status} />
          <TaskAssigneeSelect
            taskId={task.id}
            value={task.assigneeMembershipId}
            members={members}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {task.status.replace("_", " ")} · {memberName(task.assignee)}
        </p>
      )}
    </li>
  )
}

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  await requireSession()
  const tenant = await getTenantContext()
  if (!tenant) notFound()
  const features = tenant.features
  if (
    !features.includes("orders") &&
    !features.includes("tasks") &&
    !features.includes("payments")
  ) {
    notFound()
  }

  const order = await getStaffOrder(id, tenant)
  if (!order) notFound()

  const isAdmin = tenant.isCompanyAdmin
  const isPm = order.projectManagerMembershipId === tenant.membershipId
  const canPayments = features.includes("payments")
  const canOrders = features.includes("orders")
  const canManage = isAdmin || isPm || canOrders
  const canCreateTasks =
    canManage || (features.includes("tasks") && (isPm || isAdmin))
  const transitionActor: "staff" | "worker" = canOrders ? "staff" : "worker"

  const [members, paymentOptions] = await Promise.all([
    canManage ? getCompanyMembers(tenant.companyId) : Promise.resolve([]),
    canPayments && order.paymentStatus !== "PAID"
      ? getPaymentOptions(tenant.companyId, order.currencyId)
      : Promise.resolve(null),
  ])
  const memberOptions = members.map((m) => ({ id: m.id, label: m.label }))

  const categoryById = new Map(
    (paymentOptions?.categories ?? []).map((c) => [c.id, c])
  )
  const categoryOptions = (paymentOptions?.categories ?? []).map((c) => ({
    id: c.id,
    label: c.parentId
      ? `${categoryById.get(c.parentId)?.name ?? "Category"} › ${c.name}`
      : c.name,
  }))

  const activeStep = order.steps.find((s) => s.status === "ACTIVE")
  const activeTransitions: TransitionOption[] = (
    activeStep?.transitionsFrom ?? []
  ).map((t) => ({
    id: t.id,
    label: t.label,
    kind: t.kind,
    requiresNote: t.requiresNote,
    toName:
      t.toStepId != null
        ? (order.steps.find((s) => s.id === t.toStepId)?.name ?? null)
        : null,
  }))

  const tasksByStep = new Map<string | null, Task[]>()
  for (const task of order.tasks) {
    const key = task.orderStepId
    const list = tasksByStep.get(key) ?? []
    list.push(task)
    tasksByStep.set(key, list)
  }

  function renderTasksForStep(step: Step | null) {
    const all = tasksByStep.get(step?.id ?? null) ?? []
    const currentVisit = step?.visitCount ?? null
    const stepIsActive = step?.status === "ACTIVE"
    const visible = all.filter(
      (t) =>
        t.parentTaskId != null ||
        currentVisit == null ||
        t.stepVisitNumber == null ||
        t.stepVisitNumber === currentVisit ||
        t.status !== "TODO" ||
        !stepIsActive
    )
    const topLevel = visible.filter((t) => !t.parentTaskId)
    if (!visible.length) {
      return <p className="text-sm text-muted-foreground">No tasks yet.</p>
    }
    return (
      <ul className="flex flex-col gap-2">
        {topLevel.map((task) => (
          <span key={task.id} className="flex flex-col gap-2">
            <TaskRow
              task={task}
              members={memberOptions}
              canManage={canManage}
            />
            {visible
              .filter((child) => child.parentTaskId === task.id)
              .map((child) => (
                <TaskRow
                  key={child.id}
                  task={child}
                  members={memberOptions}
                  canManage={canManage}
                  depth={1}
                />
              ))}
          </span>
        ))}
        {/* Orphaned subtasks whose parent was filtered out */}
        {visible
          .filter(
            (t) =>
              t.parentTaskId != null &&
              !topLevel.some((parent) => parent.id === t.parentTaskId)
          )
          .map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              members={memberOptions}
              canManage={canManage}
              depth={1}
            />
          ))}
      </ul>
    )
  }

  const stepOptions = order.steps.map((s) => ({
    id: s.id,
    label: `${s.name} (${s.status.replace("_", " ")})`,
  }))
  const stepNameById = new Map(order.steps.map((s) => [s.id, s.name]))
  const parentOptions = order.tasks
    .filter((t) => !t.parentTaskId)
    .map((t) => ({
      id: t.id,
      label: `${t.title}${t.orderStepId ? ` — ${stepNameById.get(t.orderStepId) ?? ""}` : ""}`,
    }))

  const closed = order.status === "COMPLETED" || order.status === "CANCELLED"

  return (
    <>
      <SiteHeader title="Order Detail" backHref="/admin/orders" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-semibold tracking-tight">
                  {order.offeringTitle}
                </h2>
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
                  variant={
                    order.paymentStatus === "PAID" ? "default" : "outline"
                  }
                >
                  {order.paymentStatus.replace("_", " ")}
                </Badge>
              </div>
              <p className="text-muted-foreground">
                {formatMoney(order.totalAmount, order.currency)} · qty{" "}
                {order.quantity} · ordered{" "}
                {formatDateTimeInSiteTimeZone(order.createdAt)}
                {order.estimatedCompletionAt
                  ? ` · estimated completion ${formatDateTimeInSiteTimeZone(order.estimatedCompletionAt)}`
                  : ""}
              </p>
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Client &amp; sale</CardTitle>
                  <CardDescription>
                    {order.source === "CLIENT_BOOKING"
                      ? "Booked by the client through the storefront"
                      : "Logged by staff"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
                  <p>
                    <span className="font-medium">
                      {order.clientNameSnapshot}
                    </span>
                    {order.clientEmailSnapshot
                      ? ` · ${order.clientEmailSnapshot}`
                      : ""}
                    {order.clientPhoneSnapshot
                      ? ` · ${order.clientPhoneSnapshot}`
                      : ""}
                  </p>
                  {order.requirementsNote ? (
                    <p className="text-muted-foreground">
                      {order.requirementsNote}
                    </p>
                  ) : null}
                  {order.requestedDate ? (
                    <p>
                      Requested by:{" "}
                      {formatDateTimeInSiteTimeZone(order.requestedDate)}
                    </p>
                  ) : null}
                  {order.bundleLines.length ? (
                    <div>
                      <p className="font-medium">Bundle includes</p>
                      <ul className="list-disc ps-5 text-muted-foreground">
                        {order.bundleLines.map((line) => (
                          <li key={line.id}>
                            {line.nameSnapshot} × {line.quantity}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">Project manager</p>
                    {canManage ? (
                      <OrderManagerAssign
                        orderId={order.id}
                        value={order.projectManagerMembershipId}
                        members={memberOptions}
                      />
                    ) : (
                      <p>{memberName(order.projectManager)}</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Payment</CardTitle>
                  <CardDescription>
                    {order.paymentTiming === "BEFORE_FULFILLMENT"
                      ? "Payment is verified before fulfillment starts"
                      : "Payment is verified before completion/handover"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
                  {order.paymentReference ? (
                    <p>
                      Client claim: <strong>{order.paymentReference}</strong>
                      {order.paymentClaimNote
                        ? ` — ${order.paymentClaimNote}`
                        : ""}
                      {order.paymentClaimedAt
                        ? ` (${formatDateTimeInSiteTimeZone(order.paymentClaimedAt)})`
                        : ""}
                    </p>
                  ) : null}
                  {order.financeTransaction ? (
                    <p>
                      Recorded in finance:{" "}
                      <Link
                        href={`/finance/transactions/${order.financeTransaction.id}/edit`}
                        className="font-medium text-primary hover:underline"
                      >
                        {formatMoney(
                          order.financeTransaction.amount,
                          order.currency
                        )}{" "}
                        · {order.financeTransaction.wallet.name} ·{" "}
                        {order.financeTransaction.category.name}
                      </Link>
                      {order.paidVerifiedAt
                        ? ` (verified ${formatDateTimeInSiteTimeZone(order.paidVerifiedAt)})`
                        : ""}
                    </p>
                  ) : null}
                  {canPayments && order.paymentStatus !== "PAID" ? (
                    paymentOptions ? (
                      <PaymentVerifyForm
                        orderId={order.id}
                        wallets={paymentOptions.wallets}
                        categories={categoryOptions}
                        defaultWalletId={
                          paymentOptions.settings?.defaultSalesWalletId
                        }
                        defaultCategoryId={
                          paymentOptions.settings?.defaultSalesCategoryId
                        }
                        occurredAtDefault={formatInstantForInput(new Date())}
                      />
                    ) : (
                      <p className="text-muted-foreground">
                        No wallet in this currency yet — create one in Finance
                        to record the payment.
                      </p>
                    )
                  ) : null}
                  {order.paymentStatus === "PAID" ? (
                    <p className="text-muted-foreground">
                      Paid and recorded. The linked finance transaction is
                      locked; cancel/refund from this page instead.
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Workflow</CardTitle>
                <CardDescription>
                  {activeStep
                    ? `Current: ${activeStep.name} (visit ${activeStep.visitCount})`
                    : closed
                      ? "This order is closed"
                      : "Waiting for payment before fulfillment starts"}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <ol className="flex flex-col gap-2">
                  {order.steps.map((step) => (
                    <li
                      key={step.id}
                      className="flex flex-col gap-2 rounded-md border p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{step.name}</span>
                        <Badge
                          variant={
                            step.status === "ACTIVE"
                              ? "default"
                              : step.status === "COMPLETED"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {step.status.replace("_", " ")}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {
                            {
                              STAFF: "Staff",
                              ASSIGNEE: "Assignee",
                              PROJECT_MANAGER: "PM",
                              CLIENT: "Client",
                            }[step.actorType]
                          }
                          {step.visitCount > 1
                            ? ` · visit ${step.visitCount}`
                            : ""}
                          {step.assignee
                            ? ` · ${memberName(step.assignee)}`
                            : ""}
                          {step.requiresPayment ? " · payment required" : ""}
                        </span>
                        {canManage && step.status === "ACTIVE" ? (
                          <div className="ms-auto w-52">
                            <StepAssigneeSelect
                              orderId={order.id}
                              stepId={step.id}
                              value={step.assigneeMembershipId}
                              members={memberOptions}
                            />
                          </div>
                        ) : null}
                      </div>
                      {step.instructions ? (
                        <p className="text-sm text-muted-foreground">
                          {step.instructions}
                        </p>
                      ) : null}
                      {step.visitCount > 1 && canOrders ? (
                        <ClonePreviousTasksButton
                          orderId={order.id}
                          stepId={step.id}
                        />
                      ) : null}
                    </li>
                  ))}
                </ol>

                {activeStep && !closed ? (
                  activeStep.actorType === "CLIENT" ? (
                    <p className="text-sm text-muted-foreground">
                      Waiting for the client to action this step from their
                      account page.
                    </p>
                  ) : (
                    <WorkflowTransitionForm
                      key={activeStep.id}
                      orderId={order.id}
                      transitions={activeTransitions}
                      actor={transitionActor}
                      actorLabel={`Action “${activeStep.name}”`}
                    />
                  )
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tasks</CardTitle>
                <CardDescription>
                  Break steps into work items; required tasks gate step
                  completion.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                {order.steps.map((step) => (
                  <div key={step.id} className="flex flex-col gap-2">
                    <p className="text-sm font-medium">
                      {step.name}{" "}
                      <span className="font-normal text-muted-foreground">
                        ({step.status.replace("_", " ")})
                      </span>
                    </p>
                    {renderTasksForStep(step)}
                  </div>
                ))}
                {tasksByStep.get(null)?.length ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">General</p>
                    {renderTasksForStep(null)}
                  </div>
                ) : null}

                {canCreateTasks && !closed ? (
                  <CreateTaskForm
                    orderId={order.id}
                    steps={stepOptions}
                    parents={parentOptions}
                    members={memberOptions}
                  />
                ) : null}
              </CardContent>
            </Card>

            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>History</CardTitle>
                </CardHeader>
                <CardContent>
                  {order.history.length ? (
                    <ol className="flex flex-col gap-2 text-sm">
                      {order.history.map((h) => (
                        <li key={h.id} className="rounded-md border p-2">
                          <p className="font-medium">{h.label}</p>
                          <p className="text-muted-foreground">
                            {h.fromStepName
                              ? `${h.fromStepName} → ${h.toStepName ?? "Complete"} · `
                              : ""}
                            {formatDateTimeInSiteTimeZone(h.createdAt)} ·{" "}
                            {h.actorType}
                            {h.note ? ` · ${h.note}` : ""}
                          </p>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No activity yet.
                    </p>
                  )}
                </CardContent>
              </Card>

              {canOrders && !closed ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Cancel order</CardTitle>
                    <CardDescription>
                      {order.paymentStatus === "PAID"
                        ? "A refund expense will be recorded in finance."
                        : "Unpaid orders cancel without finance entries."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <CancelOrderForm
                      orderId={order.id}
                      isPaid={order.paymentStatus === "PAID"}
                    />
                  </CardContent>
                </Card>
              ) : null}
            </div>

            <div>
              <Button
                variant="outline"
                render={<Link href="/admin/orders" />}
                nativeButton={false}
              >
                Back to orders
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
