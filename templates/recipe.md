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

# style_traits: [hop_character, bitterness]  # 시음 육각형의 스타일 특징 두 개. 생략하면 스타일 기본값 (website/src/data/tasting.ts)

tastings: []  # 시음 기록. 시음할 때마다 하나씩 추가. 모든 항목 5점 만점, 0.1 단위, 총점 없음
  # - date: "2026-10-01"                       # 시음일
  #   taster: ""                               # 시음한 사람 (선택)
  #   aging: "병입 후 3주"                       # 숙성 기간
  #   rating: { score: 4.2, notes: "" }         # 평점. 리뷰에 별로 표시되는 대표 점수
  #   aroma: { score: 3.8, notes: "" }          # 향 (여기부터 육각형)
  #   appearance: { score: 4.0, notes: "" }     # 외관
  #   flavor: { score: 4.1, notes: "" }         # 맛
  #   mouthfeel: { score: 3.5, notes: "" }      # 마우스필
  #   hop_character: { score: 4.3, notes: "" }  # 스타일 특징 1 (American IPA 기본값)
  #   bitterness: { score: 3.9, notes: "" }     # 스타일 특징 2

thumbnail: ""  # 카드·지도용 대표 이미지 (photos/<batch-slug>/thumbnail.webp)
photos: []
  # - rawr-american-pale-ale/photo1.jpg

show_body: false     # true면 아래 본문을 레시피 페이지에 표시
body_position: top   # top | bottom | intro. show_body가 true일 때 본문 위치
  # top: 접힌 Brewing details 맨 위에 본문 전체
  # bottom: 접힌 Brewing details 맨 아래에 본문 전체
  # intro: 본문의 첫 단락이나 인용문을 제목 아래(접힌 영역 밖)에 소개글로 표시하고, 나머지는 Brewing details 맨 위에 표시
  #        소개글로 보일 문장만 첫 단락에 쓰고, 양조 기록은 빈 줄 다음 단락부터 쓴다

tags:
  - beer
---

## Tasting Notes



## Gravity Readings

| Day | Date | SG |
|-----|------|----|

## Brew Notes

