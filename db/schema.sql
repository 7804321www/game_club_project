-- Схема БД вебсервісу «Настільні зустрічі».
-- Скрипт ідемпотентний: його можна запускати повторно.

BEGIN;

-- Нечутливе до регістру порівняння, що працює з кирилицею за будь-якої локалі БД.
-- Стандартні lower() та ILIKE у PostgreSQL з локаллю C не змінюють регістр кирилиці.
CREATE OR REPLACE FUNCTION fold_case(t text) RETURNS text AS $$
    SELECT lower(translate(t,
        'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯЁЫЭЪ',
        'абвгґдеєжзиіїйклмнопрстуфхцчшщьюяёыэъ'))
$$ LANGUAGE sql IMMUTABLE PARALLEL SAFE;

-- Користувачі. Email і логін унікальні без урахування регістру.
CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    username      VARCHAR(30)  NOT NULL,
    email         VARCHAR(255) NOT NULL,
    password_hash TEXT         NOT NULL,
    city          VARCHAR(60),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_uq ON users (fold_case(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_uq    ON users (fold_case(email));

-- Довідник настільних ігор.
CREATE TABLE IF NOT EXISTS games (
    id           SERIAL PRIMARY KEY,
    title        VARCHAR(100) NOT NULL UNIQUE,
    description  TEXT         NOT NULL DEFAULT '',
    min_players  SMALLINT     NOT NULL CHECK (min_players >= 1),
    max_players  SMALLINT     NOT NULL,
    duration_min SMALLINT     NOT NULL CHECK (duration_min > 0),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CHECK (max_players >= min_players)
);

-- Зустрічі (ігрові вечори).
CREATE TABLE IF NOT EXISTS events (
    id           SERIAL PRIMARY KEY,
    title        VARCHAR(120) NOT NULL,
    description  TEXT         NOT NULL DEFAULT '',
    game_id      INTEGER      NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
    organizer_id INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city         VARCHAR(60)  NOT NULL,
    location     VARCHAR(200) NOT NULL,
    starts_at    TIMESTAMPTZ  NOT NULL,
    max_players  SMALLINT     NOT NULL CHECK (max_players BETWEEN 2 AND 50),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_starts_at_idx ON events (starts_at);
CREATE INDEX IF NOT EXISTS events_city_idx      ON events (fold_case(city));
CREATE INDEX IF NOT EXISTS events_game_idx      ON events (game_id);
CREATE INDEX IF NOT EXISTS events_organizer_idx ON events (organizer_id);

-- Учасники зустрічей (зв'язок «багато до багатьох»).
CREATE TABLE IF NOT EXISTS event_participants (
    event_id  INTEGER     NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id   INTEGER     NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS event_participants_user_idx ON event_participants (user_id);

COMMIT;
