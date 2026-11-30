import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPageSkeleton } from "@/components/admin/admin-page-skeleton";
import { ArtisanProductForm } from "@/components/artisan/artisan-product-form";
import { requireArtisan } from "@/lib/auth";
import { createArtisanProductAction } from "@/lib/actions/artisan";
import { getArtisanCategories } from "@/lib/data/artisan";

export const metadata: Metadata = {
  title: "New craft",
  description: "Add a piece to your studio's catalogue.",
  robots: { index: false, follow: false },
};

export default function NewArtisanProductPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton rows={4} />}>
      <NewArtisanProductContent />
    </Suspense>
  );
}

async function NewArtisanProductContent() {
  await requireArtisan("/artisan/products/new");
  const categories = await getArtisanCategories();

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-6 sm:py-12">
      <Link
        href="/artisan/products"
        className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.8} />
        All crafts
      </Link>

      <div className="mt-5">
        <AdminPageHeader
          eyebrow="Artisan workspace"
          title="New craft"
          description="Add a piece to your catalogue. Save it as a draft until the details and photo are ready, then publish it."
        />
      </div>

      <div className="mt-8">
        <ArtisanProductForm
          action={createArtisanProductAction}
          categories={categories}
          submitLabel="Save craft"
        />
      </div>
    </div>
  );
}
