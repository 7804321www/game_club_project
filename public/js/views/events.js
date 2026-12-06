// Екрани зі списками зустрічей та деталями однієї зустрічі.
import { h, icon } from '../dom.js';
import { api, qs, getSession } from '../api.js';
import { formatDateTime, relativeDay, plural, isPast, isoToDmy, dmyToIso } from '../format.js';
import { eventCard, go, meter, pagination, playersText, stateBox, statusBadge, toast } from '../ui.js';

const PAGE_SIZE = 12;

const countText = (n) => `${n} ${plural(n, ['зустріч', 'зустрічі', 'зустрічей'])}`;

/** Головна: фільтри + сітка карток. Фільтри живуть в адресі, тож їх можна поширювати. */
export async function eventsView({ query }) {
  const f = {
    q: query.get('q') || '',
    game_id: query.get('game_id') || '',
    city: query.get('city') || '',
    from: query.get('from') || '',
    to: query.get('to') || '',
    has_spots: query.get('has_spots') === '1',
    past: query.get('past') === '1',
  };
  const page = Math.max(1, Number.parseInt(query.get('page'), 10) || 1);

  const [games, result] = await Promise.all([
    api.get('/games'),
    api.get(`/events${qs({ ...f, page: page > 1 ? page : '', limit: PAGE_SIZE })}`),
  ]);

  const filter = (label, control) => h('label', { class: 'filter' }, h('span', {}, label), control);

  const form = h(
    'form',
    { class: 'filters', role: 'search' },
    filter('Пошук', h('input', { type: 'search', name: 'q', value: f.q, placeholder: 'Назва зустрічі або гри', maxlength: '100' })),
    filter(
      'Гра',
      h(
        'select',
        { name: 'game_id', value: f.game_id },
        h('option', { value: '' }, 'Усі ігри'),
        games.map((g) => h('option', { value: String(g.id) }, g.title))
      )
    ),
    filter('Місто', h('input', { type: 'text', name: 'city', value: f.city, placeholder: 'Наприклад, Луцьк', maxlength: '60' })),
    filter('Від', h('input', { type: 'text', name: 'from', value: isoToDmy(f.from), placeholder: 'дд.мм.рррр', inputmode: 'numeric', maxlength: '10', autocomplete: 'off' })),
    filter('До', h('input', { type: 'text', name: 'to', value: isoToDmy(f.to), placeholder: 'дд.мм.рррр', inputmode: 'numeric', maxlength: '10', autocomplete: 'off' })),
    h(
      'div',
      { class: 'filter-checks' },
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'has_spots', checked: f.has_spots }), 'Є вільні місця'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'past', checked: f.past }), 'Минулі зустрічі')
    ),
    h(
      'div',
      { class: 'filter-actions' },
      h('button', { class: 'btn btn-primary', type: 'submit' }, 'Знайти'),
      h('a', { class: 'btn btn-ghost', href: '#/' }, 'Скинути')
    )
  );

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fd = new FormData(form);
    const dates = {};
    for (const key of ['from', 'to']) {
      const text = fd.get(key).trim();
      dates[key] = text ? dmyToIso(text) : '';
      if (dates[key] === null) {
        toast('Дата має бути у форматі дд.мм.рррр, наприклад 15.12.2026', 'error');
        return;
      }
    }
    go(
      `/${qs({
        q: fd.get('q').trim(),
        game_id: fd.get('game_id'),
        city: fd.get('city').trim(),
        from: dates.from,
        to: dates.to,
        has_spots: fd.has('has_spots'),
        past: fd.has('past'),
      })}`
    );
  });
  form.addEventListener('change', () => form.requestSubmit());

  const hrefFor = (p) => `#/${qs({ ...f, page: p > 1 ? p : '' })}`;

  const list = result.items.length
    ? h('div', { class: 'grid' }, result.items.map(eventCard))
    : stateBox(
        'Зустрічей не знайдено',
        'Спробуйте змінити фільтри — або запропонуйте власну зустріч.',
        h('a', { class: 'btn btn-primary', href: '#/new' }, 'Створити зустріч')
      );

  return h(
    'div',
    {},
    h(
      'section',
      { class: 'hero' },
      h('div', {},
        h('h1', {}, 'Знайдіть компанію для настільних ігор'),
        h('p', {}, 'Створюйте зустрічі, записуйтесь на чужі та збирайте гравців за вашою улюбленою грою.')
      ),
      h('a', { class: 'btn btn-primary btn-lg', href: '#/new' }, icon('plus'), 'Створити зустріч')
    ),
    form,
    h('p', { class: 'result-count' }, `Знайдено: ${countText(result.total)}`),
    list,
    pagination(page, result.total, result.limit, hrefFor)
  );
}

/** «Мої зустрічі»: де користувач організатор або учасник. */
export async function myEventsView({ query }) {
  const past = query.get('past') === '1';
  const page = Math.max(1, Number.parseInt(query.get('page'), 10) || 1);
  const result = await api.get(`/me/events${qs({ past, page: page > 1 ? page : '', limit: PAGE_SIZE })}`);

  const tab = (href, label, active) =>
    h('a', { class: 'tab', href, 'aria-current': active ? 'page' : null }, label);

  return h(
    'div',
    {},
    h('h1', { class: 'page-title' }, 'Мої зустрічі'),
    h('div', { class: 'tabs' }, tab('#/my', 'Майбутні', !past), tab('#/my?past=1', 'Минулі', past)),
    result.items.length
      ? h('div', { class: 'grid' }, result.items.map(eventCard))
      : stateBox(
          past ? 'Минулих зустрічей ще немає' : 'У вас немає запланованих зустрічей',
          past ? '' : 'Запишіться на чужу зустріч або створіть власну.',
          past ? null : h('a', { class: 'btn btn-primary', href: '#/' }, 'Переглянути зустрічі')
        ),
    pagination(page, result.total, result.limit, (p) => `#/my${qs({ past, page: p > 1 ? p : '' })}`)
  );
}

