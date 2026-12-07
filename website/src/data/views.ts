// The site's main views, which the header lists as equals: the batch cards and the four maps of the brew
// map page. The maps share one page and switch by the address hash, so /map/ alone opens the Style map.
export const mainViews = [
  { id: 'cards', label: 'Cards', path: '' },
  { id: 'style', label: 'Style', path: 'map/#style' },
  { id: 'similarity', label: 'Similarity', path: 'map/#similarity' },
  { id: 'flavor', label: 'Flavor', path: 'map/#flavor' },
  { id: 'timeline', label: 'Timeline', path: 'map/#timeline' },
];

// Pages behind the brewing, kept in a smaller menu beside the main views.
export const brewingPages = [
  { id: 'ingredients', label: 'Ingredients', path: 'ingredients/' },
  { id: 'inventory', label: 'Inventory', path: 'inventory/' },
  { id: 'costs', label: 'Costs', path: 'costs/' },
  { id: 'calculators', label: 'Calculators', path: 'tools/' },
];
