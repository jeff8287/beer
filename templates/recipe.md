---
name: ""
style: ""
batch_size_liters: 20
brew_date: ""
bottle_date: ""
finished_date: ""  # 소진일
bottles: null         # 병입한 병 수 (있으면 병당 비용 표시)
bottle_size_ml: null  # 병 용량 (mL)
status: "planned"  # planned | fermenting | conditioning | ready | archived

og: null
fg: null
abv: null
ibu: null
srm: null

fermentation:
  temp_celsius: null
  duration_days: null
  # room_temp_celsius: 22.8

# packaging:
#   dry_hop_date: ""
#   cold_crash:
#     planned_start_date: ""
#     duration_days: 3
#     temp_celsius: null
#   planned_bottle_date: ""
#   priming:
#     target_co2_volumes: 2.5
#     reference_temp_celsius: 22.8
#     warmest_beer_temp_celsius: null
#     bottled_liters: null
#     sugar_g: null

ingredients:
  malts: []
    # - name: "Briess Pale Ale Malt"
    #   weight_kg: 4.025
    #   lovibond: 3.5
  hops: []
    # - name: "Magnum"
    #   weight_g: 28.3
    #   time_min: 60
    #   use: "boil"  # boil | dryhop | whirlpool
    #   alpha_acid_pct: 12
  yeast:
    name: ""
    amount: ""
  other: []

process:
  mash_temp_celsius: null
  mash_duration_min: null
  strike_water_liters: null
  strike_water_temp_celsius: null
  sparge_water_liters: null
  sparge_water_temp_celsius: null
  boil_duration_min: 60
  preboil_volume_liters: null

cost:
  total_krw: null
  breakdown: []
    # - item: "Pale Ale Malt 4kg"
    #   cost_krw: 15000

tastings: []  # BJCP 채점표 구조의 시음 기록. 시음할 때마다 하나씩 추가 (총점 50점은 자동 합산)
  # - date: "2026-10-01"                   # 시음일
  #   taster: ""                           # 시음한 사람 (선택)
  #   aging: "병입 후 3주"                   # 숙성 기간
  #   aroma: { score: 9, notes: "" }        # 향, 12점 만점
  #   appearance: { score: 2, notes: "" }   # 외관, 3점 만점
  #   flavor: { score: 15, notes: "" }      # 맛, 20점 만점
  #   mouthfeel: { score: 4, notes: "" }    # 마우스필, 5점 만점
  #   overall: { score: 7, notes: "" }      # 전체 인상, 10점 만점

thumbnail: ""  # 카드·지도용 대표 이미지 (photos/<batch-slug>/thumbnail.webp)
photos: []
  # - rawr-american-pale-ale/photo1.jpg

tags:
  - beer
---

## Tasting Notes



## Gravity Readings

| Day | Date | SG |
|-----|------|----|

## Brew Notes

