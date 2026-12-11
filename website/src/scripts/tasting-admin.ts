import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../data/supabase';

// The brewer signs in with GitHub through the auth of the shared Supabase project. Supabase sends the browser
// back here with the access token in the address fragment (the implicit flow). The page keeps the token in
// this tab's sessionStorage and asks for a new sign-in once it expires. Whether the account may manage
// tastings is decided in the database by beer_is_admin() (supabase/beer_tastings.sql).
const SESSION_KEY = 'beer-admin-session';

interface Session {
  accessToken: string;
  // Milliseconds since the epoch.
  expiresAt: number;
}

interface AdminTasting {
  id: string;
  recipe: string;
  tasted_on: string;
  taster: string;
  aging: string;
  rating: number;
  rating_notes: string;
  aroma_notes: string;
  appearance_notes: string;
  flavor_notes: string;
  mouthfeel_notes: string;
  style_traits: Record<string, { score: number; notes?: string }>;
  hidden: boolean;
  created_at: string;
}

type Recipes = Record<string, { name: string; url: string }>;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// The session or the error Supabase put in the address after GitHub sign-in. The fragment is removed from
// the address so the token does not stay in the history or a copied link.
function readAddress(): { session: Session | null; error: string } {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has('access_token') && !params.has('error')) return { session: null, error: '' };
  history.replaceState(null, '', location.pathname + location.search);
  const token = params.get('access_token');
  return {
    session: token ? { accessToken: token, expiresAt: Number(params.get('expires_at')) * 1000 } : null,
    error: params.get('error_description') ?? params.get('error') ?? '',
  };
}

// The saved session, unless it expires within a minute.
function storedSession(): Session | null {
  const session: Session | null = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
  return session && session.expiresAt - 60_000 > Date.now() ? session : null;
}

// Every note a tasting carries, the rating's first, so spam in any field shows.
function notesOf(tasting: AdminTasting): string {
  return [
    tasting.rating_notes,
    tasting.aroma_notes,
    tasting.appearance_notes,
    tasting.flavor_notes,
    tasting.mouthfeel_notes,
    ...Object.values(tasting.style_traits ?? {}).map((trait) => trait.notes ?? ''),
  ].filter(Boolean).join('\n');
}

