// Спільні елементи інтерфейсу: сповіщення, картки, поля форм.
import { h, icon } from './dom.js';
import { formatDateTime, relativeDay, plural, isPast } from './format.js';

/** Переходить на внутрішній маршрут (hash-маршрутизація). */
export const go = (path) => {
  location.hash = `#${path}`;
};

export function toast(message, kind = 'info') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = h('div', { class: `toast toast-${kind}` }, message);
  box.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

export const playersText = (n) => `${n} ${plural(n, ['гравець', 'гравці', 'гравців'])}`;

/** Смужка заповненості зустрічі. */
export function meter(count, max) {
  const fill = h('span', { class: 'meter-fill' });
  fill.style.width = `${Math.min(100, Math.round((count / max) * 100))}%`;
  return h('div', { class: 'meter', role: 'img', 'aria-label': `Зайнято ${count} з ${max} місць` }, fill);
}

export function statusBadge(ev) {
  const free = ev.max_players - ev.players_count;
  if (ev.is_organizer) return h('span', { class: 'badge badge-accent' }, 'Ви організатор');
  if (ev.is_joined) return h('span', { class: 'badge badge-ok' }, 'Ви записані');
  if (isPast(ev.starts_at)) return h('span', { class: 'badge badge-muted' }, 'Минула');
  if (free <= 0) return h('span', { class: 'badge badge-warn' }, 'Місць немає');
  return h('span', { class: 'badge' }, `Вільно: ${free}`);
}

export function eventCard(ev) {
  const day = relativeDay(ev.starts_at);
  return h(
    'article',
    { class: `card event-card${isPast(ev.starts_at) ? ' is-past' : ''}` },
    h('div', { class: 'card-top' }, h('span', { class: 'chip' }, ev.game_title), statusBadge(ev)),
    h('h3', { class: 'card-title' }, h('a', { class: 'stretched', href: `#/event/${ev.id}` }, ev.title)),
    h(
      'ul',
      { class: 'meta' },
      h('li', {}, icon('calendar'), h('span', {}, day ? `${day}, ` : '', formatDateTime(ev.starts_at))),
      h('li', {}, icon('pin'), h('span', {}, `${ev.city}, ${ev.location}`)),
      h('li', {}, icon('users'), h('span', {}, `Організатор: ${ev.organizer_name}`))
    ),
    h(
      'div',
      { class: 'card-foot' },
      meter(ev.players_count, ev.max_players),
      h('span', { class: 'count' }, `${ev.players_count} / ${ev.max_players}`)
    )
  );
}

export function stateBox(title, text, ...actions) {
  return h(
    'section',
    { class: 'state' },
    h('h2', {}, title),
    text ? h('p', {}, text) : null,
    actions.length ? h('div', { class: 'actions' }, actions) : null
  );
}

/** Підпис + елемент керування + місце для тексту помилки поля. */
export function field(label, name, control, hint) {
  return h(
    'div',
    { class: 'field' },
    h('label', { for: name }, label),
    control,
    hint ? h('p', { class: 'hint' }, hint) : null,
    h('p', { class: 'field-error', 'data-error-for': name, role: 'alert' })
  );
}

export function clearFieldErrors(form) {
  for (const el of form.querySelectorAll('[data-error-for]')) el.textContent = '';
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
}

export function showFieldErrors(form, details) {
  for (const [name, message] of Object.entries(details || {})) {
    const slot = form.querySelector(`[data-error-for="${CSS.escape(name)}"]`);
    if (slot) slot.textContent = message;
    const input = form.elements[name];
    if (input && input.setAttribute) input.setAttribute('aria-invalid', 'true');
  }
}

/** Обробляє відправку форми: блокує кнопку, показує помилки сервера. */
export function submitForm(form, button, action) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    button.disabled = true;
    try {
      await action(new FormData(form));
    } catch (err) {
      showFieldErrors(form, err.details);
      toast(err.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
}

export function pagination(page, total, limit, hrefFor) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return h(
    'nav',
    { class: 'pagination', 'aria-label': 'Сторінки' },
    page > 1 ? h('a', { class: 'btn btn-ghost', href: hrefFor(page - 1) }, '← Назад') : h('span', {}),
    h('span', { class: 'page-info' }, `Сторінка ${page} з ${pages}`),
    page < pages ? h('a', { class: 'btn btn-ghost', href: hrefFor(page + 1) }, 'Далі →') : h('span', {})
  );
}
