---
name: "Imperial Stout #02 — 맥문협의 밤"
style: Imperial Stout
batch_size_liters: 17
brew_date: "2026-12-06"
status: fermenting
og: 1.090
fg: null
abv: null
ibu: 76.03
srm: 58.0
fermentation:
  temp_celsius: null
  room_temp_celsius: 22.8
  duration_days: null
ingredients:
  malts:
    - { name: "Briess 2 Row Brewer's Malt", weight_kg: 4.25, lovibond: 2, ppg: 37, diastatic_power_lintner: 140 }
    - { name: Briess Munich Malt 10L, weight_kg: 1.5, lovibond: 10, ppg: 36, diastatic_power_lintner: 40 }
    - { name: Brewers Oat Flakes, weight_kg: 0.5, lovibond: 2.5, ppg: 32.2, diastatic_power_lintner: 0 }
    - { name: Briess Caramel Malt 60L, weight_kg: 0.6, lovibond: 60, ppg: 35.4, diastatic_power_lintner: 0 }
    - { name: Briess Chocolate Malt 350L, weight_kg: 0.6, lovibond: 350, ppg: 29, diastatic_power_lintner: 0 }
    - { name: Briess Roasted Barley 300L, weight_kg: 0.5, lovibond: 300, ppg: 33, diastatic_power_lintner: 0 }
    - { name: Weyermann CaraRed, weight_kg: 0.1, lovibond: 20, ppg: 35, diastatic_power_lintner: 0 }
  hops:
    - { name: Columbus, weight_g: 21.7, time_min: 60, use: boil, alpha_acid_pct: 15, ibu: 38.03 }
    - { name: Columbus, weight_g: 20.5, time_min: 25, use: boil, alpha_acid_pct: 15, ibu: 24.98 }
    - { name: Columbus, weight_g: 20.5, time_min: 10, use: boil, alpha_acid_pct: 15, ibu: 13.03 }
  yeast:
    name: Kveik Yeastery K.14 Eitrheim
    amount: "7 g 2팩"
  other: []
process:
  mash_temp_celsius: 66
  mash_duration_min: 75
  strike_water_liters: 29
  strike_water_temp_celsius: 71
  sparge_water_liters: null
  sparge_water_temp_celsius: null
  boil_duration_min: 60
  preboil_volume_liters: 21
brew_day:
  targets: { og: 1.088, fg: 1.025, abv: 8.3 }
  brewers_friend:
    srm: 50
    fermentation: { og: 1.090, fg: 1.021, abv: 9.1 }
  preboil_gravity: 1.075
  postboil_volume_liters: 18
  mash_temp_range: [65, 66]
  mash_ph_range: [5.4, 5.6]
  mash_check_min: 60
  mash_out: { temp_celsius: 76, duration_min: 5 }
  no_sparge:
    water_liters: 29
    strike_temp_celsius: 71
    calcium_chloride_dihydrate_g: 0
    gypsum_g: 0
    baking_soda_g: 2
    kettle_calcium_chloride_dihydrate_g: 3.7
    source_water: { calcium_ppm: 21.8, chloride_ppm: 17.8, sulfate_ppm: 12, sodium_ppm: 8.83 }
    low_ph_baking_soda_step_g: 0.5
  fermentation_temp_range: [24, 26]
  fermentation_start_temp_celsius: 15
packaging:
  cold_crash: { planned_start_date: "2026-12-13", duration_days: 3, temp_celsius: null }
  planned_bottle_date: "2026-12-16"
  priming:
    target_co2_volumes: 2.0
    reference_temp_celsius: 22.8
    warmest_beer_temp_celsius: null
    bottled_liters: null
    sugar_g: null
gravity_readings:
  - { day: 0, date: "2026-12-06", sg: 1.060, note: "매싱 후 · 14.8 °Bx · pH 6.8? (CAL 버튼을 누른 뒤 측정, 교정 여부 미확인)" }
  - { day: 0, date: "2026-12-06", sg: 1.071, note: "라우터링 중 · 17.2 °Bx" }
  - { day: 0, date: "2026-12-06", sg: 1.090, note: "발효조 투입 후 · OG" }
cost:
  total_krw: 56680
  breakdown:
    - { item: "Briess 2-Row (4.25 kg)", cost_krw: 23800 }
    - { item: "Briess Munich 10L (1.5 kg)", cost_krw: 10500 }
    - { item: "Brewers Oat Flakes (500 g)", cost_krw: 4500 }
    - { item: "Briess Caramel 60L (600 g)", cost_krw: 5900 }
    - { item: "Briess Chocolate 350L (600 g)", cost_krw: 6300 }
    - { item: "Briess Roasted Barley 300L (500 g)", cost_krw: 4800 }
    - { item: "Weyermann CaraRed (100 g)", cost_krw: 880 }
source_url: https://www.brewersfriend.com/homebrew/recipe/view/278032/ten-fidy-clone
source_label: Brewer’s Friend Ten FIDY Clone by frankzeye
show_body: true
bottle_label_image: 2026-imperial-stout-02-ten-fidy/bottle-label.webp
photos:
  - 2026-imperial-stout-02-ten-fidy/bottle-label.webp
  - 2026-imperial-stout-02-ten-fidy/malt-dot-matrix.png
