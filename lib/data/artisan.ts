import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  AdminCustomer,
  AdminCustomOrderDetailData,
  AdminCustomOrderListItem,
  AdminProductListItem,
  Artisan,
  ArtisanOrderDetailData,
  ArtisanOrderListItem,
  ArtisanOverview,
  Category,
  CustomOrder,
  CustomOrderArtisanSummary,
  CustomOrderEvent,
  Order,
  OrderItem,
  Product,
  ProductImage,
  Profile,
} from "@/types/domain";
import type {
  CustomOrderStatus,
  OrderStatus,
  ProductStatus,
} from "@/lib/supabase/enums";

type CustomerRow = Pick<Profile, "id" | "full_name" | "email" | "phone">;
type CategoryRow = Pick<Category, "id" | "name" | "slug">;
type ArtisanCardRow = Pick<
  Artisan,
  | "id"
  | "slug"
  | "display_name"
  | "workshop_name"
  | "craft_specialization"
  | "district"
  | "region"
  | "avatar_url"
>;
type OrderItemSummaryRow = Pick<
  OrderItem,
  "id" | "quantity" | "product_title" | "created_at" | "artisan_id"
>;

interface RawOrderRow<TItem> extends Order {
  profiles: CustomerRow | CustomerRow[] | null;
  order_items: TItem[] | null;
}

type RawOrderListRow = RawOrderRow<OrderItemSummaryRow>;
type RawOrderDetailRow = RawOrderRow<OrderItem>;

interface RawCustomOrderRow extends CustomOrder {
  profiles: CustomerRow | CustomerRow[] | null;
  artisans: ArtisanCardRow | ArtisanCardRow[] | null;
  categories: CategoryRow | CategoryRow[] | null;
  custom_order_events: Array<Pick<CustomOrderEvent, "id">> | null;
}

interface RawCustomOrderDetailRow extends CustomOrder {
  profiles: CustomerRow | CustomerRow[] | null;
  artisans: ArtisanCardRow | ArtisanCardRow[] | null;
  categories: CategoryRow | CategoryRow[] | null;
  custom_order_events: CustomOrderEvent[] | null;
}

interface RawProductRow extends Product {
  categories: CategoryRow | CategoryRow[] | null;
  artisans: Pick<Artisan, "id" | "display_name" | "slug"> | null;
  product_images: Array<
    Pick<ProductImage, "id" | "url" | "alt_text" | "is_primary" | "sort_order">
  > | null;
}

const ORDER_LIST_COLUMNS = `
  *,
  profiles!orders_customer_id_fkey ( id, full_name, email, phone ),
  order_items ( id, quantity, product_title, created_at, artisan_id )
`;

const ORDER_DETAIL_COLUMNS = `
  *,
  profiles!orders_customer_id_fkey ( id, full_name, email, phone ),
  order_items ( * )
`;

const CUSTOM_ORDER_LIST_COLUMNS = `
  *,
  profiles!custom_orders_customer_id_fkey ( id, full_name, email, phone ),
  artisans ( id, slug, display_name, workshop_name, craft_specialization, district, region, avatar_url ),
  categories ( id, name, slug ),
  custom_order_events ( id )
`;

const CUSTOM_ORDER_DETAIL_COLUMNS = `
  *,
  profiles!custom_orders_customer_id_fkey ( id, full_name, email, phone ),
  artisans ( id, slug, display_name, workshop_name, craft_specialization, district, region, avatar_url ),
  categories ( id, name, slug ),
  custom_order_events ( * )
`;

const PRODUCT_COLUMNS = `
  *,
  categories ( id, name, slug ),
  artisans ( id, display_name, slug ),
  product_images ( id, url, alt_text, is_primary, sort_order )
`;

function firstOrNull<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function mapCustomer(row: CustomerRow | null): AdminCustomer | null {
  if (!row) return null;

  return {
    id: row.id,
    fullName: row.full_name?.trim() || row.email?.split("@")[0] || "Craft BD member",
    email: row.email,
    phone: row.phone,
  };
}

function mapArtisan(row: ArtisanCardRow | null): CustomOrderArtisanSummary | null {
  if (!row) return null;

  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    workshopName: row.workshop_name,
    craftSpecialization: row.craft_specialization,
    district: row.district,
    region: row.region,
    avatarUrl: row.avatar_url,
  };
}

