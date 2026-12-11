# AGENTS.md — Beer Brewing Log

이 프로젝트는 맥주 자가양조 기록 저장소입니다.

## 메모 → 템플릿 변환 규칙

사용자가 자유 형식 메모를 제공하면 아래 규칙에 따라 변환합니다.

### 분류 기준

- **레시피**: 재료, 공정, 비중, 배치 크기 등 양조 기록이 포함된 경우 → `recipes/<category>/<slug>.md`
- **학습 노트**: 팁, 실험 결과, 배운 점 등 → `notes/<slug>.md`
- 하나의 메모에 둘 다 포함되면 분리하여 각각 생성

### 카테고리 (`recipes/` 하위 폴더)

- `beer/` — 맥주 (IPA, Stout, Porter, APA, Weizen, Pumpkin Ale 등)
- `makgeoli/` — 전통주 (막걸리, 단양주, 과실주 등)
- `mead/` — 미드

### Slug 생성

패턴: `<brew_year>-<style>-<NN>[-<name>].md`
- `<style>`: 소문자 kebab-case 스타일명 (e.g., `belgian-quadrupel`, `neipa`, `danyangju`, `pumpkin-ale`)
- `<NN>`: 같은 스타일 내 2자리 순번 (01, 02, ...). 항상 붙인다(추후 같은 스타일을 또 만들 수 있기 때문)
- `<name>`: 별칭이 있으면 번호 뒤에 붙인다. 없으면 생략

예시:
- "RAWR American Pale Ale" (2026) → `recipes/beer/2026-apa-01-rawr.md`
- "Belgian Quadrupel 2022" → `recipes/beer/2022-belgian-quadrupel-01.md`
- "빚음 둘: 찹쌀 단양주 민트" (2024) → `recipes/makgeoli/2024-danyangju-02-mint.md`
- 별칭 없는 2번째 NEIPA (2022) → `recipes/beer/2022-neipa-02-citra-single.md`

### 레시피 템플릿 (`templates/recipe.md`)

YAML frontmatter 필수 필드:
- `name`: 배치명 (string)
- `style`: 맥주 스타일 (string, e.g., "American Pale Ale")
- `batch_size_liters`: 배치 크기 (number, default 20)
- `brew_date`: 양조일 (string, YYYY-MM-DD)
- `bottle_date`: 병입일 (string, optional)
- `status`: planned | fermenting | conditioning | ready | archived
- `og`, `fg`, `abv`, `ibu`, `srm`: 수치 (number | null)
- `fermentation`: `{ temp_celsius, duration_days }` (optional)
- `ingredients`:
  - `malts`: `[{ name, weight_kg, lovibond }]` (lovibond: SRM 계산용, optional)
  - `hops`: `[{ name, weight_g, time_min, use, alpha_acid_pct }]` (use: boil | dryhop | whirlpool, alpha_acid_pct: IBU 계산용, optional)
  - `yeast`: `{ name, amount }`
  - `other`: `[]` (optional)
- `process`: mash/sparge/boil 상세 (optional)
- `cost`: `{ total_krw, breakdown: [{ item, cost_krw }] }` (optional)
  - 항목 합이 `total_krw`보다 크면 빌드가 실패함. 상세 페이지와 Costs 페이지(`/costs/`)에 리터당 비용이 나옴
- `bottles`, `bottle_size_ml`: 병입한 병 수와 병 용량(mL) (optional). `bottles`가 있으면 병당 비용도 표시
- 양조 작업표(`/brew/<레시피>/`)에서 폰으로 입력한 실측값과 발효 중 비중 기록은 그 폰의 브라우저에 저장되고, 작업표 맨 아래에서 frontmatter YAML로 복사할 수 있음. 복사한 키(`brew_date`, `status`, `og`, `fg`, `abv`, `bottles`, `packaging`, `gravity_readings` 등)를 레시피 파일의 같은 키에 덮어쓰면 됨
- `tastings`: 시음 기록 배열 (optional). 시음할 때마다 `{ date, aging, rating, aroma, appearance, flavor, mouthfeel, <스타일 특징 두 개> }`를 하나씩 추가
  - `date`: 시음일, `taster`: 시음한 사람 (optional), `aging`: 숙성 기간 (string, e.g., "병입 후 3주", optional)
  - 항목마다 `{ score, notes }`이고 모두 5점 만점, 0.1 단위. 총점은 계산하지 않음
  - `rating`은 전체 평점이고 레시피 페이지 리뷰에서 별로 가장 크게 표시됨
  - 나머지 여섯 항목은 육각형 그래프로 표시됨. 공통 네 항목(`aroma`, `appearance`, `flavor`, `mouthfeel`)에 스타일 특징 두 개를 더함. 스타일별 기본 특징은 `website/src/data/tasting.ts`의 `traitsByStyle`에 있고(목록에 없는 스타일은 `balance`, `finish`), 레시피에 `style_traits: [키, 키]`를 쓰면 바꿀 수 있음. 레시피의 두 특징과 다른 특징을 채점하면 빌드가 실패함
  - 자유 문자열 `tasting_notes`는 따로 유지
  - 방문자가 사이트의 시음 기록 페이지(`/taste/<레시피>/`)에서 남긴 기록은 Cloudflare Turnstile 사람 확인을 통과해야 Edge Function `beer-tasting`(`supabase/functions/beer-tasting/`)이 Supabase `beer_tastings` 테이블에 저장하고, 레시피 페이지에 함께 표시됨 (`supabase/beer_tastings.sql`). 스타일 특징 점수는 `style_traits` jsonb 열에 들어감. 브라우저가 테이블에 직접 쓰는 권한은 없음
  - 확인과 저장은 공용 저장소 jeff8287/supabase-shared의 방문자 제출 코드가 함. 함수는 그 코드를 커밋 SHA로 고정해 가져오고, 양식의 Turnstile action은 `beer-tasting`이어야 통과함. 같은 Supabase를 쓰는 다른 프로젝트와의 이름·DB·Auth 규칙도 그 저장소 README에 있음
  - 양조자는 관리 페이지(`/admin/`, 검색 제외)에서 GitHub로 로그인해 방문자 기록을 숨기거나 지울 수 있음. 숨긴 기록(`hidden`)은 공개 조회에서 빠짐. 관리 권한은 `beer_admins` 테이블의 GitHub 숫자 ID로 정하고, 데이터베이스 함수 `beer_is_admin()`이 확인함
  - 홈 카드와 Map은 레시피의 `tastings` 평점과 방문자 평점을 합쳐 배치별 평균 평점과 기록 수를 표시함