tags: [beer, imperial-stout, kveik]
---

## Tasting Notes

목표는 로스팅 커피와 다크초콜릿, 뮤닉과 크리스털의 토피, 오트의 부드러운 질감이다. OG는 양조일 실측값이다. IBU와 색도는 계산값이다.

## Brew Notes

- 공방 이용료는 협회가 지원했고, 홉과 효모는 협회장님이 독립맥주공장에서 협찬해 주셨다. 비용은 서울홈브루 거래명세표의 곡물 구입비이며, 공용 2-Row와 CaraRed는 사용량으로 나눴다.

- 발효조 17 L 계획. 양조 당일 아리수를 사용했고, CaraRed 100 g을 추가해 곡물은 총 8.05 kg이었다. 양조장 효율 65%, 시간당 증발 3 L, 케틀에서 발효조로 옮길 때 손실 1 L를 가정했다. 표시한 맥즙 부피는 냉각 기준이다.
- 노스파지 · **29.0 L / 71°C**(곡물 20°C) → **65–66°C / 75분**(60분 전분 전환 확인) → **76°C / 5분 매시아웃** → 라우터링.
- 노스파지 용수 29.0 L · 식용 베이킹소다(NaHCO₃) **2 g**을 매시에 넣고, CaCl₂·2H₂O **3.7 g**은 보일 시작 때 케틀에 넣는다 → **Ca 56.6 / Cl 79.3 / SO₄ 12.0 / Na 27.7 ppm**(용수 29.0 L 기준). 이온 농도는 기존 원수 조성을 넣은 설계값이다. 염화칼슘은 매시 pH를 낮추므로 보일로 옮겼다. 매싱 pH **5.4–5.6**, 목표 **5.5**(10–15분, 실온 시료). pH 5.4 미만이면 베이킹소다를 **0.5 g씩** 더 섞고 재측정.
- 보일 전 **21 L / SG 1.075** → 60분 보일 → 냉각 케틀 **18 L / OG 1.088**.
- 보일 종료 60분·25분·10분 전에 콜롬버스 **21.7 g·20.5 g·20.5 g**을 넣는다. 총 **62.7 g**, 펠릿 AA 15% 기준이다. AA 13%라면 **25.0 g·23.7 g·23.7 g**으로 환산한다.
- Eitrheim 7 g 두 팩(**14 g**, 0.82 g/L)을 **15°C 내외**에서 접종하고 발효를 시작한다. 활동이 잦아들면 **24–26°C**로 올려 마무리한다. 제조사는 고비중이거나 18°C 미만에서 발효할 때 60 g/hL을 권장하고, 17 L에는 **10.2 g**이다. 효모 영양제는 넣지 않는다. 예상 FG는 **1.023–1.027**, 예상 도수는 **약 8.0–8.5%**다. SG가 안정된 뒤 병 또는 케그에서 컨디셔닝한다.
- 기준 배합의 크리스털 50L는 서울홈브루에서 소분으로 주문할 수 있는 Briess Caramel 60L로 바꿨다. 초콜릿 몰트 350L와 로스티드 발리 300L는 기준 배합대로 적용했다.

## Brewer’s Friend 계산 기록

Brewer’s Friend 레시피 계산기에 배합을 직접 입력한 뒤 결과 패널에서 읽은 값이다. OG 목표는 1.088이었다. 아래 계산은 CaraRed를 추가하기 전 설계 배합 기준이다. [Brewer’s Friend Recipe Calculator](https://www.brewersfriend.com/homebrew/recipe/calculator)

| OG | FG | ABV | IBU | SRM |
|---:|---:|---:|---:|---:|
| 1.090 | 1.021 | 9.10% | 76.03 | 50 |

- Metric / All Grain / 20C Imperial Stout. 발효조 17 L, 보일 전 21 L, 보일 후 18 L, 보일 60분, 양조장 효율 65%.
- 계산기 카탈로그에서 Briess Brewers Malt 2-Row **1.8°L**, Bonlander Munich **10L**, Brewers Oat Flakes, Caramel **60L**, Chocolate **350L**, Roasted Barley **300L**를 골랐다. 곡물 총량은 7.95 kg으로 입력했다.
- Eitrheim 2팩, 25°C. FG와 ABV는 계산기의 기본 감쇠 모델 추정치다.
- 콜롬버스는 펠릿 AA 15%로 입력했다. 계산기에서 보일 **60분 38.03 IBU**, **25분 24.98 IBU**, **10분 13.03 IBU**로 나왔다.
- Brewer’s Friend 용수 계산기(Mash Chemistry)에 베이킹소다 2 g만 매시에 넣으면 예측 매시 pH는 원수 중탄산염 0 mg/L일 때 **5.45**, 이온 균형 추정치 66 mg/L일 때 **5.54**였다. Na는 **27.7 ppm**이다.