function mapCustomOrderListItem(row: RawCustomOrderRow): AdminCustomOrderListItem {
  const { profiles, artisans, categories, custom_order_events, ...order } = row;

  return {
    order,
    customer: mapCustomer(firstOrNull(profiles)),
    artisan: mapArtisan(firstOrNull(artisans)),
    category: firstOrNull(categories),
    eventCount: custom_order_events?.length ?? 0,
  };
}

function mapProduct(row: RawProductRow): AdminProductListItem {
  const { categories, artisans, product_images, ...product } = row;
  const images = [...(product_images ?? [])].sort(
    (a, b) =>
      Number(b.is_primary) - Number(a.is_primary) ||
      a.sort_order - b.sort_order,
  );

  return {
    product,
    category: firstOrNull(categories),
    artisan: firstOrNull(artisans),
    primaryImage: images[0]
      ? { url: images[0].url, alt_text: images[0].alt_text }
      : null,
  };
}

async function getArtisanOrderIds(artisanId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_items")
    .select("order_id")
    .eq("artisan_id", artisanId);

  if (error) {
    throw new Error(`Could not load your order lines: ${error.message}`);
  }

  return [...new Set((data ?? []).map((row) => row.order_id))];
}

function splitOrderRow<TItem extends OrderItemSummaryRow>(
  row: RawOrderRow<TItem>,
  artisanId: string,
) {
  const { profiles, order_items: items, ...order } = row;
  const sorted = [...(items ?? [])].sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  const ownItems = sorted.filter((item) => item.artisan_id === artisanId);

  return {
    order,
    customer: mapCustomer(firstOrNull(profiles)),
    items: sorted,
    ownItems,
    shared: sorted.some((item) => item.artisan_id !== artisanId),
  };
}

export interface ArtisanOrderFilters {
  status: OrderStatus | "all";
  q: string;
}

export async function getArtisanOrders(
  artisanId: string,
  filters: ArtisanOrderFilters,
): Promise<ArtisanOrderListItem[]> {
  const orderIds = await getArtisanOrderIds(artisanId);
  if (orderIds.length === 0) return [];

  const supabase = await createClient();
  let query = supabase
    .from("orders")
    .select(ORDER_LIST_COLUMNS)
    .in("id", orderIds)
    .order("placed_at", { ascending: false });

  if (filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.q) query = query.ilike("order_number", `%${filters.q}%`);

  const { data, error } = await query;

  if (error) {
    throw new Error(`Could not load your orders: ${error.message}`);
  }

  return ((data ?? []) as unknown as RawOrderListRow[]).map((row) => {
    const { order, customer, items, ownItems, shared } = splitOrderRow(
      row,
      artisanId,
    );

    return {
      order,
      customer,
      itemCount: items.reduce((total, item) => total + item.quantity, 0),
      itemTitles: items.map((item) => item.product_title),
      ownItemCount: ownItems.reduce((total, item) => total + item.quantity, 0),
      shared,
    };
  });
}

export async function getArtisanOrderByNumber(
  artisanId: string,
  orderNumber: string,
): Promise<ArtisanOrderDetailData | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_DETAIL_COLUMNS)
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load this order: ${error.message}`);
  }
  if (!data) return null;

  const row = data as unknown as RawOrderDetailRow;
  const { order, customer, items, ownItems, shared } = splitOrderRow(
    row,
    artisanId,
  );

  // RLS already limits reads to handled orders; keep an explicit ownership
  // check so a misconfigured policy cannot expose another studio's order.
  if (ownItems.length === 0) return null;

  return {
    order,
    customer,
    items,
    ownItemCount: ownItems.reduce((total, item) => total + item.quantity, 0),
    shared,
  };
}

export async function getArtisanCustomOrders(
  artisanId: string,
  filters: {
    status: CustomOrderStatus | "all";
    q: string;
  },
): Promise<AdminCustomOrderListItem[]> {
  const supabase = await createClient();
  let query = supabase
    .from("custom_orders")
    .select(CUSTOM_ORDER_LIST_COLUMNS)
    .eq("artisan_id", artisanId)
    .order("created_at", { ascending: false });

  if (filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.q) query = query.ilike("request_code", `%${filters.q}%`);

  const { data, error } = await query;

  if (error) {
    throw new Error(`Could not load your custom orders: ${error.message}`);
  }

  return ((data ?? []) as unknown as RawCustomOrderRow[]).map(
    mapCustomOrderListItem,
  );
}

export async function getArtisanCustomOrderByCode(
  artisanId: string,
  requestCode: string,
): Promise<AdminCustomOrderDetailData | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("custom_orders")
    .select(CUSTOM_ORDER_DETAIL_COLUMNS)
    .eq("request_code", requestCode)
    .eq("artisan_id", artisanId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load this custom order: ${error.message}`);
  }
  if (!data) return null;

  const row = data as unknown as RawCustomOrderDetailRow;
  const { custom_order_events: events, ...listRow } = row;

  return {
    ...mapCustomOrderListItem(listRow as RawCustomOrderRow),
    events: [...(events ?? [])].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    ),
  };
}

