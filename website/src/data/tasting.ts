// Items of a tasting, shared by the tasting form and the reviews on recipe pages. Every item is scored out
// of 5 in steps of 0.1. The rating stands for the drink as a whole and shows as stars. Six traits draw the
// hexagon, the four every drink gets and two that suit its style.

export const TASTING_SCORE_MAX = 5;

export interface TastingTrait {
  key: string;
  label: string;
  korean: string;
  hint: string;
}

export const ratingItem: TastingTrait = {
  key: 'rating',
  label: 'Rating',
  korean: '평점',
  hint: '다시 마시고 싶은 정도, 전체적인 만족도',
};

export const baseTraits: TastingTrait[] = [
  { key: 'aroma', label: 'Aroma', korean: '향', hint: '몰트, 홉, 효모에서 나는 향' },
  { key: 'appearance', label: 'Appearance', korean: '외관', hint: '색, 투명도, 거품' },
  { key: 'flavor', label: 'Flavor', korean: '맛', hint: '몰트와 홉의 맛' },
  { key: 'mouthfeel', label: 'Mouthfeel', korean: '마우스필', hint: '바디감, 탄산, 알코올 느낌' },
];

// Traits a style can add to its hexagon.
export const styleTraits = {
  balance: { label: 'Balance', korean: '밸런스', hint: '단맛과 쓴맛, 몰트와 홉이 어우러지는 정도' },
  finish: { label: 'Finish', korean: '끝맛', hint: '삼킨 뒤 남는 맛의 깔끔함과 여운' },
  hop_character: { label: 'Hops', korean: '홉 캐릭터', hint: '홉의 향과 맛이 얼마나 선명한지' },
  bitterness: { label: 'Bitterness', korean: '쓴맛', hint: '쓴맛의 세기와 질이 스타일에 맞는지' },
  juiciness: { label: 'Juiciness', korean: '주시함', hint: '열대과일 같은 즙 많은 느낌' },
  malt_character: { label: 'Malt', korean: '몰트 캐릭터', hint: '빵, 캐러멜, 토스트 같은 몰트 풍미' },
  roast: { label: 'Roast', korean: '로스트', hint: '커피, 초콜릿, 탄 맛이 조화로운지' },
  yeast_character: { label: 'Yeast', korean: '효모 캐릭터', hint: '바나나, 정향 같은 효모 향' },
  spice: { label: 'Spice', korean: '향신료', hint: '향신료가 술과 어우러지는 정도' },
  alcohol: { label: 'Alcohol', korean: '알코올', hint: '알코올 열감이 잘 녹아 있는지' },
  sweetness: { label: 'Sweetness', korean: '단맛', hint: '단맛의 세기와 균형' },
  acidity: { label: 'Acidity', korean: '산미', hint: '산미가 상쾌하게 살아 있는지' },
  fruit: { label: 'Fruit', korean: '과일', hint: '과일 풍미가 자연스러운지' },
  honey: { label: 'Honey', korean: '꿀', hint: '꿀의 향과 맛이 살아 있는지' },
} satisfies Record<string, Omit<TastingTrait, 'key'>>;

export type StyleTraitKey = keyof typeof styleTraits;
export const styleTraitKeys = Object.keys(styleTraits) as [StyleTraitKey, ...StyleTraitKey[]];

const traitsByStyle: Record<string, [StyleTraitKey, StyleTraitKey]> = {
  'New England IPA': ['juiciness', 'hop_character'],
  'American IPA': ['hop_character', 'bitterness'],
  'American Pale Ale': ['hop_character', 'balance'],
  'Weizen': ['yeast_character', 'balance'],
  'Pumpkin Ale': ['spice', 'balance'],
  'English Dark Mild': ['malt_character', 'finish'],
  'Belgian Quadrupel': ['yeast_character', 'alcohol'],
  'Oatmeal Porter': ['roast', 'balance'],
  'Imperial Stout': ['roast', 'alcohol'],
  'Cream Ale': ['finish', 'balance'],
  'Danyangju': ['sweetness', 'acidity'],
  'Fruit Makgeolli': ['fruit', 'sweetness'],
  'Traditional Mead': ['honey', 'alcohol'],
};

// The two style traits of a recipe: its own style_traits, otherwise its style's, otherwise balance and finish.
export function styleTraitKeysFor(style: string, override?: readonly StyleTraitKey[]): StyleTraitKey[] {
  return [...(override ?? traitsByStyle[style.trim()] ?? ['balance', 'finish'])];
}

// A trait by key. A review saved under a trait this file no longer lists still gets a readable label.
export function traitFor(key: string): TastingTrait {
  const base = baseTraits.find((trait) => trait.key === key);
  if (base) return base;
  const styleTrait = styleTraits[key as StyleTraitKey];
  if (styleTrait) return { key, ...styleTrait };
  const label = key.replace(/_/g, ' ');
  return { key, label, korean: label, hint: '' };
}

// The six traits of a hexagon in drawing order, clockwise from the top.
export function hexagonTraits(styleKeys: readonly string[]): TastingTrait[] {
  return [...baseTraits, ...styleKeys.map(traitFor)];
}

// A batch's average rating and number of rated tastings, as the batch cards and the brew map show them,
// such as "★ 4.2 · 3 reviews". Empty when nobody has rated the batch.
export function ratingSummary(ratings: number[]): string {
  if (ratings.length === 0) return '';
  const average = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
  return '★ ' + average.toFixed(1) + ' · ' + ratings.length + (ratings.length === 1 ? ' review' : ' reviews');
}
