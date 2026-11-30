"use server";

import { randomInt } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireArtisan } from "@/lib/auth";
import {
  CUSTOM_ORDER_NEXT_STATUSES,
  ORDER_NEXT_STATUSES,
  PAYMENT_NEXT_STATUSES,
} from "@/lib/admin";
import type { AdminActionState } from "@/lib/admin-state";
import { CUSTOM_ORDER_STATUS_LABELS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import {
  adminCustomOrderStatusSchema,
  adminOrderStatusSchema,
  adminPaymentStatusSchema,
  adminQuoteSchema,
} from "@/lib/validation/admin";
import {
  artisanProductCreateSchema,
  artisanProductUpdateSchema,
} from "@/lib/validation/artisan";
import { formatBdt } from "@/lib/format";
import { slugify } from "@/lib/artisan";
import type { CustomOrderStatus } from "@/lib/supabase/enums";

type DbError = { code?: string; message: string };
type Supabase = Awaited<ReturnType<typeof createClient>>;

function fail(message: string): AdminActionState {
  return { status: "error", message };
}

function firstIssue(error: { issues: Array<{ message: string }> }) {
  return error.issues[0]?.message ?? "Check the submitted values and try again.";
}

function artisanErrorMessage(error: DbError) {
  if (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.code === "PGRST202" ||
    /could not find the table|does not exist|schema cache/i.test(error.message)
  ) {
    return "The artisan workspace is not fully set up on this database yet. Apply the latest migrations with `npm run db:push` and try again.";
  }

  if (error.code === "42501") {
    return "Your session does not have rights to this studio's records. Sign in again with the artisan account.";
  }

  if (error.message.includes("CRAFT_BD_NOT_ORDER_PARTICIPANT")) {
    return "This order is not part of your studio's orders.";
  }

  if (error.message.includes("CRAFT_BD_ORDER_FIELDS_LOCKED")) {
    return "Only the delivery and payment status can be changed from the artisan workspace.";
  }

  if (error.message.includes("CRAFT_BD_INVALID_STATUS_TRANSITION")) {
    return "This order cannot move to that status. Refresh the page and choose one of the available steps.";
  }

  if (error.message.includes("CRAFT_BD_INVALID_PAYMENT_TRANSITION")) {
    return "This payment cannot move to that status. Refresh the page and choose one of the available steps.";
  }

  if (error.message.includes("CRAFT_BD_ORDER_CANCELLED_TERMINAL")) {
    return "A cancelled order cannot be reopened. Create a new order instead.";
  }

  if (error.message.includes("CRAFT_BD_ORDER_NOT_CANCELLABLE")) {
    return "This order can no longer be cancelled because it has already left the studio.";
  }

  if (error.code === "23505") {
    return "A craft with that title already exists. Try a slightly different title.";
  }

  return "The change could not be saved. Refresh the page and try again.";
}

function safeReturnPath(
  value: FormDataEntryValue | null,
  fallback: string,
): string {
  if (typeof value !== "string") return fallback;

  const path = value.trim();

  if (
    path.length > 240 ||
    !/^\/artisan(?:\/[a-z0-9-]+)*(?:\?[a-z0-9=&_%.-]*)?$/i.test(path)
  ) {
    return fallback;
  }

  return path;
}

function noticePath(path: string, notice: string) {
  const [base, search = ""] = path.split("?");
  const params = new URLSearchParams(search);
  params.set("notice", notice);
  return `${base}?${params.toString()}`;
}

function revalidateArtisanOrder(orderNumber: string) {
  revalidatePath("/artisan");
  revalidatePath("/artisan/orders");
  revalidatePath(`/artisan/orders/${orderNumber}`);
  revalidatePath("/account");
  revalidatePath("/account/orders");
  revalidatePath(`/account/orders/${orderNumber}`);
  revalidatePath("/products");
  revalidatePath("/");
  revalidateTag("catalogue", { expire: 0 });
}

function revalidateArtisanCustomOrder(requestCode: string) {
  revalidatePath("/artisan");
  revalidatePath("/artisan/custom-orders");
  revalidatePath(`/artisan/custom-orders/${requestCode}`);
  revalidatePath("/custom-orders");
  revalidatePath(`/custom-orders/${requestCode}`);
}

function revalidateArtisanProduct(productId: string, slug: string) {
  revalidatePath("/artisan");
  revalidatePath("/artisan/products");
  revalidatePath(`/artisan/products/${productId}`);
  revalidatePath("/products");
  revalidatePath(`/products/${slug}`);
  revalidatePath("/");
  revalidatePath("/gifts");
  revalidateTag("catalogue", { expire: 0 });
}

async function studioHandlesOrder(
  supabase: Supabase,
  artisanId: string,
  orderId: string,
) {
  const { data, error } = await supabase
    .from("order_items")
    .select("id")
    .eq("order_id", orderId)
    .eq("artisan_id", artisanId)
    .limit(1)
    .maybeSingle();

  if (error) return false;

  return Boolean(data);
}

export async function updateArtisanOrderStatusAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const current = await requireArtisan("/artisan/orders");
  const parsed = adminOrderStatusSchema.safeParse({
    orderId: formData.get("orderId"),
    orderNumber: formData.get("orderNumber"),
    status: formData.get("status"),
    returnTo: formData.get("returnTo") ?? "",
  });

  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const { data: order, error: readError } = await supabase
    .from("orders")
    .select("id, order_number, status")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (readError) return fail(artisanErrorMessage(readError));
  if (!order) return fail("This order is not part of your studio's orders.");

  if (!(await studioHandlesOrder(supabase, current.artisan.id, order.id))) {
    return fail("This order is not part of your studio's orders.");
  }

  const allowed = ORDER_NEXT_STATUSES[order.status];

  if (!allowed.includes(parsed.data.status)) {
    return fail(
      `An order that is ${order.status} cannot move to ${parsed.data.status}.`,
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("orders")
    .update({ status: parsed.data.status })
    .eq("id", order.id)
    .eq("status", order.status)
    .select("id")
    .maybeSingle();

  if (updateError) return fail(artisanErrorMessage(updateError));
  if (!updated) {
    return fail("This order changed in another session. Refresh and try again.");
  }

  revalidateArtisanOrder(order.order_number);

  redirect(
    noticePath(
      safeReturnPath(
        formData.get("returnTo"),
        `/artisan/orders/${order.order_number}`,
      ),
      "order-status",
    ),
  );
}

export async function updateArtisanOrderPaymentAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const current = await requireArtisan("/artisan/orders");
  const parsed = adminPaymentStatusSchema.safeParse({
    orderId: formData.get("orderId"),
    orderNumber: formData.get("orderNumber"),
    paymentStatus: formData.get("paymentStatus"),
    returnTo: formData.get("returnTo") ?? "",
  });

  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const { data: order, error: readError } = await supabase
    .from("orders")
    .select("id, order_number, payment_status")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (readError) return fail(artisanErrorMessage(readError));
  if (!order) return fail("This order is not part of your studio's orders.");

  if (!(await studioHandlesOrder(supabase, current.artisan.id, order.id))) {
    return fail("This order is not part of your studio's orders.");
  }

  const allowed = PAYMENT_NEXT_STATUSES[order.payment_status];

  if (!allowed.includes(parsed.data.paymentStatus)) {
    return fail(
      `A payment that is ${order.payment_status} cannot move to ${parsed.data.paymentStatus}.`,
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("orders")
    .update({ payment_status: parsed.data.paymentStatus })
    .eq("id", order.id)
    .eq("payment_status", order.payment_status)
    .select("id")
    .maybeSingle();

  if (updateError) return fail(artisanErrorMessage(updateError));
  if (!updated) {
    return fail("This payment changed in another session. Refresh and try again.");
  }

  revalidateArtisanOrder(order.order_number);

  redirect(
    noticePath(
      safeReturnPath(
        formData.get("returnTo"),
        `/artisan/orders/${order.order_number}`,
      ),
      "order-payment",
    ),
  );
}

export async function sendArtisanQuoteAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const current = await requireArtisan("/artisan/custom-orders");
  const parsed = adminQuoteSchema.safeParse({
    requestId: formData.get("requestId"),
    requestCode: formData.get("requestCode"),
    priceEstimateBdt: formData.get("priceEstimateBdt"),
    deliveryChargeBdt: formData.get("deliveryChargeBdt"),
    estimatedDays: formData.get("estimatedDays"),
    note: formData.get("note") ?? "",
    returnTo: formData.get("returnTo") ?? "",
  });

  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const { data: order, error: readError } = await supabase
    .from("custom_orders")
    .select("id, request_code, status")
    .eq("id", parsed.data.requestId)
    .eq("artisan_id", current.artisan.id)
    .maybeSingle();

  if (readError) return fail(artisanErrorMessage(readError));
  if (!order) return fail("This custom order is not assigned to your studio.");

  if (order.status !== "submitted" && order.status !== "quoted") {
    return fail(
      "An estimate can only be sent before the customer responds to the request.",
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("custom_orders")
    .update({
      status: "quoted",
      price_estimate_bdt: parsed.data.priceEstimateBdt,
      delivery_charge_bdt: parsed.data.deliveryChargeBdt,
      estimated_days: parsed.data.estimatedDays,
      artisan_note: parsed.data.note || null,
    })
    .eq("id", order.id)
    .eq("artisan_id", current.artisan.id)
    .eq("status", order.status)
    .select("id")
    .maybeSingle();

  if (updateError) return fail(artisanErrorMessage(updateError));
  if (!updated) {
    return fail("This request changed in another session. Refresh and try again.");
  }

  const eventNote = `Estimate: ${formatBdt(parsed.data.priceEstimateBdt)} + ${formatBdt(
    parsed.data.deliveryChargeBdt,
  )} delivery = ${formatBdt(
    parsed.data.priceEstimateBdt + parsed.data.deliveryChargeBdt,
  )} · ${parsed.data.estimatedDays} days.${
    parsed.data.note ? ` ${parsed.data.note}` : ""
  }`;

  const { error: eventError } = await supabase
    .from("custom_order_events")
    .insert({
      custom_order_id: order.id,
      status: "quoted",
      actor_id: current.user.id,
      note: eventNote,
    });

  if (eventError) {
    console.error("artisan custom order quote event failed", {
      code: eventError.code,
      message: eventError.message,
    });
  }

  revalidateArtisanCustomOrder(order.request_code);

  redirect(
    noticePath(
      safeReturnPath(
        formData.get("returnTo"),
        `/artisan/custom-orders/${order.request_code}`,
      ),
      "custom-quote",
    ),
  );
}

export async function updateArtisanCustomOrderStatusAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const current = await requireArtisan("/artisan/custom-orders");
  const parsed = adminCustomOrderStatusSchema.safeParse({
    requestId: formData.get("requestId"),
    requestCode: formData.get("requestCode"),
    status: formData.get("status"),
    note: formData.get("note") ?? "",
    returnTo: formData.get("returnTo") ?? "",
  });

  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const { data: order, error: readError } = await supabase
    .from("custom_orders")
    .select("id, request_code, status")
    .eq("id", parsed.data.requestId)
    .eq("artisan_id", current.artisan.id)
    .maybeSingle();

  if (readError) return fail(artisanErrorMessage(readError));
  if (!order) return fail("This custom order is not assigned to your studio.");

  const allowed = CUSTOM_ORDER_NEXT_STATUSES[order.status];

  if (!allowed.includes(parsed.data.status)) {
    return fail(
      `A request that is ${order.status} cannot move to ${parsed.data.status}.`,
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("custom_orders")
    .update({ status: parsed.data.status })
    .eq("id", order.id)
    .eq("artisan_id", current.artisan.id)
    .eq("status", order.status)
    .select("id")
    .maybeSingle();

  if (updateError) return fail(artisanErrorMessage(updateError));
  if (!updated) {
    return fail("This request changed in another session. Refresh and try again.");
  }

  const statusLabel =
    CUSTOM_ORDER_STATUS_LABELS[parsed.data.status as CustomOrderStatus];

  const { error: eventError } = await supabase
    .from("custom_order_events")
    .insert({
      custom_order_id: order.id,
      status: parsed.data.status,
      actor_id: current.user.id,
      note: parsed.data.note || `Status moved to ${statusLabel}.`,
    });

  if (eventError) {
    console.error("artisan custom order status event failed", {
      code: eventError.code,
      message: eventError.message,
    });
  }

  revalidateArtisanCustomOrder(order.request_code);

  redirect(
    noticePath(
      safeReturnPath(
        formData.get("returnTo"),
        `/artisan/custom-orders/${order.request_code}`,
      ),
      "custom-status",
    ),
  );
}

function productFormValues(formData: FormData) {
  return {
    productId: formData.get("productId") ?? undefined,
    title: formData.get("title"),
    shortDescription: formData.get("shortDescription"),
    description: formData.get("description"),
    categoryId: formData.get("categoryId"),
    priceBdt: formData.get("priceBdt"),
    compareAtPriceBdt: formData.get("compareAtPriceBdt"),
    stockQuantity: formData.get("stockQuantity"),
    materials: formData.get("materials"),
    dimensions: formData.get("dimensions"),
    weightGrams: formData.get("weightGrams"),
    careInstructions: formData.get("careInstructions"),
    giftWrapAvailable: formData.get("giftWrapAvailable"),
    imageUrl: formData.get("imageUrl"),
    imageAlt: formData.get("imageAlt"),
    status: formData.get("status"),
  };
}

function randomSlugSuffix() {
  return randomInt(0, 0xffffff).toString(16).padStart(6, "0");
}

async function savePrimaryImage(
  supabase: Supabase,
  productId: string,
  imageUrl: string | undefined,
  imageAlt: string,
  title: string,
) {
  if (!imageUrl) return null;

  const { data: existing, error: readError } = await supabase
    .from("product_images")
    .select("id")
    .eq("product_id", productId)
    .eq("is_primary", true)
    .maybeSingle();

  if (readError) return readError;

  if (existing) {
    const { error } = await supabase
      .from("product_images")
      .update({ url: imageUrl, alt_text: imageAlt || title })
      .eq("id", existing.id);

    return error;
  }

  const { error } = await supabase.from("product_images").insert({
    product_id: productId,
    url: imageUrl,
    alt_text: imageAlt || title,
    sort_order: 0,
    is_primary: true,
  });

  return error;
}

export async function createArtisanProductAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const current = await requireArtisan("/artisan/products/new");
  const parsed = artisanProductCreateSchema.safeParse(productFormValues(formData));

  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const baseSlug = slugify(parsed.data.title) || "craft";
  const publishedAt =
    parsed.data.status === "published" ? new Date().toISOString() : null;

  let product: { id: string; slug: string } | null = null;
  let lastError: DbError | null = null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const slug =
      attempt === 0 ? baseSlug : `${baseSlug}-${randomSlugSuffix()}`;

    const { data, error } = await supabase
      .from("products")
      .insert({
        artisan_id: current.artisan.id,
        category_id: parsed.data.categoryId,
        title: parsed.data.title,
        slug,
        short_description: parsed.data.shortDescription,
        description: parsed.data.description,
        price_bdt: parsed.data.priceBdt,
        compare_at_price_bdt: parsed.data.compareAtPriceBdt ?? null,
        stock_quantity: parsed.data.stockQuantity,
        materials: parsed.data.materials,
        dimensions: parsed.data.dimensions || null,
        weight_grams: parsed.data.weightGrams ?? null,
        care_instructions: parsed.data.careInstructions || null,
        region: current.artisan.region,
        occasion_tags: [],
        gift_wrap_available: parsed.data.giftWrapAvailable,
        status: parsed.data.status,
        is_featured: false,
        published_at: publishedAt,
      })
      .select("id, slug")
      .single();

    if (!error) {
      product = data;
      break;
    }

    lastError = error;

    if (error.code !== "23505") break;
  }

  if (!product) {
    return fail(
      artisanErrorMessage(lastError ?? { message: "Craft insert failed." }),
    );
  }

  const imageError = await savePrimaryImage(
    supabase,
    product.id,
    parsed.data.imageUrl,
    parsed.data.imageAlt,
    parsed.data.title,
  );

  if (imageError) {
    await supabase.from("products").delete().eq("id", product.id);
    return fail(
      "The craft image could not be saved. Check the link and try again.",
    );
  }

  revalidateArtisanProduct(product.id, product.slug);

  redirect("/artisan/products?notice=product");
}

export async function updateArtisanProductAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const current = await requireArtisan("/artisan/products");
  const parsed = artisanProductUpdateSchema.safeParse(productFormValues(formData));

  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const { data: product, error: readError } = await supabase
    .from("products")
    .select("id, title, slug, status, published_at")
    .eq("id", parsed.data.productId)
    .eq("artisan_id", current.artisan.id)
    .maybeSingle();

  if (readError) return fail(artisanErrorMessage(readError));
  if (!product) return fail("This craft is not part of your studio.");

  const publishedAt =
    parsed.data.status === "published" && !product.published_at
      ? new Date().toISOString()
      : product.published_at;

  const { data: updated, error: updateError } = await supabase
    .from("products")
    .update({
      category_id: parsed.data.categoryId,
      title: parsed.data.title,
      short_description: parsed.data.shortDescription,
      description: parsed.data.description,
      price_bdt: parsed.data.priceBdt,
      compare_at_price_bdt: parsed.data.compareAtPriceBdt ?? null,
      stock_quantity: parsed.data.stockQuantity,
      materials: parsed.data.materials,
      dimensions: parsed.data.dimensions || null,
      weight_grams: parsed.data.weightGrams ?? null,
      care_instructions: parsed.data.careInstructions || null,
      gift_wrap_available: parsed.data.giftWrapAvailable,
      status: parsed.data.status,
      published_at: publishedAt,
    })
    .eq("id", product.id)
    .eq("artisan_id", current.artisan.id)
    .select("id")
    .maybeSingle();

  if (updateError) return fail(artisanErrorMessage(updateError));
  if (!updated) {
    return fail("This craft changed in another session. Refresh and try again.");
  }

  const imageError = await savePrimaryImage(
    supabase,
    product.id,
    parsed.data.imageUrl,
    parsed.data.imageAlt,
    parsed.data.title,
  );

  if (imageError) {
    return fail(
      "The craft details were saved, but the image could not be updated. Check the link and try again.",
    );
  }

  revalidateArtisanProduct(product.id, product.slug);

  redirect("/artisan/products?notice=product");
}
