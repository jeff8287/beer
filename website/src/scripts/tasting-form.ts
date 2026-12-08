import { addTasting, type TastingSheet } from './tastings-api';
import { formatScore, hexagonElement, setStars, starsElement } from './tasting-charts';

// Cloudflare's Turnstile script, loaded by the page, renders the human check and puts its token into the
// form's cf-turnstile-response field.
declare global {
  interface Window {
    turnstile?: { reset(): void };
  }
}

interface HexagonTrait {
  key: string;
  label: string;
}

function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

// Reads the form into one tasting. Scores are rounded to 0.1, the slider step.
function readTasting(form: HTMLFormElement, traits: HexagonTrait[]): TastingSheet {
  const fields = new FormData(form);
  const text = (name: string) => String(fields.get(name) ?? '').trim();
  const item = (key: string) => ({ score: Math.round(Number(fields.get(key)) * 10) / 10, notes: text(key + '-notes') });
  return {
    date: text('date'),
    taster: text('taster'),
    aging: text('aging'),
    rating: item('rating'),
    traits: Object.fromEntries(traits.map(({ key }) => [key, item(key)])),
  };
}

// Keeps each score, the rating stars and the hexagon in step with the sliders, fills in today's date, and
// sends the tasting with its human-check token to the shared database. A saved tasting opens the recipe
// page, where it shows at once.
export function startTastingForm(form: HTMLFormElement): void {
  const traits: HexagonTrait[] = JSON.parse(form.dataset.hexagonTraits!);
  const date = form.querySelector<HTMLInputElement>('[data-today]')!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const status = form.querySelector<HTMLElement>('.taste-status')!;
  const hexagon = form.querySelector<HTMLElement>('[data-hexagon]')!;
  date.value ||= today();
  date.max = today();

  const stars = [...form.querySelectorAll<HTMLElement>('[data-stars]')].map((slot) => {
    const filled = starsElement(0, slot.dataset.stars as 'large' | 'medium');
    slot.replaceChildren(filled);
    return filled;
  });

  function update(): void {
    const sheet = readTasting(form, traits);
    for (const [key, { score }] of Object.entries({ rating: sheet.rating, ...sheet.traits })) {
      (form.elements.namedItem(key + '-out') as HTMLOutputElement).value = formatScore(score);
    }
    (form.elements.namedItem('rating-total') as HTMLOutputElement).value = formatScore(sheet.rating.score);
    for (const filled of stars) setStars(filled, sheet.rating.score);
    hexagon.replaceChildren(hexagonElement(traits, sheet.traits));
  }
  update();
  form.addEventListener('input', update);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const token = String(new FormData(form).get('cf-turnstile-response') ?? '');
    if (!token) {
      status.className = 'taste-status is-error';
      status.textContent = '사람 확인이 아직 끝나지 않았어요. 확인 상자를 마친 뒤 다시 보내 주세요.';
      return;
    }
    button.disabled = true;
    status.className = 'taste-status';
    status.textContent = '보내는 중…';
    try {
      await addTasting(form.dataset.recipe!, readTasting(form, traits), token);
      status.classList.add('is-done');
      status.textContent = '기록했어요. 레시피 페이지로 이동해요.';
      setTimeout(() => window.location.assign(form.dataset.recipePath + '#tastings'), 1200);
    } catch (error) {
      // A token works only once, so every retry needs a fresh check.
      window.turnstile?.reset();
      button.disabled = false;
      status.classList.add('is-error');
      const message = String(error);
      if (message.includes('human check')) {
        status.textContent = '사람 확인에 실패했어요. 확인 상자를 다시 마친 뒤 보내 주세요.';
      } else if (message.includes('too many')) {
        status.textContent = '지금 기록이 몰리고 있어요. 몇 분 뒤에 다시 보내 주세요.';
      } else {
        status.textContent = '보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.';
      }
    }
  });
}
