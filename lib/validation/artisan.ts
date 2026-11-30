import "server-only";

import { z } from "zod";
import { PRODUCT_STATUSES } from "@/lib/admin";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const uuid = z
  .string()
  .trim()
  .regex(UUID_PATTERN, "That record could not be identified.");

const checkbox = z.preprocess(
  (value) => value === "on" || value === "true" || value === true,
  z.boolean(),
);

const optionalText = (max: number, message: string) =>
  z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : ""),
    z.string().max(max, message),
  );

const optionalPrice = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined ? undefined : value,
  z.coerce
    .number({ message: "Use a number for the compare-at price." })
    .positive("The compare-at price must be greater than zero.")
    .max(99_999_999, "That price is too large.")
    .optional(),
);

const optionalWeight = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined ? undefined : value,
  z.coerce
    .number({ message: "Use a whole number of grams." })
    .int("Use a whole number of grams.")
    .min(0, "Weight cannot be negative.")
    .max(1_000_000, "That weight is too large.")
    .optional(),
);

const materials = z.preprocess(
  (value) => {
    if (typeof value !== "string") return [];

    return value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  },
  z
    .array(z.string().max(60, "Use 60 characters or fewer per material."))
    .max(12, "List 12 materials or fewer."),
);

const imageUrl = z.preprocess(
  (value) => {
    if (typeof value !== "string") return undefined;

    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  },
  z
    .string()
    .max(500, "Use 500 characters or fewer.")
    .refine(
      (value) => value.startsWith("https://") || value.startsWith("/"),
      "Use an https:// link or a path beginning with /.",
    )
    .optional(),
);

const productFields = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Give the craft a title of at least 3 characters.")
    .max(120, "Use 120 characters or fewer."),
  shortDescription: z
    .string()
    .trim()
    .min(10, "Write a short description of at least 10 characters.")
    .max(240, "Use 240 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(20, "Describe the craft in at least 20 characters.")
    .max(4_000, "Use 4,000 characters or fewer."),
  categoryId: uuid,
  priceBdt: z.coerce
    .number({ message: "Enter a price in BDT." })
    .positive("The price must be greater than zero.")
    .max(99_999_999, "That price is too large."),
  compareAtPriceBdt: optionalPrice,
  stockQuantity: z.coerce
    .number({ message: "Enter the stock quantity." })
    .int("Stock must be a whole number.")
    .min(0, "Stock cannot be negative.")
    .max(100_000, "That stock quantity is too large."),
  materials,
  dimensions: optionalText(120, "Use 120 characters or fewer."),
  weightGrams: optionalWeight,
  careInstructions: optionalText(500, "Use 500 characters or fewer."),
  giftWrapAvailable: checkbox,
  imageUrl,
  imageAlt: optionalText(160, "Use 160 characters or fewer."),
});

export const artisanProductCreateSchema = productFields.extend({
  status: z.enum(["draft", "published"]),
});

export const artisanProductUpdateSchema = productFields.extend({
  productId: uuid,
  status: z.enum(PRODUCT_STATUSES),
});
