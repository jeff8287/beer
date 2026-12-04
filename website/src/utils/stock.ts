// Compares what a recipe needs with what is on hand. The inventory page runs this at build time and
// again in the browser whenever a batch size changes.

export type StockUnit = 'g' | 'kg' | 'pack';

// One ingredient of a recipe at the recipe's own batch size, under its ingredient index name.
// A null amount was not recorded.
export interface Need {
  name: string;
  amount: number | null;
  unit: StockUnit;
}

// Amount on hand by ingredient index name. Null means nobody has checked that stock yet.
export type OnHand = Record<string, number | null>;

export interface StockLine {
  text: string;
  short: boolean;
}

export interface StockCheck {
  status: 'ready' | 'check' | 'short';
  shortCount: number;
  // Missing ingredients first, then ingredients whose stock is not checked.
  lines: StockLine[];
}

export function formatAmount(amount: number, unit: StockUnit): string {
  if (unit === 'pack') return amount + (amount === 1 ? ' pack' : ' packs');
  // Less than a kilogram of malt reads better in grams, such as 5 g of chocolate malt.
  if (unit === 'kg' && amount >= 1) return Number(amount.toFixed(2)) + ' kg';
  const grams = unit === 'kg' ? amount * 1000 : amount;
  return Number(grams.toFixed(unit === 'kg' ? 0 : 1)) + ' g';
}

// Needs grow and shrink with the batch size. Yeast comes in whole packs, so part of a pack rounds up.
function scaledAmount(need: Need, scale: number): number | null {
  if (need.amount === null) return null;
  const amount = need.amount * scale;
  return need.unit === 'pack' ? Math.ceil(amount - 1e-9) : amount;
}

function stockLine(need: Need, onHand: OnHand, scale: number): StockLine | null {
  const have = need.name in onHand ? onHand[need.name] : 0;
  const amount = scaledAmount(need, scale);
  if (have === null) return { text: need.name + ': stock not checked', short: false };
  if (amount === null) return have > 0 ? null : { text: need.name + ': none on hand', short: true };
  if (have + 1e-9 >= amount) return null;
  const needed = formatAmount(amount, need.unit);
  if (have === 0) return { text: need.name + ': need ' + needed + ', none on hand', short: true };
  const missing = formatAmount(amount - have, need.unit);
  return { text: need.name + ': ' + missing + ' short (need ' + needed + ', have ' + formatAmount(have, need.unit) + ')', short: true };
}

// Checks every need of a recipe brewed at scale times its recorded batch size.
export function checkStock(needs: Need[], onHand: OnHand, scale: number): StockCheck {
  const lines = needs
    .map((need) => stockLine(need, onHand, scale))
    .filter((line): line is StockLine => line !== null)
    .sort((a, b) => Number(b.short) - Number(a.short));
  const shortCount = lines.filter((line) => line.short).length;
  const status = shortCount > 0 ? 'short' : lines.length > 0 ? 'check' : 'ready';
  return { status, shortCount, lines };
}

export function stockLabel(check: StockCheck): string {
  if (check.status === 'ready') return 'Ready to brew';
  if (check.status === 'check') return 'Check stock';
  return check.shortCount + (check.shortCount === 1 ? ' ingredient short' : ' ingredients short');
}
