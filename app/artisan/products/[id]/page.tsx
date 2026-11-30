import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { ProductStatusBadge } from "@/components/admin/admin-badges";
import { AdminPageSkeleton } from "@/components/admin/admin-page-skeleton";
import { ArtisanProductForm } from "@/components/artisan/artisan-product-form";
import { requireArtisan } from "@/lib/auth";
import { updateArtisanProductAction } from "@/lib/actions/artisan";
import {
  getArtisanCategories,
  getArtisanProductById,
} from "@/lib/data/artisan";

export const metadata: Metadata = {
  title: "Edit craft",
  description: "Update one of your studio's catalogue pieces.",
  robots: { index: false, follow: false },
};

interface EditProductPageProps {
  params: Promise<{ id: string }>;
}

export default function EditArtisanProductPage(props: EditProductPageProps) {
  return (
    <Suspense fallback={<AdminPageSkeleton rows={4} />}>
      <EditArtisanProductContent {...props} />
    </Suspense>
  );
}

async function EditArtisanProductContent({ params }: EditProductPageProps) {
  const { id } = await params;
  const current = await requireArtisan(`/artisan/products/${id}`);
  const [product, categories] = await Promise.all([
    getArtisanProductById(current.artisan.id, id),
    getArtisanCategories(),
  ]);

  if (!product) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-6 sm:py-12">
      <Link
        href="/artisan/products"
        className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.8} />
        All crafts
      </Link>

      <header className="mt-5 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-primary">
            Artisan workspace
          </p>
          <h1 className="mt-3 text-3xl leading-tight sm:text-4xl">
            {product.product.title}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ProductStatusBadge status={product.product.status} />
            <span>
              {product.category?.name ?? "Uncategorised"} · updated from your
              studio
            </span>
          </p>
        </div>
        {product.product.status === "published" ? (
          <Link
            href={`/products/${product.product.slug}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-primary/40"
          >
            View public page
            <ArrowUpRight aria-hidden="true" className="size-4" strokeWidth={1.8} />
          </Link>
        ) : null}
      </header>

      <div className="mt-8">
        <ArtisanProductForm
          action={updateArtisanProductAction}
          categories={categories}
          product={product}
          submitLabel="Save changes"
        />
      </div>
    </div>
  );
}
