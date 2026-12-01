# FinProject — фінансовий аналіз та оцінювання ефективності бізнес-проєктів

Вебзастосунок для обліку доходів і витрат бізнес-проєктів, розрахунку фінансових результатів
та оцінювання ефективності інвестицій (NPV, IRR, PI, DPP, ROI), з графіками та експортом звітів у PDF/XLSX.

## Стек

| Рівень | Технології |
|---|---|
| Інтерфейс | React 19 (Server + Client Components), Tailwind CSS 4, Recharts |
| Сервер | Vite 8 + `@vitejs/plugin-rsc` (Server Functions), Zod 4 |
| Дані | Prisma ORM 7 + PostgreSQL 18 |
| Звіти | pdfmake (PDF, шрифт Roboto з кирилицею), exceljs (XLSX) |
| Інтеграції | API НБУ, SMTP (nodemailer), Google OAuth (опційно) |

## Швидкий старт

```bash
npm install                 # також генерує Prisma Client
cp .env.example .env        # за потреби змініть параметри
docker compose up -d        # PostgreSQL на localhost:5432
npx prisma migrate deploy   # створення таблиць
npm run db:seed             # категорії, демо-користувачі та проєкти
npm run dev                 # http://localhost:5173
```

Production: `npm run build && npm run preview`.

### Демо-облікові записи (з `prisma/seed.ts`)

| Роль | Email | Пароль |
|---|---|---|
| Користувач | demo@finproject.local | Demo12345 |
| Аналітик | analyst@finproject.local | Analyst12345 |
| Адміністратор | admin@finproject.local | Admin12345 |

Якщо `SMTP_HOST` не задано, листи (підтвердження email, скидання пароля, запрошення) виводяться в консоль сервера.

## Ролі (RBAC)

Права перевіряються **лише на сервері**: у таблиці маршрутів (`src/routes.tsx`) і повторно в кожній Server Function
(`requireUser`, `requireProjectAccess`).

| Роль | Можливості |
|---|---|
| Гість | Реєстрація, вхід, відновлення пароля |
| Користувач | Власні проєкти, операції, аналітика, звіти, надання доступу аналітикам |
| Аналітик | Лише перегляд проєктів, до яких надано доступ (+ експорт звітів) |
| Адміністратор | Облікові записи, категорії, журнал аудиту; **без доступу до фінансових даних** |

## Фінансовий модуль (`src/lib/finance.ts`)

Операції групуються за періодами (місяць / квартал / рік) від дати старту проєкту.
Чистий потік періоду: `CF_t = доходи − витрати − інвестиції`. Річна ставка дисконтування переводиться
у ставку періоду: `r = (1 + R)^(1/n) − 1`.

| Показник | Формула |
|---|---|
| Прибуток | доходи − витрати |
| Рентабельність | прибуток / доходи (продажів), прибуток / витрати (витрат) |
| **NPV** | Σ CF_t / (1 + r)^t |
| **IRR** | r, за якої NPV = 0 (метод Ньютона + бісекція), у % річних |
| **PI** | PV(доходи − витрати) / PV(інвестиції) |
| **DPP** | момент, коли накопичений дисконтований потік ≥ 0 (з інтерполяцією) |
| **ROI** | (прибуток − інвестиції) / інвестиції × 100 % |

Тести: `npm test`.

## Архітектура

```
Браузер (React, лише відображення)
   │  RSC-потік / виклики Server Functions (POST, перевірка Origin)
   ▼
Сервер (Vite RSC)
   ├─ src/framework/entry.rsc.tsx   — обробка запитів, контекст сесії, маршрутизація
   ├─ src/actions/*                 — Server Functions ('use server') + Zod-валідація
   ├─ src/server/auth.ts, access.ts — сесії, ролі, доступ до проєктів
   ├─ src/server/analytics.ts       — завантаження даних + фінансовий модуль
   ├─ src/server/reports.ts         — PDF / XLSX
   ├─ src/server/nbu.ts, mail.ts, google.ts — зовнішні сервіси
   └─ src/server/audit.ts           — журнал аудиту
   ▼
PostgreSQL (Prisma ORM)
```

Безпека: паролі — scrypt; у БД зберігаються лише SHA-256 хеші токенів сесій, підтвердження email і скидання пароля;
cookie `HttpOnly` + `SameSite=Lax` (+ `Secure` у production); перевірка `Origin` для POST; обмеження спроб входу;
захист від open redirect; усі вхідні дані валідуються Zod.

## Зовнішні сервіси

- **API НБУ** — курси валют на дату операції (перерахунок у валюту проєкту) та віджет курсів.
  Облікова ставка НБУ підставляється як рекомендована ставка дисконтування; її endpoint задається
  `NBU_DISCOUNT_RATE_URL`, а якщо він недоступний — використовується `NBU_DEFAULT_DISCOUNT_RATE`.
- **Пошта** — SMTP-параметри в `.env`.
- **Google OAuth** — задайте `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, redirect URI: `${APP_URL}/auth/google/callback`.
