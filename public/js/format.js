// Форматування дат і відмінків українською.

const dateTime = new Intl.DateTimeFormat('uk-UA', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatDateTime = (iso) => dateTime.format(new Date(iso));

const pad = (n) => String(n).padStart(2, '0');

/** ISO → значення для <input type="datetime-local"> у місцевому часі. */
export function toLocalInput(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** '2026-12-07' → '07.12.2026' */
export function isoToDmy(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

const realDate = (y, mo, d, h = 0, mi = 0) => {
  const date = new Date(y, mo - 1, d, h, mi);
  const ok = date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d && date.getHours() === h && date.getMinutes() === mi;
  return ok ? date : null;
};

/** 'дд.мм.рррр' → 'рррр-мм-дд' або null, якщо дата неможлива. */
export function dmyToIso(text) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim());
  if (!m || !realDate(+m[3], +m[2], +m[1])) return null;
  return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
}

/** ISO → 'дд.мм.рррр гг:хх' у місцевому часі. */
export function toDmyHm(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 'дд.мм.рррр гг:хх' → Date або null. */
export function parseDmyHm(text) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})$/.exec(text.trim());
  return m ? realDate(+m[3], +m[2], +m[1], +m[4], +m[5]) : null;
}

/** «Сьогодні» / «Завтра» або порожній рядок. */
export function relativeDay(iso) {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(d) - startOf(now)) / 86400000);
  if (diff === 0) return 'Сьогодні';
  if (diff === 1) return 'Завтра';
  return '';
}

/** plural(5, ['гравець', 'гравці', 'гравців']) → «гравців» */
export function plural(n, [one, few, many]) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const isPast = (iso) => new Date(iso) <= new Date();
