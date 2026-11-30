import { AdminActionForm } from "@/components/admin/admin-action-form";
import { SubmitButton } from "@/components/commerce/submit-button";
import type { AdminActionState } from "@/lib/admin-state";
import { PRODUCT_STATUSES } from "@/lib/admin";
import { PRODUCT_STATUS_LABELS } from "@/lib/constants";
import type { ProductStatus } from "@/lib/supabase/enums";
import type { AdminProductListItem, Category } from "@/types/domain";

const INPUT_CLASS =
  "mt-1.5 block h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

const TEXTAREA_CLASS =
  "mt-1.5 block w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

const SELECT_CLASS =
  "mt-1.5 block h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

interface ArtisanProductFormProps {
  action: (
    state: AdminActionState,
    formData: FormData,
  ) => Promise<AdminActionState>;
  categories: Array<Pick<Category, "id" | "name">>;
  product?: AdminProductListItem;
  submitLabel: string;
}

export function ArtisanProductForm({
  action,
  categories,
  product,
  submitLabel,
}: ArtisanProductFormProps) {
  const editing = Boolean(product);
  const statuses: ReadonlyArray<ProductStatus> = editing
    ? PRODUCT_STATUSES
    : ["draft", "published"];

  return (
    <AdminActionForm action={action} className="space-y-6">
      {product ? (
        <input type="hidden" name="productId" value={product.product.id} />
      ) : null}

      <section className="rounded-3xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl leading-tight">The piece</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          What the customer sees in the catalogue and on the product page.
        </p>

        <label className="mt-5 block text-sm">
          <span className="font-medium">Title</span>
          <input
            type="text"
            name="title"
            required
            minLength={3}
            maxLength={120}
            defaultValue={product?.product.title ?? ""}
            placeholder="Handwoven jamdani stole"
            className={INPUT_CLASS}
          />
        </label>

        <label className="mt-4 block text-sm">
          <span className="font-medium">Short description</span>
          <input
            type="text"
            name="shortDescription"
            required
            minLength={10}
            maxLength={240}
            defaultValue={product?.product.short_description ?? ""}
            placeholder="One line that captures the piece and its making."
            className={INPUT_CLASS}
          />
        </label>

        <label className="mt-4 block text-sm">
          <span className="font-medium">Full description</span>
          <textarea
            name="description"
            required
            minLength={20}
            maxLength={4_000}
            rows={6}
            defaultValue={product?.product.description ?? ""}
            placeholder="Describe the materials, the technique, and the story behind the piece."
            className={TEXTAREA_CLASS}
          />
        </label>

        <label className="mt-4 block text-sm">
          <span className="font-medium">Category</span>
          <select
            name="categoryId"
            required
            defaultValue={product?.product.category_id ?? ""}
            className={SELECT_CLASS}
          >
            <option value="" disabled>
              Choose a category
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="rounded-3xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl leading-tight">Price &amp; stock</h2>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="font-medium">Price (BDT)</span>
            <input
              type="number"
              name="priceBdt"
              required
              min={1}
              step="1"
              defaultValue={product?.product.price_bdt ?? ""}
              placeholder="4500"
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">
              Compare-at price{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </span>
            <input
              type="number"
              name="compareAtPriceBdt"
              min={1}
              step="1"
              defaultValue={product?.product.compare_at_price_bdt ?? ""}
              placeholder="5500"
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Stock quantity</span>
            <input
              type="number"
              name="stockQuantity"
              required
              min={0}
              step="1"
              defaultValue={product?.product.stock_quantity ?? 1}
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="giftWrapAvailable"
            defaultChecked={product?.product.gift_wrap_available ?? false}
            className="size-4 rounded border-border"
          />
          <span className="font-medium">Gift wrapping available</span>
        </label>
      </section>

      <section className="rounded-3xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl leading-tight">Details</h2>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium">
              Materials{" "}
              <span className="font-normal text-muted-foreground">
                (comma separated)
              </span>
            </span>
            <input
              type="text"
              name="materials"
              maxLength={500}
              defaultValue={product?.product.materials.join(", ") ?? ""}
              placeholder="Cotton, mulberry silk"
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Dimensions</span>
            <input
              type="text"
              name="dimensions"
              maxLength={120}
              defaultValue={product?.product.dimensions ?? ""}
              placeholder="180 × 60 cm"
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Weight (grams)</span>
            <input
              type="number"
              name="weightGrams"
              min={0}
              step="1"
              defaultValue={product?.product.weight_grams ?? ""}
              placeholder="320"
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Catalogue status</span>
            <select
              name="status"
              defaultValue={product?.product.status ?? "draft"}
              className={SELECT_CLASS}
            >
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {PRODUCT_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-4 block text-sm">
          <span className="font-medium">Care instructions</span>
          <textarea
            name="careInstructions"
            rows={3}
            maxLength={500}
            defaultValue={product?.product.care_instructions ?? ""}
            placeholder="Dry clean only. Store folded away from direct sunlight."
            className={TEXTAREA_CLASS}
          />
        </label>

        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          Region is taken from your studio profile, so it stays consistent with
          your public page.
        </p>
      </section>

      <section className="rounded-3xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl leading-tight">Image</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Use one image for the primary catalogue photo. Link an https:// image
          or a path beginning with /.
        </p>

        <label className="mt-5 block text-sm">
          <span className="font-medium">Image URL</span>
          <input
            type="text"
            name="imageUrl"
            maxLength={500}
            defaultValue={product?.primaryImage?.url ?? ""}
            placeholder="https://… or /crafts/example.jpeg"
            className={INPUT_CLASS}
          />
        </label>

        <label className="mt-4 block text-sm">
          <span className="font-medium">
            Image description{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
          </span>
          <input
            type="text"
            name="imageAlt"
            maxLength={160}
            defaultValue={product?.primaryImage?.alt_text ?? ""}
            placeholder="A handwoven stole folded on a wooden table"
            className={INPUT_CLASS}
          />
        </label>

        {editing ? (
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Leave the image URL blank to keep the current photo.
          </p>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <SubmitButton size="lg" pendingLabel="Saving craft…">
          {submitLabel}
        </SubmitButton>
      </div>
    </AdminActionForm>
  );
}
