// Estimates for values the recipes did not record. They are used only inside the site's own
// calculations (similarity, the brew map and its timeline); recipe pages show recorded values only.
// A recorded value always wins over an estimate.

export interface InferredRecipe {
  og?: number;
  fg?: number;
  ibu?: number;
  srm?: number;
  yeast?: string;
  // Used in place of the recorded list when that list has no amounts.
  malts?: { name: string; weight_kg: number; lovibond?: number }[];
  hops?: { name: string; weight_g: number; time_min: number; use: string; alpha_acid_pct?: number }[];
  brew_date?: string;
  bottle_date?: string;
  // Evidence or reasoning behind the estimates.
  basis: string;
}

export const inferredRecipes: Record<string, InferredRecipe> = {
  'beer/2021-neipa-01-citra-single': {
    yeast: 'Safale S-04',
    hops: [
      { name: 'Citra', weight_g: 26, time_min: 10, use: 'boil', alpha_acid_pct: 11 },
      { name: 'Citra', weight_g: 59, time_min: 15, use: 'whirlpool', alpha_acid_pct: 11 },
      { name: 'Citra', weight_g: 46, time_min: 7, use: 'dryhop', alpha_acid_pct: 11 },
      { name: 'Citra', weight_g: 49, time_min: 3, use: 'dryhop', alpha_acid_pct: 11 },
    ],
    basis: 'Hop schedule and yeast from the linked Brewer’s Friend recipe (Citra Single NEIPA) the batch followed; the brew-day photo shows the 26 g Citra addition on the scale.',
  },
  'beer/2021-pumpkin-ale-01': {
    og: 1.046,
    fg: 1.012,
    bottle_date: '2021-10-23',
    basis: 'OG from the 3.77 kg grain bill at about 70 % efficiency plus some brown sugar in 20 L; FG from typical S-04 attenuation. Bottled two weeks after brewing, before the 2021-11-09 glass photo.',
  },
  'beer/2021-weizen-01-bungeoppang': {
    og: 1.036,
    fg: 1.014,
    srm: 18,
    hops: [{ name: 'Saphir', weight_g: 25, time_min: 60, use: 'boil', alpha_acid_pct: 3.8 }],
    brew_date: '2021-07-01',
    bottle_date: '2021-07-15',
    basis: 'Only the year was recorded, so the batch is placed in mid-2021. OG from 1.5 kg wheat LME, 0.3 kg Carapils and 0.5 kg lactose in 20 L; the unfermentable lactose keeps FG high. The red beans darkened the beer, so SRM follows the pour photo. The Saphir amount gives a typical weissbier bitterness.',
  },
  'beer/2022-belgian-quadrupel-01': {
    fg: 1.016,
    ibu: 22,
    basis: 'FG is the brew-day target from the original memo. No hops were recorded, so IBU is a typical Belgian dark strong ale value.',
  },
  'beer/2022-neipa-02-citra-nelson': {
    og: 1.070,
    fg: 1.018,
    bottle_date: '2022-08-10',
    basis: 'OG from 2.9 kg Pilsner DME in 15 L; FG from Verdant IPA’s attenuation and the residual sweetness in the tasting notes. Bottled three days after the day-4 dry hop, as the process notes describe.',
  },
  'beer/2022-porter-01-oatmeal': {
    ibu: 28,
    malts: [
      { name: 'LME (Base)', weight_kg: 3.0, lovibond: 4 },
      { name: 'Chocolate Malt', weight_kg: 0.35, lovibond: 350 },
      { name: 'Flaked Oats', weight_kg: 0.4, lovibond: 1 },
    ],
    basis: 'The linked Brewer’s Friend recipe is private. The grain bill is sized to the measured OG of 1.054 in 19 L with a typical chocolate malt share, oats are assumed for an oatmeal porter, and IBU is a typical porter value.',
  },
  'beer/2023-neipa-03-lazy-hazy-no-boil': {
    ibu: 8,
    hops: [
      { name: 'Galaxy', weight_g: 30, time_min: 7, use: 'dryhop', alpha_acid_pct: 14 },
      { name: 'Mosaic', weight_g: 30, time_min: 7, use: 'dryhop', alpha_acid_pct: 12.5 },
      { name: 'Amarillo', weight_g: 20, time_min: 7, use: 'dryhop', alpha_acid_pct: 8.5 },
    ],
    basis: 'No boil, so the only bitterness comes from dry hopping. Dry-hop amounts are typical for a 12 L hazy IPA.',
  },
  'beer/2026-english-dark-mild-01': {
    bottle_date: '2026-06-06',
    basis: 'Packaged after the recorded 14-day fermentation.',
  },
  'beer/2026-neipa-04-1000hopz': {
    bottle_date: '2026-06-12',
    basis: 'Packaged after the 12-day dry-hop schedule in the recipe notes.',
  },
  'makgeoli/2022-cherry-01': {
    og: 1.068,
    fg: 1.015,
    ibu: 0,
    srm: 5,
    bottle_date: '2023-01-03',
    basis: 'Class batch without measurements. Values are typical for a fruit makgeolli diluted to about 7 % ABV, packaged after about ten days like the single-stage batches.',
  },
  'makgeoli/2022-danyangju-01-suguk': {
    og: 1.134,
    fg: 1.020,
    ibu: 0,
    srm: 2,
    basis: 'ABV of about 15 % was recorded and the tasting notes describe a sweet finish, so FG is set high and OG follows from both.',
  },
  'makgeoli/2024-danyangju-02-mint': {
    og: 1.127,
    fg: 1.020,
    ibu: 0,
    srm: 2,
    bottle_date: '2024-03-03',
    basis: 'Same method as #01 with a wine yeast, so about 14 % ABV. Packaged on the date of the last process photo.',
  },
  'makgeoli/2024-danyangju-03': {
    og: 1.106,
    fg: 1.015,
    ibu: 0,
    srm: 2,
    bottle_date: '2024-05-04',
    basis: 'The extra 800 ml of water diluted the batch compared with #02, so ABV is set near 12 %. Packaged on the date of the last process photo.',
  },
  'mead/2023-traditional-01-acacia': {
    og: 1.095,
    fg: 1.010,
    ibu: 0,
    srm: 3,
    basis: '1.1 kg honey in about 3.3 L of must. FG reflects the second bottling, which tasted dry with some sweetness left.',
  },
};
