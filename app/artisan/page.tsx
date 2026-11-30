import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  PackageCheck,
  Scissors,
} from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPageSkeleton } from "@/components/admin/admin-page-skeleton";
import { AdminStatCard } from "@/components/admin/admin-stat-card";
import { OrderStatusBadge } from "@/components/commerce/order-status-tracker";
import { CustomOrderStatusBadge } from "@/components/custom-orders/custom-order-status";
import { requireArtisan } from "@/lib/auth";
import { getArtisanOverview } from "@/lib/data/artisan";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Artisan workspace",
  description: "Manage your Craft BD studio, orders, and commissions.",
  robots: { index: false, follow: false },
};

export default function ArtisanOverviewPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton rows={4} />}>
      <ArtisanOverviewContent />
    </Suspense>
  );
}

async function ArtisanOverviewContent() {
  const current = await requireArtisan("/artisan");
  const overview = await getArtisanOverview(current.artisan.id);
  const { counts, queues } = overview;
  const studioName =
    current.artisan.workshop_name || current.artisan.display_name;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-12">
      <AdminPageHeader
        eyebrow="Artisan workspace"
        title={studioName}
        description={`${current.artisan.craft_specialization} · ${current.artisan.district}. Fulfil the orders that contain your pieces, answer bespoke requests, and keep your catalogue current.`}
      >
        <Link
          href={`/artisans/${current.artisan.slug}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-primary/40"
        >
          View public profile
          <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.8} />
        </Link>
      </AdminPageHeader>

      <section aria-label="Studio at a glance" className="mt-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AdminStatCard
            label="Orders awaiting action"
            value={counts.orders.awaitingAction}
            detail="Pending or in preparation"
            href="/artisan/orders"
            icon={PackageCheck}
          />
          <AdminStatCard
            label="Requests to answer"
            value={counts.customOrders.open}
            detail="Submitted or awaiting a quote"
            href="/artisan/custom-orders"
            icon={Scissors}
          />
          <AdminStatCard
            label="Published crafts"
            value={counts.products.published}
            detail={`${counts.products.draft} in draft`}
            href="/artisan/products"
            icon={Boxes}
          />
          <AdminStatCard
            label="Low stock"
            value={counts.products.lowStock}
            detail="Published pieces at 3 or fewer"
            href="/artisan/products"
            icon={ClipboardList}
          />
        </div>
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="order-queue-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="order-queue-heading" className="text-xl leading-tight">
              Orders to fulfil
            </h2>
            <Link
              href="/artisan/orders"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              All orders
              <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
            </Link>
          </div>

          {queues.orders.length === 0 ? (
            <div className="mt-4">
              <AdminEmptyState
                icon={PackageCheck}
                title="No orders need you right now"
                description="New orders appear here when a customer buys one of your pieces."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {queues.orders.map(({ order, customer, ownItemCount, shared }) => (
                <li
                  key={order.id}
                  className="rounded-3xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/artisan/orders/${order.order_number}`}
                      className="font-mono text-xs font-semibold underline-offset-4 hover:text-primary hover:underline"
                    >
                      {order.order_number}
                    </Link>
                    <OrderStatusBadge status={order.status} />
                  </div>
                  <p className="mt-2 text-sm font-medium">
                    {customer?.fullName ?? "Customer"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {ownItemCount} {ownItemCount === 1 ? "piece" : "pieces"} of
                    yours · placed {formatDate(order.placed_at)}
                    {shared ? " · shared order" : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="custom-queue-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="custom-queue-heading" className="text-xl leading-tight">
              Bespoke requests
            </h2>
            <Link
              href="/artisan/custom-orders"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              All requests
              <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
            </Link>
          </div>

          {queues.customOrders.length === 0 ? (
            <div className="mt-4">
              <AdminEmptyState
                icon={Scissors}
                title="No open requests"
                description="Customers who ask your studio for a custom piece will appear here."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {queues.customOrders.map(({ order, customer, category }) => (
                <li
                  key={order.id}
                  className="rounded-3xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/artisan/custom-orders/${order.request_code}`}
                      className="font-mono text-xs font-semibold underline-offset-4 hover:text-primary hover:underline"
                    >
                      {order.request_code}
                    </Link>
                    <CustomOrderStatusBadge status={order.status} />
                  </div>
                  <p className="mt-2 text-sm font-medium">{order.product_type}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {customer?.fullName ?? "Customer"}
                    {category ? ` · ${category.name}` : ""} ·{" "}
                    {formatDate(order.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
