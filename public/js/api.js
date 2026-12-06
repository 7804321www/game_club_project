// Клієнт REST API та збереження сесії (JWT) у localStorage.

const STORAGE_KEY = 'bgm.session';

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch {
    return null;
  }
}

let session = loadSession();

export const getSession = () => session;

/** Зберігає або (з null) очищає сесію й сповіщає застосунок. */
export function setSession(next) {
  session = next;
  try {
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // сховище недоступне (приватний режим) — сесія житиме до перезавантаження
  }
  window.dispatchEvent(new Event('session-changed'));
}

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request(method, path, body) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session && session.token) headers.Authorization = `Bearer ${session.token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Немає зв’язку із сервером. Перевірте, що сервер запущено.');
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    // відповідь без JSON
  }

  if (!res.ok) {
    if (res.status === 401 && session) setSession(null); // токен прострочено
    throw new ApiError(res.status, (data && data.error) || 'Помилка запиту', data && data.details);
  }
  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
  del: (path) => request('DELETE', path),
};

/** Будує рядок запиту, пропускаючи порожні значення; true → «1». */
export function qs(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === '' || value === null || value === undefined || value === false) continue;
    search.set(key, value === true ? '1' : String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
