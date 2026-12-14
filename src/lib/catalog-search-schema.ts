import { z } from "zod";

// Zod 4 implements Standard Schema directly; no Zod 3 router adapter is needed.
// Preserve the existing URL defaults without coercing malformed prices.
export const catalogSearchSchema = z.object({
  q: z.string().catch("").default(""),
  raw: z.string().optional(),
  category: z.string().catch("").default(""),
  minPrice: z.number().optional(),
  maxPrice: z.number().optional(),
  freeShipping: z.boolean().catch(false).default(false),
  canadian: z.boolean().catch(false).default(false),
  rating: z.number().catch(0).default(0),
  sale: z.boolean().catch(false).default(false),
  sort: z.string().catch("relevance").default("relevance"),
});

/** Keep exact nonnegative CAD limits, including zero and cents. */
export function normalizeSearchMaximum(value: number | undefined, ceiling: number): number {
  return value === undefined || !Number.isFinite(value)
    ? ceiling
    : Math.max(0, Math.min(ceiling, value));
}