- `photos`: 사진 경로 배열 (optional)
- `show_body`: 본문(frontmatter 아래 마크다운)을 레시피 페이지에 표시할지 여부 (boolean, default false)
- `body_position`: 본문 위치 (top | bottom | intro, default top). 레시피 페이지는 사진, Stats, 리뷰를 먼저 보여 주고 나머지 양조 정보는 접힌 "Brewing details"에 넣음
  - `top`, `bottom`: 본문 전체를 Brewing details의 맨 위나 맨 아래에 표시
  - `intro`: 본문의 첫 단락이나 인용문을 제목 아래, 접힌 영역 밖에 소개글로 표시하고 나머지는 Brewing details 맨 위에 표시. 소개글로 보일 문장만 첫 단락에 쓰고, 양조 기록은 빈 줄 다음 단락부터 씀. 본문이 소개글 하나뿐이면 전체가 밖에 보임 (e.g., RAWR의 인용문)
- `tags`: `[beer, ...]`

본문 섹션: Tasting Notes, Gravity Readings (table), Brew Notes

### 학습 노트 템플릿 (`templates/note.md`)

YAML frontmatter:
- `title`: 제목 (string)
- `created`: 생성일 (string, YYYY-MM-DD)
- `tags`: `[beer, learning]`
- `category`: sparging | sanitization | fermentation | equipment | ingredients | general

### ABV / IBU / SRM 자동 계산

frontmatter에 값이 비어 있으면 웹사이트에서 자동 계산됩니다. 에이전트가 변환 시에도 계산해서 채워주세요:

- **ABV** = `(OG - FG) × 131.25` (OG, FG만 있으면 계산 가능)
- **IBU** = Tinseth 공식 (홉별 `alpha_acid_pct` 필요)
- **SRM** = Morey 공식 (몰트별 `lovibond` 필요)

일반적인 alpha acid 값: Magnum 12%, Cascade 5.5%, Centennial 10%, Chinook 13%, Citra 12%, Simcoe 13%, Mosaic 12.5%
일반적인 lovibond 값: Pale Ale Malt 3.5, Munich 6, Caramel/Crystal 40L→40, Chocolate 350, Roasted Barley 300

### 이미지 규칙

- 사진은 `photos/<batch-slug>/` 폴더에 저장 (batch-slug는 레시피 파일 basename과 동일, 카테고리 폴더 미포함)
- **반드시 표준 마크다운 문법 사용**: `![설명](../../photos/<batch-slug>/filename.jpg)` (레시피가 `recipes/<category>/` 아래라 `../../`)
- **Obsidian 위키링크 사용 금지**: `![[image]]` 형식은 웹사이트에서 렌더링되지 않음

### 변환 예시

입력 (자유 메모):
```
오늘 ipa 만들었다. 20리터 배치.
페일몰트 5kg, 캐러멜40 0.5kg
센테니얼 30g 60분, 캐스케이드 20g 10분
us-05 효모 1팩
68도 60분 매싱, 스파지 78도
og 1.062
```

출력: `recipes/beer/2026-ipa-02.md` (적절한 frontmatter + 본문)

## 디렉토리 구조

```
recipes/    # 배치별 레시피 (public, git tracked)
  beer/       # 맥주
  makgeoli/   # 전통주
  mead/       # 미드
notes/      # 학습 노트 (private, .gitignored)
photos/     # 배치별 사진 (public)
templates/  # 템플릿 파일
website/    # Astro 웹사이트
inventory.yaml  # 보유 재료 재고. 사이트 Inventory 페이지(/inventory/)가 읽고, 값이 틀리면 빌드가 실패함
shop-catalog.yaml  # 서울홈브루 판매 단위·가격. Inventory 페이지 장보기 목록이 planned 레시피 부족분을 이 단위로 계산함
```

## 웹사이트

- `website/` 디렉토리에서 `npm run dev`로 로컬 개발
- `recipes/`에 새 .md 추가 → 자동으로 웹 페이지 생성
- push하면 GitHub Actions가 자동 배포