export async function getArtisanProducts(
  artisanId: string,
  filters: {
    status: ProductStatus | "all";
    q: string;
  },
): Promise<AdminProductListItem[]> {
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("artisan_id", artisanId)
    .order("updated_at", { ascending: false });

  if (filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.q) query = query.ilike("title", `%${filters.q}%`);

  const { data, error } = await query;

  if (error) {
    throw new Error(`Could not load your crafts: ${error.message}`);
  }

  return ((data ?? []) as unknown as RawProductRow[]).map(mapProduct);
}

export async function getArtisanProductById(
  artisanId: string,
  productId: string,
): Promise<AdminProductListItem | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("id", productId)
    .eq("artisan_id", artisanId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load this craft: ${error.message}`);
  }
  if (!data) return null;

  return mapProduct(data as unknown as RawProductRow);
}

export async function getArtisanCategories(): Promise<Category[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) {
    throw new Error(`Could not load categories: ${error.message}`);
  }

  return data ?? [];
}

function countBy<TValue extends string>(values: TValue[], value: TValue) {
  return values.filter((entry) => entry === value).length;
}

export async function getArtisanOverview(
  artisanId: string,
): Promise<ArtisanOverview> {
  const [orders, customOrders, products] = await Promise.all([
    getArtisanOrders(artisanId, { status: "all", q: "" }),
    getArtisanCustomOrders(artisanId, { status: "all", q: "" }),
    getArtisanProducts(artisanId, { status: "all", q: "" }),
  ]);

  const orderStatuses = orders.map(({ order }) => order.status);
  const customStatuses = customOrders.map(({ order }) => order.status);

  const orderCounts = {
    total: orderStatuses.length,
    pending: countBy(orderStatuses, "pending"),
    processing: countBy(orderStatuses, "processing"),
    shipped: countBy(orderStatuses, "shipped"),
    delivered: countBy(orderStatuses, "delivered"),
    cancelled: countBy(orderStatuses, "cancelled"),
    awaitingAction: 0,
  };
  orderCounts.awaitingAction = orderCounts.pending + orderCounts.processing;

  const customCounts = {
    submitted: countBy(customStatuses, "submitted"),
    quoted: countBy(customStatuses, "quoted"),
    active:
      countBy(customStatuses, "approved") +
      countBy(customStatuses, "in_production") +
      countBy(customStatuses, "quality_check") +
      countBy(customStatuses, "dispatched"),
    completed: countBy(customStatuses, "completed"),
    open: 0,
  };
  customCounts.open = customCounts.submitted + customCounts.quoted;

  const productStatuses = products.map(({ product }) => product.status);
  const productCounts = {
    published: countBy(productStatuses, "published"),
    draft: countBy(productStatuses, "draft"),
    archived: countBy(productStatuses, "archived"),
    lowStock: products.filter(
      ({ product }) =>
        product.status === "published" && product.stock_quantity <= 3,
    ).length,
  };

  const orderQueue = orders
    .filter(({ order }) => order.status === "pending" || order.status === "processing")
    .sort(
      (a, b) =>
        new Date(b.order.placed_at).getTime() -
        new Date(a.order.placed_at).getTime(),
    )
    .slice(0, 5);

  const customQueue = customOrders
    .filter(
      ({ order }) => order.status === "submitted" || order.status === "quoted",
    )
    .sort(
      (a, b) =>
        new Date(b.order.created_at).getTime() -
        new Date(a.order.created_at).getTime(),
    )
    .slice(0, 5);

  return {
    counts: {
      orders: orderCounts,
      customOrders: customCounts,
      products: productCounts,
    },
    queues: {
      orders: orderQueue,
      customOrders: customQueue,
    },
  };
}
