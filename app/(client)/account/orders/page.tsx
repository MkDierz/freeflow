import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireSession } from "@/lib/auth/session"
import { getClientOrders } from "@/lib/commerce/queries"
import { formatMoney } from "@/lib/finance/money"
import { formatDateTimeInSiteTimeZone } from "@/lib/finance/time"

export default async function MyOrdersPage() {
  const session = await requireSession()
  const orders = await getClientOrders(session.user.id)

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 lg:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">My Orders</h1>
        <p className="text-muted-foreground">
          Bookings and purchases from companies on Freeflow — including any
          company you also work for.
        </p>
      </div>

      {orders.length ? (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <Link
              key={order.id}
              href={`/account/orders/${order.id}`}
              className="block"
            >
              <Card className="hover:bg-accent/40">
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">
                      {order.offeringTitle}
                    </CardTitle>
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
                  <CardDescription>
                    from {order.companyName} ·{" "}
                    {formatDateTimeInSiteTimeZone(order.createdAt)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center gap-4 text-sm">
                  <span className="font-medium">
                    {formatMoney(order.totalAmount, order.currency)}
                  </span>
                  {order.currentStepName ? (
                    <span className="text-muted-foreground">
                      Now: {order.currentStepName}
                    </span>
                  ) : null}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
          <p className="font-medium">No orders yet</p>
          <p className="text-sm text-muted-foreground">
            Browse a company storefront and book a product or service — it will
            show up here with live progress.
          </p>
          <Link href="/posts" className="text-sm font-medium hover:underline">
            Browse posts
          </Link>
        </div>
      )}
    </div>
  )
}
