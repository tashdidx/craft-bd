import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, Boxes, ImageOff, Plus } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminFilterPills } from "@/components/admin/admin-filter-pills";
import { AdminNotice } from "@/components/admin/admin-notice";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPageSkeleton } from "@/components/admin/admin-page-skeleton";
import { AdminSearchForm } from "@/components/admin/admin-search-form";
import { ProductStatusBadge } from "@/components/admin/admin-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireArtisan } from "@/lib/auth";
import {
  PRODUCT_STATUSES,
  parseProductStatusFilter,
  searchParam,
} from "@/lib/admin";
import { PRODUCT_STATUS_LABELS } from "@/lib/constants";
import { getArtisanProducts } from "@/lib/data/artisan";
import { formatBdt } from "@/lib/format";

export const metadata: Metadata = {
  title: "Crafts",
  description: "Manage your studio's catalogue pieces.",
  robots: { index: false, follow: false },
};

const FILTER_OPTIONS = [
  { value: "all", label: "All" },
  ...PRODUCT_STATUSES.map((status) => ({
    value: status,
    label: PRODUCT_STATUS_LABELS[status],
  })),
];

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function ArtisanProductsPage(props: ProductsPageProps) {
  return (
    <Suspense fallback={<AdminPageSkeleton rows={5} />}>
      <ArtisanProductsContent {...props} />
    </Suspense>
  );
}

async function ArtisanProductsContent({ searchParams }: ProductsPageProps) {
  const current = await requireArtisan("/artisan/products");
  const search = await searchParams;
  const status = parseProductStatusFilter(search.status);
  const q = searchParam(search.q);
  const products = await getArtisanProducts(current.artisan.id, { status, q });

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-6 sm:py-12">
      <AdminPageHeader
        eyebrow="Artisan workspace"
        title="Crafts"
        description={`${products.length} ${
          products.length === 1 ? "piece" : "pieces"
        }${q ? ` matching “${q}”` : ""}. Add a new craft, adjust price and stock, or publish and archive pieces.`}
      >
        <Button asChild size="sm">
          <Link href="/artisan/products/new">
            <Plus aria-hidden="true" className="size-4" strokeWidth={1.9} />
            New craft
          </Link>
        </Button>
      </AdminPageHeader>

      <AdminNotice notice={search.notice} />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <AdminFilterPills
          basePath="/artisan/products"
          current={status}
          options={FILTER_OPTIONS}
          q={q}
        />
        <AdminSearchForm
          basePath="/artisan/products"
          status={status}
          q={q}
          placeholder="Search craft title"
        />
      </div>

      {products.length === 0 ? (
        <div className="mt-8">
          <AdminEmptyState
            icon={Boxes}
            title={q ? "No pieces match that search" : "No pieces in this view"}
            description={
              q
                ? "Search matches the craft title. Clear the search or choose another status."
                : "Add your first craft to publish it in the catalogue."
            }
          />
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {products.map(({ product, category, primaryImage }) => (
            <li
              key={product.id}
              className="rounded-3xl border border-border bg-card p-4 sm:p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <span className="relative block h-24 w-full shrink-0 overflow-hidden rounded-2xl border border-border bg-secondary sm:size-20">
                  {primaryImage ? (
                    <Image
                      src={primaryImage.url}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 100vw, 80px"
                      className="object-cover"
                    />
                  ) : (
                    <span className="grid h-full place-items-center text-muted-foreground">
                      <ImageOff
                        aria-hidden="true"
                        className="size-4"
                        strokeWidth={1.5}
                      />
                    </span>
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/artisan/products/${product.id}`}
                      className="text-sm font-semibold underline-offset-4 hover:text-primary hover:underline"
                    >
                      {product.title}
                    </Link>
                    <ProductStatusBadge status={product.status} />
                    {product.status === "published" &&
                    product.stock_quantity <= 3 ? (
                      <Badge variant="warning">
                        {product.stock_quantity === 0
                          ? "Out of stock"
                          : `Low stock · ${product.stock_quantity}`}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {category?.name ?? "Uncategorised"} · Stock{" "}
                    {product.stock_quantity} · {formatBdt(product.price_bdt)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <Link
                      href={`/artisan/products/${product.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Edit craft
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-3.5"
                        strokeWidth={1.8}
                      />
                    </Link>
                    {product.status === "published" ? (
                      <Link
                        href={`/products/${product.slug}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        View public page
                      </Link>
                    ) : null}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