export async function startAdmin(section: HTMLElement): Promise<void> {
  const recipes: Recipes = JSON.parse(section.querySelector('[data-recipes]')!.textContent!);
  const list = section.querySelector<HTMLElement>('[data-list]')!;
  const status = section.querySelector<HTMLElement>('[data-status]')!;
  const signIn = section.querySelector<HTMLButtonElement>('[data-sign-in]')!;
  const account = section.querySelector<HTMLElement>('[data-account]')!;
  const accountName = section.querySelector<HTMLElement>('[data-account-name]')!;
  const signOut = section.querySelector<HTMLButtonElement>('[data-sign-out]')!;

  signIn.addEventListener('click', () => {
    location.href = SUPABASE_URL + '/auth/v1/authorize?provider=github&redirect_to='
      + encodeURIComponent(location.origin + location.pathname);
  });

  const fromAddress = readAddress();
  if (fromAddress.session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(fromAddress.session));
  const session = storedSession();
  if (!session) {
    signIn.hidden = false;
    status.textContent = fromAddress.error
      ? '로그인하지 못했어요. ' + fromAddress.error
      : '양조자 GitHub 계정으로 로그인해 주세요.';
    return;
  }

  // A request to Supabase as the signed-in user. A rejected token ends the session: the database answers 401
  // for an expired token, and the auth server answers 403 for a token it cannot read.
  async function api(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(SUPABASE_URL + path, {
      ...init,
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: 'Bearer ' + session!.accessToken,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
    if (response.status === 401 || (response.status === 403 && path.startsWith('/auth/'))) {
      sessionStorage.removeItem(SESSION_KEY);
      signIn.hidden = false;
      throw new Error('로그인이 만료됐어요. 다시 로그인해 주세요.');
    }
    if (!response.ok) throw new Error('요청이 실패했어요 (' + response.status + ').');
    return response;
  }

  // The page forgets the token even when the sign-out request fails.
  signOut.addEventListener('click', async () => {
    sessionStorage.removeItem(SESSION_KEY);
    await api('/auth/v1/logout', { method: 'POST' }).catch(() => {});
    location.reload();
  });

  let tastings: AdminTasting[] = [];

  function render() {
    const hiddenCount = tastings.filter((tasting) => tasting.hidden).length;
    status.textContent = tastings.length === 0
      ? '방문자 시음 기록이 없어요.'
      : '기록 ' + tastings.length + '개 · 숨김 ' + hiddenCount + '개';
    list.replaceChildren(...tastings.map(tastingItem));
  }

  async function setHidden(tasting: AdminTasting, hidden: boolean) {
    const response = await api('/rest/v1/beer_tastings?id=eq.' + tasting.id, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ hidden }),
    });
    const [row] = (await response.json()) as AdminTasting[];
    if (!row) throw new Error('기록을 바꾸지 못했어요.');
    tasting.hidden = row.hidden;
  }

  async function remove(tasting: AdminTasting) {
    const response = await api('/rest/v1/beer_tastings?id=eq.' + tasting.id, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' },
    });
    if (((await response.json()) as AdminTasting[]).length === 0) throw new Error('기록을 지우지 못했어요.');
    tastings = tastings.filter((other) => other !== tasting);
  }

  // Runs a change from a button, keeping the buttons disabled until it finishes.
  async function act(buttons: HTMLButtonElement[], change: () => Promise<void>) {
    for (const button of buttons) button.disabled = true;
    try {
      await change();
      render();
    } catch (error) {
      for (const button of buttons) button.disabled = false;
      status.textContent = (error as Error).message;
    }
  }

  function tastingItem(tasting: AdminTasting): HTMLLIElement {
    const item = element('li', 'admin-tasting' + (tasting.hidden ? ' is-hidden' : ''));
    const text = element('div');
    const head = element('p', 'admin-tasting-head');
    const recipe = recipes[tasting.recipe];
    if (recipe) {
      const link = element('a', '', recipe.name);
      link.href = recipe.url;
      head.append(link);
    } else {
      head.append(element('span', '', tasting.recipe));
    }
    head.append(element('span', 'admin-tasting-rating', '★ ' + Number(tasting.rating).toFixed(1)));
    if (tasting.taster) head.append(element('span', '', tasting.taster));
    head.append(element('span', '', tasting.tasted_on));
    if (tasting.hidden) head.append(element('span', 'admin-hidden-tag', '숨김'));
    text.append(head);
    const notes = notesOf(tasting);
    if (notes) text.append(element('p', 'admin-tasting-notes', notes));
    const submitted = new Date(tasting.created_at).toLocaleString('ko-KR');
    text.append(element('p', 'admin-tasting-meta', '제출 ' + submitted + (tasting.aging ? ' · ' + tasting.aging : '')));

    const actions = element('div', 'admin-actions');
    const toggle = element('button', '', tasting.hidden ? '다시 보이기' : '숨기기');
    const del = element('button', 'admin-delete', '삭제');
    toggle.type = del.type = 'button';
    toggle.addEventListener('click', () => act([toggle, del], () => setHidden(tasting, !tasting.hidden)));
    del.addEventListener('click', () => {
      const name = recipe?.name ?? tasting.recipe;
      if (confirm(name + ' 시음 기록(' + tasting.tasted_on + ')을 지울까요? 지운 기록은 되돌릴 수 없어요.')) {
        act([toggle, del], () => remove(tasting));
      }
    });
    actions.append(toggle, del);
    item.append(text, actions);
    return item;
  }

  try {
    const user = await (await api('/auth/v1/user')).json();
    accountName.textContent = (user.user_metadata?.user_name ?? user.email ?? '') + ' 계정';
    account.hidden = false;
    const isAdmin: boolean = await (await api('/rest/v1/rpc/beer_is_admin', { method: 'POST', body: '{}' })).json();
    if (!isAdmin) {
      status.textContent = '이 계정에는 시음 기록 관리 권한이 없어요.';
      return;
    }
    tastings = await (await api('/rest/v1/beer_tastings?select=*&order=created_at.desc')).json();
    render();
  } catch (error) {
    status.textContent = (error as Error).message;
  }
}
