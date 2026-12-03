// Style hierarchy used by the brew map: the broadest group first, the style itself last.
// Sibling order is the order clusters appear in, so pale styles come before dark ones.
export const styleTaxonomy: Record<string, string[]> = {
  'New England IPA': ['Beer', 'Ale', 'IPA', 'New England IPA'],
  'American IPA': ['Beer', 'Ale', 'IPA', 'American IPA'],
  'American Pale Ale': ['Beer', 'Ale', 'Pale Ale', 'American Pale Ale'],
  'Weizen': ['Beer', 'Ale', 'Wheat Beer', 'Weizen'],
  'Pumpkin Ale': ['Beer', 'Ale', 'Spiced Beer', 'Pumpkin Ale'],
  'English Dark Mild': ['Beer', 'Ale', 'British Ale', 'English Dark Mild'],
  'Belgian Quadrupel': ['Beer', 'Ale', 'Belgian Ale', 'Belgian Quadrupel'],
  'Oatmeal Porter': ['Beer', 'Ale', 'Stout & Porter', 'Oatmeal Porter'],
  'Imperial Stout': ['Beer', 'Ale', 'Stout & Porter', 'Imperial Stout'],
  'Cream Ale': ['Beer', 'Hybrid', 'Light Hybrid', 'Cream Ale'],
  'Danyangju': ['Rice Wine', 'Makgeolli', 'Danyangju'],
  'Fruit Makgeolli': ['Rice Wine', 'Makgeolli', 'Fruit Makgeolli'],
  'Traditional Mead': ['Mead', 'Traditional Mead'],
};

const categoryNames: Record<string, string> = { beer: 'Beer', makgeoli: 'Rice Wine', mead: 'Mead' };

// A style missing from the table still gets a place under its recipe folder.
export function stylePath(style: string, category: string): string[] {
  return styleTaxonomy[style] ?? [categoryNames[category] ?? category, style];
}
