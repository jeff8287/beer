---
name: "American IPA #01 — 맥문협의 낮"
style: American IPA
batch_size_liters: 20
brew_date: "2026-12-06"
status: fermenting
og: 1.072
fg: null
abv: null
ibu: 49.96
srm: 7.3
fermentation:
  temp_celsius: null
  room_temp_celsius: 22.8
  duration_days: null
ingredients:
  malts:
    - { name: "Briess 2 Row Brewer's Malt", weight_kg: 5.75, lovibond: 2, ppg: 37, diastatic_power_lintner: 140 }
    - { name: Weyermann CaraRed, weight_kg: 0.4, lovibond: 20, ppg: 35, diastatic_power_lintner: 0 }
    - { name: Simpsons Aromatic Malt, weight_kg: 0.2, lovibond: 23, ppg: 33, diastatic_power_lintner: 0 }
  hops:
    - { name: Sabro, weight_g: 21.2, time_min: 60, use: boil, alpha_acid_pct: 14, ibu: 35.88 }
    - { name: Sabro, weight_g: 7.5, time_min: 15, use: boil, alpha_acid_pct: 14, ibu: 6.30 }
    - { name: Sabro, weight_g: 7.5, time_min: 5, use: boil, alpha_acid_pct: 14, ibu: 2.53 }
    - { name: Sabro, weight_g: 15, time_min: 15, use: whirlpool, alpha_acid_pct: 14, ibu: 5.25 }
    - { name: Sabro, weight_g: 30, time_min: 0, use: dryhop, alpha_acid_pct: 14, ibu: null }
  yeast:
    name: Kveik Yeastery K.1 Voss
    amount: "7 g 1팩"
  other: []
process:
  mash_temp_celsius: 65
  mash_duration_min: 60
  strike_water_liters: 30.4
  strike_water_temp_celsius: 69
  sparge_water_liters: null
  sparge_water_temp_celsius: null
  boil_duration_min: 60
  preboil_volume_liters: 24
brew_day:
  targets: { og: 1.063, fg: 1.014, abv: 6.4 }
  brewers_friend:
    srm: 6.97
    fermentation: { og: 1.063, fg: 1.008, abv: 7.26 }
  preboil_gravity: 1.055
  postboil_volume_liters: 21
  mash_ph_range: [5.2, 5.4]
  mash_out: { temp_celsius: 76, duration_min: 5 }
  no_sparge:
    water_liters: 30.4
    strike_temp_celsius: 69
    calcium_chloride_dihydrate_g: 0
    gypsum_g: 0
    kettle_calcium_chloride_dihydrate_g: 2.4
    source_water: { calcium_ppm: 21.8, chloride_ppm: 17.8, sulfate_ppm: 12, sodium_ppm: 8.83 }
  fermentation_temp_range: [26, 28]
  whirlpool_temp_range: [79, 80]
packaging:
  dry_hop_date: "2026-12-11"
  cold_crash: { planned_start_date: "2026-12-13", duration_days: 3, temp_celsius: null }
  planned_bottle_date: "2026-12-16"
  priming:
    target_co2_volumes: 2.5
    reference_temp_celsius: 22.8
    warmest_beer_temp_celsius: null
    bottled_liters: null
    sugar_g: null
gravity_readings:
  - { day: 0, date: "2026-12-06", sg: 1.058, note: "매싱 후 · 14.2 °Bx · pH 6.8? (CAL 버튼을 누른 뒤 측정, 교정 여부 미확인)" }
  - { day: 0, date: "2026-12-06", sg: 1.072, note: "발효조 투입 후 · OG" }
cost:
  total_krw: 38720
  breakdown:
    - { item: "Briess 2-Row (5.75 kg)", cost_krw: 32200 }
    - { item: "Weyermann CaraRed (400 g)", cost_krw: 3520 }
    - { item: "Simpsons Aromatic (200 g)", cost_krw: 3000 }
source_url: https://socohomebrew.com/content/SoCo%20Sabro%20IPA%20All%20Grain%20Recipe%20Sheet.pdf
source_label: SoCo Sabro IPA All Grain Recipe Sheet
show_body: true
bottle_label_image: 2026-american-ipa-01-sabro-single/bottle-label.webp
photos:
  - 2026-american-ipa-01-sabro-single/bottle-label.webp
  - 2026-american-ipa-01-sabro-single/coconut-hop.png
tags: [beer, american-ipa, sabro, kveik]
---

