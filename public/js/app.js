// Точка входу: маршрутизатор (hash), навігація та відображення екранів.
import { h } from './dom.js';
import { ApiError, getSession, setSession } from './api.js';
import { go, stateBox } from './ui.js';
import { eventsView, myEventsView, eventView } from './views/events.js';
import { gamesView } from './views/games.js';
import { eventFormView, loginView, registerView } from './views/forms.js';

const routes = [
  { pattern: /^\/$/, view: eventsView },
  { pattern: /^\/event\/(\d+)$/, keys: ['id'], view: eventView },
  { pattern: /^\/event\/(\d+)\/edit$/, keys: ['id'], view: eventFormView, auth: true },
  { pattern: /^\/new$/, view: eventFormView, auth: true },
  { pattern: /^\/my$/, view: myEventsView, auth: true },
  { pattern: /^\/games$/, view: gamesView },
  { pattern: /^\/login$/, view: loginView },
  { pattern: /^\/register$/, view: registerView },
];

const viewEl = document.getElementById('view');
const navEl = document.getElementById('nav');
let renderId = 0;

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, search = ''] = raw.split('?');
  return { path: path.replace(/(.)\/$/, '$1'), query: new URLSearchParams(search), raw };
}

function renderNav(path) {
  const session = getSession();
  const link = (href, label, active) =>
    h('a', { href, class: 'nav-link', 'aria-current': active ? 'page' : null }, label);

  const items = [link('#/', 'Зустрічі', path === '/' || path.startsWith('/event')), link('#/games', 'Ігри', path === '/games')];
  if (session) {
    items.push(link('#/my', 'Мої зустрічі', path === '/my'));
    items.push(h('a', { href: '#/new', class: 'btn btn-primary btn-sm' }, 'Нова зустріч'));
    const logout = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' }, 'Вийти');
    logout.addEventListener('click', () => {
      setSession(null);
      go('/');
    });
    items.push(h('span', { class: 'nav-user' }, session.user.username), logout);
  } else {
    items.push(link('#/login', 'Увійти', path === '/login'), h('a', { href: '#/register', class: 'btn btn-primary btn-sm' }, 'Реєстрація'));
  }
  navEl.replaceChildren(...items);
}

async function render() {
  const id = ++renderId;
  const { path, query, raw } = parseHash();
  renderNav(path);

  let route = null;
  let params = {};
  for (const r of routes) {
    const m = r.pattern.exec(path);
    if (m) {
      route = r;
      (r.keys || []).forEach((k, i) => (params[k] = m[i + 1]));
      break;
    }
  }

  if (!route) {
    viewEl.replaceChildren(stateBox('Сторінку не знайдено', 'Перевірте адресу або поверніться на головну.', h('a', { class: 'btn btn-primary', href: '#/' }, 'На головну')));
    return;
  }
  if (route.auth && !getSession()) {
    go(`/login?next=${encodeURIComponent(raw)}`);
    return;
  }

  viewEl.replaceChildren(h('p', { class: 'loading' }, 'Завантаження…'));
  let node;
  try {
    node = await route.view({ params, query });
  } catch (err) {
    if (id !== renderId) return;
    if (err instanceof ApiError && err.status === 401 && getSession()) {
      setSession(null);
      go(`/login?next=${encodeURIComponent(raw)}`);
      return;
    }
    const notFound = err instanceof ApiError && err.status === 404;
    node = stateBox(
      notFound ? 'Не знайдено' : 'Не вдалося завантажити',
      err.message || 'Невідома помилка',
      h('a', { class: 'btn btn-primary', href: '#/' }, 'На головну')
    );
  }
  if (id !== renderId) return; // користувач уже перейшов на інший екран
  viewEl.replaceChildren(node);
  window.scrollTo(0, 0);
  viewEl.focus({ preventScroll: true });
}

window.addEventListener('hashchange', render);
window.addEventListener('session-changed', () => renderNav(parseHash().path));
render();
