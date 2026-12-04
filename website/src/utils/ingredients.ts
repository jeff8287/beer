export type IngredientType = 'hop' | 'malt' | 'yeast';

// Recipes spell the same ingredient in different ways. Each spelling maps to one index name:
// malts by malt type, hops by variety, yeasts by strain. The index still shows the original spelling.
const ingredientAliases: Record<string, string> = {
  // Malts and adjuncts
  "Briess 2 Row Brewer's Malt": '2-Row Pale Malt',
  'Canadian Pale 2-Row (Base)': '2-Row Pale Malt',
  'Crisp Malting Maris Otter Ale Malt': 'Maris Otter',
  'Maris Otter Pale': 'Maris Otter',
  'Simpsons Maris Otter (Base)': 'Maris Otter',
  'Carapils': 'Carapils (Dextrine Malt)',
  'Carapils / Dextrine Malt': 'Carapils (Dextrine Malt)',
  'American Carapils (Dextrine Malt)': 'Carapils (Dextrine Malt)',
  'Briess Carapils': 'Carapils (Dextrine Malt)',
  'Brewers Oat Flakes': 'Flaked Oats',
  'Briess Brewers Oat Flakes': 'Flaked Oats',
  'Oats (Flaked)': 'Flaked Oats',
  'German Melanoidin': 'Melanoidin Malt',
  'Weyermann Melanoidin': 'Melanoidin Malt',
  'Briess Chocolate Malt 350L': 'Chocolate Malt',
  'American Munich Light 10L': 'Munich Malt',
  'Briess Munich Malt 10L': 'Munich Malt',
  'Weyermann Munich I Malt': 'Munich Malt',
  'Weyermann Munich II Malt': 'Munich Malt',
  'Briess Aromatic Munich': 'Aromatic Malt',
  'Simpsons Aromatic Malt': 'Aromatic Malt',
  'Weyermann Caramunich II': 'Caramunich',
  'Weyermann Caramunich III Malt': 'Caramunich',
  'Simpsons DRC': 'Double Roasted Crystal',
  'Simpsons DRC (Double Roasted Crystal, Special B 대체)': 'Double Roasted Crystal',
  'Briess DME Pilsen Light': 'Pilsner DME',
  '찹쌀 (수국)': '찹쌀',
  '금정산성 누룩': '누룩',
  // Hops
  'Citra LupoMAX': 'Citra',
  'Citra LupoMAX (biotransformation)': 'Citra',
  'Mosaic LupoMAX': 'Mosaic',
  'Mosaic LupoMAX (biotransformation)': 'Mosaic',
  'Azacca Spectrum': 'Azacca',
  // Yeasts
  'Safale S-04 Dry Ale Yeast': 'Safale S-04',
  'Safale S-04 English Ale Yeast': 'Safale S-04',
  'Fermentis Safale S-04 (dry English Ale)': 'Safale S-04',
  'Fermentis Safale US-05 (dry American Ale)': 'Safale US-05',
};

export function canonicalIngredient(name: string): string {
  const trimmed = name.trim();
  return ingredientAliases[trimmed] ?? trimmed;
}

export function ingredientId(type: IngredientType, name: string): string {
  const slug = canonicalIngredient(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return `${type}-${slug}`;
}