## Tasting Notes

목표는 귤 껍질과 라임, 은은한 코코넛, 쌉쌀하고 드라이한 끝맛이다. OG는 양조일 실측값이다. IBU와 색도는 계산값이다.

## Brew Notes

- 공방 이용료는 협회가 지원했고, 홉과 효모는 협회장님이 독립맥주공장에서 협찬해 주셨다. 비용은 서울홈브루 거래명세표의 곡물 구입비이며, 공용 2-Row와 CaraRed는 사용량으로 나눴다.

- 발효조 20 L 기준. 양조장 효율 65%, 시간당 증발 3 L, 케틀에서 발효조로 옮길 때 손실 1 L를 가정했다. 표시한 맥즙 부피는 냉각 기준이다.
- 노스파지 · **30.4 L / 69°C**(곡물 20°C) → **65°C / 60분** → **76°C / 5분 매시아웃** → 라우터링. 매싱 pH **5.2–5.4**(10–15분, 실온 시료).
- 노스파지 용수 30.4 L · 매시에는 염을 넣지 않고, CaCl₂·2H₂O **2.4 g**은 보일 시작 때 케틀에 넣는다 → **Ca 43.3 / Cl 55.9 / SO₄ 12.0 / Na 8.8 ppm**(용수 30.4 L 기준). 조엽수림과 동일한 원수 가정. 칼슘은 탁도 개선, 염화물은 바디감을 맡는다. 석고는 황산염이 사브로의 코코넛 향과 부딪힐 수 있어 뺐다.
- 보일 전 **24 L / SG 1.055** → 60분 보일 → 냉각 케틀 **21 L / OG 1.063**.
- 보일 종료 60분·15분·5분 전에 사브로 **21.2g·7.5g·7.5g**을 넣는다. 79–80°C로 내린 뒤 **15g**을 넣고 15분 월풀한다. **30g**으로 드라이홉한다. 사브로 총량은 **81.2g**이다.
- 표시 IBU는 사브로 펠릿 AA 14%, 월풀 이용률 5%를 입력한 Brewer’s Friend 추정치다. 봉지의 AA가 다르면 모든 사브로 투입에 실제 AA를 넣고, 월풀 포함 50 IBU에 맞도록 60분 투입량을 다시 조정한다.
- Voss 7g을 접종하고 맥즙 온도 **26–28°C**에서 발효한다.
- SoCo의 카라멜 비엔나는 주문 가능한 제품 목록에서 확인한 CaraRed 16–23L로 잡았다. 아로매틱은 Simpsons Aromatic Malt를 사용한다.

## Brewer’s Friend 계산 기록

Brewer’s Friend 레시피 계산기에 배합을 직접 입력한 뒤 결과 패널에서 읽은 값이다. 양조 전 설계 배합의 계산값이다. [Brewer’s Friend Recipe Calculator](https://www.brewersfriend.com/homebrew/recipe/calculator)

| OG | FG | ABV | IBU | SRM |
|---:|---:|---:|---:|---:|
| 1.063 | 1.008 | 7.26% | 49.96 | 6.97 |

- Metric / All Grain / 21A American IPA. 발효조 20 L, 보일 전 24 L, 보일 후 21 L, 보일 60분, 양조장 효율 65%.
- 계산기 카탈로그에서 Briess Brewers Malt 2-Row **1.8°L**, Weyermann CaraRed **19.3°L**, Simpsons Aromatic Malt **23.04°L**를 선택했다. 각 곡물 중량은 배합과 같다.
- Kveik Yeastery Voss Kveik 1팩, 27°C. FG와 ABV는 계산기의 기본 감쇠 모델 추정치다.
- 사브로는 펠릿 AA 14%로 입력했다. 계산기에서 보일 **60분 35.88 IBU**, **15분 6.30 IBU**, **5분 2.53 IBU**, **월풀 5.25 IBU**로 나왔다. 월풀은 **80°C·15분·이용률 5%**, 드라이홉은 **5일**이다.
- Brewer’s Friend 용수 계산기(Mash Chemistry)에서 CaCl₂·2H₂O 2.4 g을 넣은 최종 이온은 **Ca 43.3 / Cl 55.9 / SO₄ 12.0 ppm**으로 작업표 계산과 같았다. 매시에 염을 넣지 않으면 예측 매시 pH는 원수 중탄산염 0 mg/L일 때 **5.63**, 이온 균형 추정치 66 mg/L일 때 **5.75**였다.
