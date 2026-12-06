// Форми: створення/редагування зустрічі, вхід і реєстрація.
import { h } from '../dom.js';
import { api, ApiError, getSession, setSession } from '../api.js';
import { toDmyHm, parseDmyHm } from '../format.js';
import { field, go, submitForm, toast } from '../ui.js';

/** Дозволяє повернення лише на внутрішній маршрут. */
const safeNext = (value) => (value && value.startsWith('/') && !value.startsWith('//') ? value : '/');

export async function eventFormView({ params, query }) {
  const editing = Boolean(params.id);
  const [games, existing] = await Promise.all([
    api.get('/games'),
    editing ? api.get(`/events/${params.id}`) : null,
  ]);
  if (editing && !existing.is_organizer) {
    throw new ApiError(403, 'Редагувати зустріч може лише організатор');
  }

  const user = getSession().user;
  const original = existing
    ? {
        title: existing.title,
        game_id: existing.game_id,
        city: existing.city,
        location: existing.location,
        max_players: existing.max_players,
        description: existing.description,
      }
    : null;
  const startsInitial = existing ? toDmyHm(existing.starts_at) : '';
  const v = original || {
    title: '',
    game_id: query.get('game') || '',
    city: user.city || '',
    location: '',
    max_players: 4,
    description: '',
  };

  const button = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, editing ? 'Зберегти зміни' : 'Створити зустріч');
  const form = h(
    'form',
    { class: 'form', novalidate: true },
    field('Назва зустрічі', 'title', h('input', { id: 'title', name: 'title', value: v.title, required: true, maxlength: '120', placeholder: 'Наприклад, Катан після пар' })),
    field(
      'Гра',
      'game_id',
      h(
        'select',
        { id: 'game_id', name: 'game_id', value: String(v.game_id), required: true },
        h('option', { value: '' }, 'Оберіть гру'),
        games.map((g) => h('option', { value: String(g.id) }, g.title))
      )
    ),
    h(
      'div',
      { class: 'form-row' },
      field('Місто', 'city', h('input', { id: 'city', name: 'city', value: v.city, required: true, maxlength: '60' })),
      field('Кількість гравців', 'max_players', h('input', { id: 'max_players', name: 'max_players', type: 'number', min: '2', max: '50', value: String(v.max_players), required: true }), 'Разом з вами, від 2 до 50')
    ),
    field('Місце проведення', 'location', h('input', { id: 'location', name: 'location', value: v.location, required: true, maxlength: '200', placeholder: 'Заклад і адреса' })),
    field('Дата й час початку', 'starts_at', h('input', { id: 'starts_at', name: 'starts_at', type: 'text', value: startsInitial, placeholder: 'дд.мм.рррр гг:хх', inputmode: 'numeric', maxlength: '16', autocomplete: 'off', required: true }), 'Наприклад, 15.12.2026 18:30'),
    field('Опис', 'description', h('textarea', { id: 'description', name: 'description', rows: '5', maxlength: '2000', placeholder: 'Правила, рівень гравців, що принести з собою…' }, v.description), 'Необовʼязково, до 2000 символів'),
    h('div', { class: 'form-actions' }, button, h('a', { class: 'btn btn-ghost', href: editing ? `#/event/${params.id}` : '#/' }, 'Скасувати'))
  );

  submitForm(form, button, async (fd) => {
    const startsRaw = fd.get('starts_at').trim();
    const values = {
      title: fd.get('title').trim(),
      game_id: Number(fd.get('game_id')),
      city: fd.get('city').trim(),
      location: fd.get('location').trim(),
      max_players: Number(fd.get('max_players')),
      description: fd.get('description').trim(),
    };
    const startsDate = parseDmyHm(startsRaw);
    if (!startsDate) {
      const message = 'Вкажіть дату й час у форматі дд.мм.рррр гг:хх';
      throw new ApiError(400, message, { starts_at: message });
    }
    const startsAt = startsDate.toISOString();

    if (!editing) {
      const created = await api.post('/events', { ...values, starts_at: startsAt });
      toast('Зустріч створено', 'success');
      go(`/event/${created.id}`);
      return;
    }

    // Під час редагування надсилаємо лише змінені поля.
    const changes = {};
    for (const key of Object.keys(values)) {
      if (String(values[key]) !== String(original[key])) changes[key] = values[key];
    }
    if (startsRaw !== startsInitial) changes.starts_at = startsAt;

    if (Object.keys(changes).length === 0) {
      toast('Змін немає', 'info');
      go(`/event/${params.id}`);
      return;
    }
    await api.patch(`/events/${params.id}`, changes);
    toast('Зміни збережено', 'success');
    go(`/event/${params.id}`);
  });

  return h('div', { class: 'narrow' }, h('h1', { class: 'page-title' }, editing ? 'Редагування зустрічі' : 'Нова зустріч'), form);
}

function authPage(title, subtitle, form, footer) {
  return h('div', { class: 'narrow' }, h('h1', { class: 'page-title' }, title), h('p', { class: 'lead' }, subtitle), form, footer);
}

export function loginView({ query }) {
  if (getSession()) {
    go('/');
    return h('div', {});
  }
  const next = safeNext(query.get('next'));
  const button = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Увійти');
  const form = h(
    'form',
    { class: 'form', novalidate: true },
    field('Email', 'email', h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', required: true })),
    field('Пароль', 'password', h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
    h('div', { class: 'form-actions' }, button)
  );
  submitForm(form, button, async (fd) => {
    const data = await api.post('/auth/login', { email: fd.get('email').trim(), password: fd.get('password') });
    setSession({ token: data.token, user: data.user });
    toast(`Вітаємо, ${data.user.username}!`, 'success');
    go(next);
  });
  return authPage(
    'Вхід',
    'Увійдіть, щоб створювати зустрічі та записуватись на них.',
    form,
    h('p', { class: 'form-footer' }, 'Немає акаунта? ', h('a', { href: '#/register' }, 'Зареєструватися'))
  );
}

export function registerView() {
  if (getSession()) {
    go('/');
    return h('div', {});
  }
  const button = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Створити акаунт');
  const form = h(
    'form',
    { class: 'form', novalidate: true },
    field('Логін', 'username', h('input', { id: 'username', name: 'username', autocomplete: 'username', required: true, maxlength: '30' }), '3–30 символів: літери, цифри, _ . -'),
    field('Email', 'email', h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', required: true })),
    field('Місто', 'city', h('input', { id: 'city', name: 'city', autocomplete: 'address-level2', maxlength: '60' }), 'Необовʼязково — підставлятиметься в нові зустрічі'),
    field('Пароль', 'password', h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'new-password', required: true }), 'Щонайменше 8 символів'),
    h('div', { class: 'form-actions' }, button)
  );
  submitForm(form, button, async (fd) => {
    const data = await api.post('/auth/register', {
      username: fd.get('username').trim(),
      email: fd.get('email').trim(),
      city: fd.get('city').trim(),
      password: fd.get('password'),
    });
    setSession({ token: data.token, user: data.user });
    toast(`Акаунт створено. Вітаємо, ${data.user.username}!`, 'success');
    go('/');
  });
  return authPage(
    'Реєстрація',
    'Це безкоштовно й займає хвилину.',
    form,
    h('p', { class: 'form-footer' }, 'Уже є акаунт? ', h('a', { href: '#/login' }, 'Увійти'))
  );
}
