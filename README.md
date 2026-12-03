# SmartTravel

Вебзастосунок бронювання туристичних послуг. Flask + psycopg 3 + PostgreSQL, інтерфейс HTML/Bootstrap 5/JS.

## Запуск

```bash
cp .env.example .env
docker compose up -d --build
```

Відкрити **http://localhost:5000**.

`.env`:

```env
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=smarttravel
SECRET_KEY=xxx
```

Контейнери: `smarttravel-db-1`, `smarttravel-app-1`. 

## Демо-акаунти

| Логін       | Пароль        | Роль          |
| `admin`     | `adminpass`   | Адміністратор |
| `manager`   | `managerpass` | Менеджер      |
| `customer1` | `pass12345`   | Клієнт        |
| `customer2` | `pass12345`   | Клієнт        |

Клієнт може реєструватися в UI. Клієнт створює бронювання тільки на себе.

## Дані

На порожньому томі автоматично застосовуються `db/init.sql` і `db/seed.sql`. Сід дає демо-дані й орієнтовні ціни 2026 року в гривнях.

Сід повторно, без дублів:

```bash
docker compose exec db psql -U postgres -d smarttravel -f /docker-entrypoint-initdb.d/02-seed.sql
```

## Зупинка / очищення

```bash
docker compose down
```

Зупиняє контейнери, дані лишаються.

```bash
docker compose down -v
docker compose up -d --build
```

Видаляє том `smarttravel_pgdata`, база буде створена заново. Дані зникають.

## Структура

- `app.py`, `auth.py`
- `routes/`
- `db/init.sql`, `db/seed.sql`, `db/db.py`
- `static/`
- `tools/make_hash.py`
- `Dockerfile`, `docker-compose.yml`, `.env.example`
