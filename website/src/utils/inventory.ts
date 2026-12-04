import { getCollection, type CollectionEntry } from 'astro:content';
import { z } from 'astro/zod';
import { canonicalIngredient } from './ingredients';
import type { Need, OnHand, StockUnit } from './stock';

// Schema of inventory.yaml. Every field has to be written out, and an empty value (null) means the
// stock has not been checked yet. Unknown fields and wrong values fail the build.
export const isoDate = z.union([
  z.date().transform((date) => date.toISOString().slice(0, 10)),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
]);
const ingredientName = z.string().trim().min(1);

const inventorySchema = z.strictObject({
  hops: z.array(z.strictObject({
    name: ingredientName,
    weight_g: z.number().nonnegative().nullable(),
    alpha_acid_pct: z.number().positive().max(30).nullable(),
    purchased: isoDate.nullable(),
  })),
  yeasts: z.array(z.strictObject({
    name: ingredientName,
    packs: z.number().int().nonnegative().nullable(),
    manufactured: isoDate.nullable(),
  })),
  malts: z.array(z.strictObject({
    name: ingredientName,
    weight_kg: z.number().nonnegative().nullable(),
  })),
});

export type Inventory = z.output<typeof inventorySchema>;

export async function loadInventory(): Promise<Inventory> {
  const sections = Object.fromEntries((await getCollection('inventory')).map((entry) => [entry.id, entry.data]));
  const result = inventorySchema.safeParse(sections);
  if (!result.success) throw new Error('inventory.yaml is invalid:\n' + z.prettifyError(result.error));
  return result.data;
}

// Amount on hand by ingredient index name, adding up lots of the same ingredient. One unchecked lot
// leaves the total unchecked. Matching by name lets a recipe's yeast find a starter such as 누룩 that is
// weighed and kept with the malts.
export function onHandByName(inventory: Inventory): OnHand {
  const onHand: OnHand = {};
  const lots = [
    ...inventory.hops.map((hop) => [hop.name, hop.weight_g] as const),
    ...inventory.yeasts.map((yeast) => [yeast.name, yeast.packs] as const),
    ...inventory.malts.map((malt) => [malt.name, malt.weight_kg] as const),
  ];
  for (const [name, amount] of lots) {
    const key = canonicalIngredient(name);
    const current = key in onHand ? onHand[key] : 0;
    onHand[key] = current === null || amount === null ? null : current + amount;
  }
  return onHand;
}

// Recipes write yeast amounts freely ("7 g 1팩", "1 pack (11.5 g)"). The pack count is the number
// before 팩 or pack.
function yeastPacks(amount: string): number | null {
  const match = amount.match(/(\d+)\s*(?:팩|packs?|packets?|sachets?)/i);
  return match ? Number(match[1]) : null;
}

// What a recipe needs at its own batch size, one need per ingredient however often it is listed.
// Older recipes record an unknown amount as 0, which becomes a null amount here.
export function recipeNeeds(d: CollectionEntry<'recipes'>['data']): Need[] {
  const totals = new Map<string, Need & { amount: number }>();
  function add(name: string, amount: number, unit: StockUnit) {
    const indexName = canonicalIngredient(name);
    const total = totals.get(indexName) ?? { name: indexName, amount: 0, unit };
    total.amount += amount;
    totals.set(indexName, total);
  }
  for (const malt of d.ingredients.malts) add(malt.name, malt.weight_kg, 'kg');
  for (const hop of d.ingredients.hops) add(hop.name, hop.weight_g, 'g');
  const needs: Need[] = [...totals.values()].map((need) => ({ ...need, amount: need.amount > 0 ? need.amount : null }));

  // A rice wine starter such as "금정산성 누룩 + 와인 효모" is two ingredients that are stocked apart.
  // Only a single yeast has a pack count to check.
  const yeasts = d.ingredients.yeast.name.split('+').map((name) => name.trim()).filter(Boolean);
  for (const name of yeasts) {
    const packs = yeasts.length === 1 ? yeastPacks(d.ingredients.yeast.amount) : null;
    needs.push({ name: canonicalIngredient(name), amount: packs, unit: 'pack' });
  }
  return needs;
}
