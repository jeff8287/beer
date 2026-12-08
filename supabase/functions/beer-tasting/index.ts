// Saves a tasting that a visitor sends from the BCD Project brewing log (github.com/jeff8287/beer) after
// checking its Cloudflare Turnstile token, so only people who pass the human check can add tastings.
// Visitors have no Supabase session, so the function runs without JWT verification (see ../../config.toml)
// and writes with the service role. Browsers cannot insert into beer_tastings directly.
//
// Deploy:  supabase functions deploy beer-tasting --project-ref vhpblcsonyygiyinjbzy --use-api
// Secret:  supabase secrets set --project-ref vhpblcsonyygiyinjbzy TURNSTILE_SECRET_KEY=...

const SITE_ORIGIN = 'https://jeff8287.github.io';
// Local previews of the site run on localhost or 127.0.0.1 with any port.
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// Columns a visitor may fill. Everything else in the request is ignored. Scores are out of 5 in steps of
// 0.1, and style_traits holds the recipe's two style traits (see supabase/beer_tastings.sql).
const COLUMNS = [
  'recipe', 'tasted_on', 'taster', 'aging',
  'rating', 'rating_notes',
  'aroma', 'aroma_notes', 'appearance', 'appearance_notes', 'flavor', 'flavor_notes',
  'mouthfeel', 'mouthfeel_notes', 'style_traits',
];

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin === SITE_ORIGIN || (origin !== null && LOCAL_ORIGIN.test(origin));
  return {
    'Access-Control-Allow-Origin': allowed ? origin! : SITE_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
    Vary: 'Origin',
  };
}

function reply(status: number, body: Record<string, unknown>, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  });
}

async function passedTurnstile(token: string, remoteIp: string | null): Promise<boolean> {
  const form = new FormData();
  form.append('secret', Deno.env.get('TURNSTILE_SECRET_KEY') ?? '');
  form.append('response', token);
  if (remoteIp) form.append('remoteip', remoteIp);
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const result = await response.json();
  return result.success === true;
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin');
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (request.method !== 'POST') return reply(405, { error: 'method not allowed' }, origin);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: 'invalid JSON' }, origin);
  }
  const token = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
  if (!token) return reply(400, { error: 'missing turnstile token' }, origin);
  const remoteIp = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;
  if (!(await passedTurnstile(token, remoteIp))) return reply(403, { error: 'human check failed' }, origin);

  const row = Object.fromEntries(COLUMNS.filter((column) => column in body).map((column) => [column, body[column]]));
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const saved = await fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/beer_tastings', {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(row),
  });
  if (!saved.ok) {
    // Check constraints and the rate-limit trigger explain what was wrong with the tasting.
    const detail = await saved.json().catch(() => ({}));
    const status = String(detail.message ?? '').includes('too many') ? 429 : 400;
    return reply(status, { error: detail.message ?? 'saving failed' }, origin);
  }
  return reply(201, { ok: true }, origin);
});
