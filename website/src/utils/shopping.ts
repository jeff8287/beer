import { getCollection, type CollectionEntry } from 'astro:content';
import { z } from 'astro/zod';
import { canonicalIngredient } from './ingredients';
import { isoDate, recipeNeeds } from './inventory';
import { formatAmount, type OnHand, type StockUnit } from './stock';

// Schema of shop-catalog.yaml. Unknown fields, wrong values and an ingredient listed twice fail the build.
const catalogSchema = z.strictObject({
  shop: z.strictObject({
    name: z.string().trim().min(1),
    url: z.url(),
    checked: isoDate,
    shipping_krw: z.number().int().nonnegative(),
    free_shipping_over_krw: z.number().int().nonnegative(),
  }),
  products: z.array(z.strictObject({
    name: z.string().trim().min(1),
    product: z.string().trim().min(1),
    url: z.url(),
    units: z.array(z.strictObject({
      size_g: z.number().int().positive(),
      price_krw: z.number().int().positive(),
    })).min(1),
  })).superRefine((products, context) => {
    const seen = new Set<string>();
    products.forEach((product, index) => {
      const name = canonicalIngredient(product.name);
      if (seen.has(name)) context.addIssue({ code: 'custom', path: [index, 'name'], message: name + ' is listed twice' });
      seen.add(name);
    });
  }),
});

export type Catalog = z.output<typeof catalogSchema>;
type Product = Catalog['products'][number];
type SaleUnit = Product['units'][number];

export async function loadCatalog(): Promise<Catalog> {
  const sections = Object.fromEntries((await getCollection('shopCatalog')).map((entry) => [entry.id, entry.data]));
  const result = catalogSchema.safeParse(sections);
  if (!result.success) throw new Error('shop-catalog.yaml is invalid:\n' + z.prettifyError(result.error));
  return result.data;
}

export interface Purchase {
  // Largest bags first.
  bags: { unit: SaleUnit; count: number }[];
  grams: number;
  price_krw: number;
}

// The mix of bags that covers `grams` with the least left over, and the cheapest mix among those.
// It finds the cheapest way to make up every whole-gram total, then takes the smallest total that covers
// the need. Smallest bags alone stay under need + smallest bag, so no larger total has to be tried.
export function cheapestCover(grams: number, units: SaleUnit[]): Purchase {
  const target = Math.ceil(grams - 1e-6);
  const smallest = Math.min(...units.map((unit) => unit.size_g));
  const cheapest: ({ price: number; lastUnit: number } | null)[] = new Array(target + smallest).fill(null);
  cheapest[0] = { price: 0, lastUnit: -1 };
  for (let total = 1; total < cheapest.length; total++) {
    units.forEach((unit, index) => {
      const before = total >= unit.size_g ? cheapest[total - unit.size_g] : null;
      const current = cheapest[total];
      if (before && (!current || before.price + unit.price_krw < current.price)) {
        cheapest[total] = { price: before.price + unit.price_krw, lastUnit: index };
      }
    });
  }
  let total = target;
  while (!cheapest[total]) total++;
  const counts = units.map(() => 0);
  for (let rest = total; rest > 0; rest -= units[cheapest[rest]!.lastUnit].size_g) counts[cheapest[rest]!.lastUnit]++;
  return {
    bags: units
      .map((unit, index) => ({ unit, count: counts[index] }))
      .filter((bag) => bag.count > 0)
      .sort((a, b) => b.unit.size_g - a.unit.size_g),
    grams: total,
    price_krw: cheapest[total]!.price,
  };
}

// One malt or hop of the planned batches, in the unit recipes use for it (kg or g).
export interface ShoppingLine {
  name: string;
  unit: StockUnit;
  need: number;
  // Null when nobody has checked the stock. The purchase then counts it as none on hand.
  onHand: number | null;
  toBuy: number;
  product?: Product;
  // Null when the stock covers the need.
  purchase: Purchase | null;
}

export interface ShoppingList {
  lines: ShoppingLine[];
  // Ingredients still short that the list cannot price, with the reason.
  unpriced: { name: string; text: string }[];
  subtotal_krw: number;
  shipping_krw: number;
}

// Adds up what the planned batches need, takes off what is on hand and prices the rest in sale units.
export function shoppingList(recipes: CollectionEntry<'recipes'>[], onHand: OnHand, catalog: Catalog): ShoppingList {
  const needs = new Map<string, { unit: StockUnit; amount: number | null }>();
  for (const recipe of recipes) {
    for (const need of recipeNeeds(recipe.data)) {
      const earlier = needs.get(need.name);
      const amount = earlier === undefined ? need.amount
        : earlier.amount === null || need.amount === null ? null
        : earlier.amount + need.amount;
      needs.set(need.name, { unit: need.unit, amount });
    }
  }
  const products = new Map(catalog.products.map((product) => [canonicalIngredient(product.name), product]));

  const lines: ShoppingLine[] = [];
  const unpriced: ShoppingList['unpriced'] = [];
  for (const [name, { unit, amount }] of needs) {
    const have = name in onHand ? onHand[name] : 0;
    if (amount === null) {
      unpriced.push({ name, text: 'amount not recorded in a planned recipe' });
      continue;
    }
    const toBuy = Math.max(0, amount - (have ?? 0));
    const product = products.get(name);
    // The catalog has malts and hops in grams. Yeast and anything else missing from it is listed apart.
    if (toBuy > 1e-9 && (unit === 'pack' || !product)) {
      const packs = unit === 'pack' ? Math.ceil(toBuy - 1e-9) : toBuy;
      const unchecked = have === null ? ', stock not checked' : '';
      unpriced.push({ name, text: formatAmount(packs, unit) + ' to buy, not in the shop catalog' + unchecked });
      continue;
    }
    if (unit === 'pack') continue;
    const grams = unit === 'kg' ? toBuy * 1000 : toBuy;
    const purchase = toBuy > 1e-9 && product ? cheapestCover(grams, product.units) : null;
    lines.push({ name, unit, need: amount, onHand: have, toBuy, product, purchase });
  }

  const subtotal = lines.reduce((sum, line) => sum + (line.purchase?.price_krw ?? 0), 0);
  const shipping = subtotal > 0 && subtotal < catalog.shop.free_shipping_over_krw ? catalog.shop.shipping_krw : 0;
  // Malts (kg) before hops (g), each in the order the planned recipes list them.
  lines.sort((a, b) => Number(a.unit === 'g') - Number(b.unit === 'g'));
  return { lines, unpriced, subtotal_krw: subtotal, shipping_krw: shipping };
}
