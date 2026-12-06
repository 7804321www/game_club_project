// Каталог настільних ігор.
import { h, icon } from '../dom.js';
import { api, qs } from '../api.js';
import { plural } from '../format.js';
import { go, stateBox } from '../ui.js';

const playersRange = (g) =>
  g.min_players === g.max_players
    ? `${g.min_players} ${plural(g.min_players, ['гравець', 'гравці', 'гравців'])}`
    : `${g.min_players}–${g.max_players} гравців`;

export async function gamesView({ query }) {
  const q = query.get('q') || '';
  const games = await api.get(`/games${qs({ q })}`);

  const input = h('input', { type: 'search', name: 'q', value: q, placeholder: 'Назва гри', maxlength: '100' });
  const form = h(
    'form',
    { class: 'filters filters-inline', role: 'search' },
    h('label', { class: 'filter' }, h('span', {}, 'Пошук гри'), input),
    h('div', { class: 'filter-actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Знайти'))
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    go(`/games${qs({ q: input.value.trim() })}`);
  });

  const card = (g) =>
    h(
      'article',
      { class: 'card game-card' },
      h('h3', { class: 'card-title' }, g.title),
      h('p', { class: 'game-desc' }, g.description),
      h(
        'ul',
        { class: 'meta' },
        h('li', {}, icon('users'), h('span', {}, playersRange(g))),
        h('li', {}, icon('clock'), h('span', {}, `${g.duration_min} хв`))
      ),
      h(
        'div',
        { class: 'card-actions' },
        h('a', { class: 'btn btn-ghost', href: `#/${qs({ game_id: g.id })}` }, `Зустрічі: ${g.upcoming_events}`),
        h('a', { class: 'btn btn-primary', href: `#/new${qs({ game: g.id })}` }, 'Створити зустріч')
      )
    );

  return h(
    'div',
    {},
    h('h1', { class: 'page-title' }, 'Каталог ігор'),
    form,
    games.length ? h('div', { class: 'grid' }, games.map(card)) : stateBox('Гру не знайдено', 'Спробуйте іншу назву.')
  );
}
