export const ARTISAN_NAV = [
  { href: "/artisan", label: "Overview" },
  { href: "/artisan/orders", label: "Orders" },
  { href: "/artisan/custom-orders", label: "Custom orders" },
  { href: "/artisan/products", label: "Crafts" },
] as const;

/** Turn a craft title into a readable URL segment. */
export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