/** Деталі зустрічі з записом, виходом, редагуванням і видаленням. */
export async function eventView({ params }) {
  const root = h('div', { class: 'event-page' });

  const paint = (ev) => {
    const session = getSession();
    const me = session ? session.user.id : null;
    const past = isPast(ev.starts_at);
    const full = ev.players_count >= ev.max_players;
    const day = relativeDay(ev.starts_at);

    const act = (button, fn, okMessage) => async () => {
      button.disabled = true;
      try {
        const updated = await fn();
        if (updated) paint(updated);
        toast(okMessage, 'success');
      } catch (err) {
        toast(err.message, 'error');
        button.disabled = false;
      }
    };

    let actions;
    if (ev.is_organizer) {
      const del = h('button', { class: 'btn btn-danger', type: 'button' }, 'Видалити зустріч');
      del.addEventListener('click', () => {
        if (!window.confirm('Видалити зустріч? Усіх учасників буде знято із запису, дію не можна скасувати.')) return;
        act(del, async () => {
          await api.del(`/events/${ev.id}`);
          go('/');
          return null;
        }, 'Зустріч видалено')();
      });
      actions = [
        h('p', { class: 'aside-note' }, 'Ви організатор цієї зустрічі.'),
        h('a', { class: 'btn btn-primary', href: `#/event/${ev.id}/edit` }, 'Редагувати'),
        del,
      ];
    } else if (!session) {
      actions = [
        h('p', { class: 'aside-note' }, 'Увійдіть в акаунт, щоб записатись на зустріч.'),
        h('a', { class: 'btn btn-primary', href: `#/login?next=${encodeURIComponent(`/event/${ev.id}`)}` }, 'Увійти'),
      ];
    } else if (past) {
      actions = [h('p', { class: 'aside-note' }, 'Ця зустріч уже відбулась.')];
    } else if (ev.is_joined) {
      const leave = h('button', { class: 'btn btn-ghost', type: 'button' }, 'Скасувати участь');
      leave.addEventListener('click', act(leave, () => api.del(`/events/${ev.id}/join`), 'Ви вийшли із зустрічі'));
      actions = [h('p', { class: 'aside-note' }, 'Ви записані на цю зустріч.'), leave];
    } else if (full) {
      actions = [h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'Місць немає')];
    } else {
      const join = h('button', { class: 'btn btn-primary btn-lg', type: 'button' }, 'Записатись');
      join.addEventListener('click', act(join, () => api.post(`/events/${ev.id}/join`), 'Ви записані на зустріч'));
      actions = [join];
    }

    const info = (iconName, label, value) =>
      h('li', {}, icon(iconName), h('div', {}, h('span', { class: 'label' }, label), h('span', { class: 'value' }, value)));

    root.replaceChildren(
      h('a', { class: 'back', href: '#/' }, '← Усі зустрічі'),
      h(
        'div',
        { class: 'event-layout' },
        h(
          'article',
          { class: 'event-main' },
          h('div', { class: 'card-top' }, h('span', { class: 'chip' }, ev.game_title), statusBadge(ev)),
          h('h1', {}, ev.title),
          h(
            'ul',
            { class: 'info' },
            info('calendar', 'Коли', `${day ? `${day}, ` : ''}${formatDateTime(ev.starts_at)}`),
            info('pin', 'Де', `${ev.city}, ${ev.location}`),
            info('clock', 'Тривалість гри', `приблизно ${ev.duration_min} хв`),
            info('users', 'Організатор', ev.organizer_name)
          ),
          ev.description
            ? h('section', {}, h('h2', {}, 'Про зустріч'), h('p', { class: 'description' }, ev.description))
            : null,
          h(
            'section',
            {},
            h('h2', {}, `Учасники (${ev.participants.length})`),
            h(
              'ul',
              { class: 'people' },
              ev.participants.map((p) =>
                h(
                  'li',
                  {},
                  h('span', { class: 'avatar', 'aria-hidden': 'true' }, p.username.slice(0, 1).toUpperCase()),
                  h('span', { class: 'person-name' }, p.username),
                  p.id === ev.organizer_id ? h('span', { class: 'badge badge-accent' }, 'організатор') : null,
                  p.id === me ? h('span', { class: 'badge' }, 'це ви') : null
                )
              )
            )
          )
        ),
        h(
          'aside',
          { class: 'event-aside card' },
          h('h2', {}, 'Місця'),
          h('p', { class: 'seats' }, `${ev.players_count} з ${ev.max_players}`),
          meter(ev.players_count, ev.max_players),
          h('p', { class: 'aside-note' }, full ? 'Усі місця зайняті.' : `Ще можна додати: ${playersText(ev.max_players - ev.players_count)}.`),
          h('div', { class: 'aside-actions' }, actions)
        )
      )
    );
  };

  paint(await api.get(`/events/${params.id}`));
  return root;
}
