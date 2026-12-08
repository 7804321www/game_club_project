# Гра Поруч — вебсервіс для організації зустрічей гравців у настільні ігри

Курсова робота з вебпрограмування. Стек: Node.js + Express + PostgreSQL, клієнт — SPA на чистому JavaScript (ES-модулі).

## Можливості
- реєстрація та вхід (JWT, паролі хешуються bcrypt);
- каталог ігор, створення / редагування / видалення зустрічей (лише організатор);
- запис на зустріч і вихід із неї, контроль вільних місць (без «перебронювання» навіть при одночасних запитах);
- фільтри: пошук, гра, місто, дати, «є вільні місця», минулі; пагінація; розділ «Мої зустрічі».

## Запуск (Windows)
1. Встановіть [Node.js LTS](https://nodejs.org) та [PostgreSQL](https://www.postgresql.org/download/).
2. Створіть базу (у psql або pgAdmin): `CREATE DATABASE boardgame_meet ENCODING 'UTF8';`
3. Скопіюйте `.env.example` у `.env` і впишіть свій пароль PostgreSQL у `DATABASE_URL`, а також довільний довгий `JWT_SECRET`.
4. У папці проєкту:
   ```
   npm install
   npm run db:init     # таблиці + 14 ігор
   npm run db:demo     # (необовʼязково) демо-користувачі та зустрічі
   npm start
   ```
5. Відкрийте http://localhost:3000. Демо-вхід: `olena@demo.local` / `demo12345`.

## Перевірка
- `npm test` — модульні тести валідації та побудови запитів;
- `npm run smoke` — наскрізна перевірка API на запущеному сервері (створює користувачів `smoke_*`; прибрати: `DELETE FROM users WHERE username LIKE 'smoke\_%';`).

## Структура
```
db/        schema.sql, seed.sql
src/       server.js, app.js, routes/, middleware/, services/, validators.js
public/    index.html, css/, js/ (api, ui, views/)
scripts/   db-init, seed-demo, smoke
test/      node:test
```

## API
| Метод і шлях | Опис |
|---|---|
| POST /api/auth/register, /api/auth/login | реєстрація, вхід → `{token, user}` |
| GET /api/auth/me | поточний користувач |
| GET /api/games, /api/games/:id | каталог ігор |
| GET /api/events | список (`q, game_id, city, from, to, has_spots, past, page, limit`) |
| GET /api/events/:id | деталі з учасниками |
| POST /api/events | створити (потрібен токен) |
| PATCH /api/events/:id, DELETE /api/events/:id | змінити / видалити (організатор) |
| POST /api/events/:id/join, DELETE /api/events/:id/join | запис / вихід |
| GET /api/me/events | мої зустрічі |

## Безпека
Параметризовані SQL-запити, валідація вхідних даних, bcrypt, JWT, CSP-заголовки, клієнт без `innerHTML` (захист від XSS), обмеження частоти спроб входу й реєстрації (30 за 15 хвилин з однієї IP-адреси, відповідь 429).

## Відомі обмеження
Лічильники обмеження частоти зберігаються в пам'яті процесу (для кількох екземплярів сервера потрібне спільне сховище). Немає відновлення пароля та підтвердження email.
