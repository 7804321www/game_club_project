// Мінімальний конструктор DOM. Усі рядки вставляються як текстові вузли
// (textContent), тому дані користувачів не можуть містити виконуваної розмітки.

const SVG_NS = 'http://www.w3.org/2000/svg';

const ICONS = {
  pin: 'M12 21s-7-5.2-7-11a7 7 0 1 1 14 0c0 5.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  calendar: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  users: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M14 14.2c.7-.2 1.4-.2 2-.2 3 0 5.5 2 5.5 5',
  plus: 'M12 5v14M5 12h14',
};

/** Створює SVG-іконку (декоративну, сховану від скрінрідерів). */
export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name] || '');
  svg.appendChild(path);
  return svg;
}

function appendChildren(el, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) appendChildren(el, child);
    else if (child instanceof Node) el.appendChild(child);
    else el.appendChild(document.createTextNode(String(child)));
  }
}

/**
 * h('div', { class: 'card', onClick: fn }, 'текст', h('span', {}, '…'))
 * Підтримує: class, text, on<Подія>, value (виставляється після дітей — потрібно для select),
 * булеві властивості (checked, disabled, selected) та звичайні атрибути.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  let value;
  for (const [key, val] of Object.entries(props || {})) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'class') el.className = val;
    else if (key === 'text') el.textContent = val;
    else if (key === 'value') value = val;
    else if (key.startsWith('on') && typeof val === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (['checked', 'disabled', 'selected', 'required', 'multiple'].includes(key)) {
      el[key] = Boolean(val);
    } else if (val === true) el.setAttribute(key, '');
    else el.setAttribute(key, val);
  }
  appendChildren(el, children);
  if (value !== undefined) el.value = value;
  return el;
}
