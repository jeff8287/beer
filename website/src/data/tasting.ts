// BJCP scoresheet categories in sheet order, with their maximum points and what tasters look for.
export const tastingCategories = [
  { key: 'aroma', label: 'Aroma', korean: '향', max: 12, hint: '몰트, 홉, 효모에서 나는 향' },
  { key: 'appearance', label: 'Appearance', korean: '외관', max: 3, hint: '색, 투명도, 거품' },
  { key: 'flavor', label: 'Flavor', korean: '맛', max: 20, hint: '몰트와 홉의 맛, 쓴맛, 균형, 끝맛' },
  { key: 'mouthfeel', label: 'Mouthfeel', korean: '마우스필', max: 5, hint: '바디감, 탄산, 알코올 느낌' },
  { key: 'overall', label: 'Overall Impression', korean: '전체 인상', max: 10, hint: '다시 마시고 싶은 정도, 전체적인 만족도' },
] as const;

export const TASTING_TOTAL_MAX = 50;
