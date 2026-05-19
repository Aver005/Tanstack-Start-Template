# CLAUDE.md

Инструкции для Claude Code и других AI-агентов, работающих с этим репозиторием.
Этот файл подгружается автоматически в начале сессии — держим его коротким и
фактическим, чтобы не есть контекст без пользы.

## Контекст проекта

Это шаблонный стартер на TanStack Start, развёрнутый из готового template.
Бизнес-логики здесь нет — есть инфраструктура: auth (email + OIDC SSO), тёмная
тема, FSD-структура, миграции Drizzle, линтер, форматтер, pre-commit хуки.
Подменяемые значения (имя, brand-hue, OG) настраиваются через `bun run setup`.

## Стек

- **TanStack Start** (SSR React 19) + **TanStack Router** (file-based) + **TanStack Query** v5
- **Drizzle ORM** + Neon Postgres, миграции через `drizzle-kit`
- **Tailwind CSS v4** через `@tailwindcss/vite`, токены в **OKLCH**
- **Zod** для серверной валидации
- **Bun** — рантайм и пакет-менеджер
- **Vitest** для тестов

## Правила сотрудничества (обязательные)

1. **Bun, не npm.** Всегда `bun run <script>` и `bunx <bin>`. Никаких
   `npm` / `npx` / `pnpm` / `yarn`.
2. **Русский язык.** Весь диалог с пользователем, все комментарии в коде, тексты
   UI — на русском. Английский допустим только в идентификаторах и техтерминах.
3. **Никаких костылей.** Фиксить корневую причину, не обходить симптом локальной
   заплаткой. Если есть каноничный механизм фреймворка — использовать его
   (примеры ниже).
4. **`bun run check` и `bun run lint` должны быть чисты** перед сдачей итерации
   — без warning'ов на unused или подобных. Pre-commit хук
   ([.husky/pre-commit](.husky/pre-commit)) сам гоняет
   `check + lint + imports:check + format:check` и блокирует коммит при ошибках.
5. **Импорты через алиас `@/...`** (не относительные `../../...`). Конвертер:
   `bun run imports:fix` переписывает все вверх-поднимающиеся `..` на `@/...`;
   `bun run imports:check` — проверка для CI/pre-commit.
6. **FSD: импорт только сверху вниз.** Слои
   `app → routes → widgets → features → entities → shared`. Импортировать можно
   только из слоёв ниже своего; cross-import между слайсами одного слоя
   запрещён. Слайсы (`entities/<X>`, `features/<X>`, `widgets/<X>`) имеют
   публичный API через `index.ts` — потребители ходят через корень слайса
   (`@/entities/user`), а не deep-import во внутренности. Правило направления
   слоёв включено в [eslint.config.js](eslint.config.js) через
   `import/no-restricted-paths` с tsconfig-резолвером.
7. **Форматирование — собственный скрипт `bun run format`** (не Prettier
   напрямую). Стиль: 4 пробела, LF, single quotes, без точек с запятой,
   trailing-comma all, **Allman-style фигурные скобки** (открывающая `{` на
   новой строке для function/class/if/else/for/while/switch/try/catch/finally/
   do/arrow-with-block). Object/array literals и type literals остаются в K&R —
   это правильно. Сам скрипт ([scripts/format.ts](scripts/format.ts)) делает
   Prettier baseline + AST-постпроцессор через TypeScript Compiler API.

## Скрипты

```bash
bun run setup          # одноразовая первичная настройка (имя, brand-h, .env, git)
bun run dev            # vite dev, порт 3044
bun run build          # production-сборка
bun run check          # tsc -b (типы)
bun run test           # vitest run

bun run db:generate    # сгенерировать новую миграцию из схемы
bun run db:migrate     # применить миграции
bun run db:seed        # применить db/init.sql ПОСЛЕ migrate
bun run db:setup       # migrate + seed одной командой
bun run db:studio      # drizzle-kit studio
bun run create-admin   # scripts/create-admin.ts - создать первого админа
bun run routes:gen     # перегенерировать routeTree.gen.ts
```

## DDL и сидинг

- **DDL — только через Drizzle.** `bunx drizzle-kit generate` создаёт миграцию
  из изменений схемы.
- `db/init.sql` = **seed-only**, применяется через `db:seed` строго **после**
  migrate.
- Опция seed в neon-плагине удалена — не возвращать.

## Каноничные механизмы (важно)

### Server-only код в файлах, импортируемых клиентом

Файлы `*-fns.ts` в слайсах `entities/<X>/api/`, `features/<X>/api/` и
`shared/auth/server-fns.ts` импортируются роутами клиента. Tanstack Start
vite-плагин подменяет тела `.handler(...)` на client RPC-стаб, но **module-level**
код, ссылающийся на `db`/drizzle, в клиентский бандл уезжает → ошибка
`Buffer is not defined`.

**Решение:** оборачивать топ-левел helper-ы в `createServerOnlyFn`:

```ts
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'

const buildQuery = createServerOnlyFn(() => db.select(...).from(...))

export const myFn = createServerFn({ method: 'GET' })
    .middleware([authMiddleware])
    .handler(async () =>
    {
        const rows = await buildQuery()
        return rows
    })
```

На клиенте плагин превращает тело в throw-stub — `db` исчезает. Требование:
`createServerOnlyFn(...)` должен быть **init-выражением top-level `const`**.

### Модалки — только через портал

`.island-shell` имеет `backdrop-filter: blur(...)` → создаёт собственный
stacking context → любой `position: fixed` внутри теряет «вьюпортность».
Использовать [src/shared/ui/modal.tsx](src/shared/ui/modal.tsx) — он рендерит
через `createPortal(document.body)`, SSR-safe, Esc, lock-scroll, click-outside.

### Палитра — OKLCH вокруг `--brand-h`

Вся палитра в [src/styles.css](src/styles.css) построена вокруг базового
`oklch(0.5366 0.2574 var(--brand-h))`. Чтобы перекрасить весь проект — поменять
`--brand-h` в `:root` и `.dark`. Хардкод hex в стилях не использовать;
единственное исключение — `<input type="color">` (он принимает только hex).

Hover-вариант primary — `var(--primary-hover)`, не подбирать вручную. Декорации
`body::before/::after` — через `--decor-*` переменные, переключаются вместе с темой.

### Тёмная тема

Provider в [src/app/providers/theme-provider.tsx](src/app/providers/theme-provider.tsx),
toggle в [src/shared/ui/theme-toggle.tsx](src/shared/ui/theme-toggle.tsx).
Anti-FOUC inline-скрипт (`ANTI_FOUC_SCRIPT` в `src/shared/lib/theme.ts`) встроен
в `<head>` через `dangerouslySetInnerHTML` в `__root.tsx` — выполняется до
первого пейнта, ставит `dark` класс на `<html>`. Поэтому на `<html>` стоит
`suppressHydrationWarning`.

### Пагинация + поиск

[src/shared/lib/pagination.ts](src/shared/lib/pagination.ts) —
`DEFAULT_PAGE_SIZE = 20`, `paginationSchema` уже включает опциональный `search`.
Серверные fn применяют `ilike` при наличии search. Клиент использует
`useInfiniteQuery` + `nextPageOffset` +
[LoadMoreFooter](src/shared/ui/load-more-footer.tsx).

### Комбобокс с поиском

[MultiSelectCombobox](src/shared/ui/multi-select-combobox.tsx) — paginated + +10
на скролл. Проп `singleSelect` переводит в режим одиночного выбора (повторный
клик снимает, новый — заменяет и закрывает).

### SSO через OIDC

Провайдеры (Keycloak / Google / Yandex / любой OIDC) редактируются админом на
`/admin/oidc-providers` — таблица `oidc_providers` в БД.

Flow (через [openid-client](https://github.com/panva/openid-client)):

1. На `/login` показываются включённые провайдеры из
   [entities/oidc-provider](src/entities/oidc-provider/) (без секретов).
2. Клик → `GET /api/auth/oidc/login/<slug>`
   ([login.$providerId.ts](src/routes/api/auth/oidc/login.$providerId.ts)) →
   PKCE+state+nonce в HMAC-cookie
   ([state-cookie.ts](src/features/sso-auth/lib/state-cookie.ts)) → redirect на IdP.
3. IdP → `GET /api/auth/oidc/callback/<slug>`
   ([callback.$providerId.ts](src/routes/api/auth/oidc/callback.$providerId.ts)) →
   `authorizationCodeGrant` верифицирует id_token →
   `linkOrCreateUserByOidcClaims` ([user-link.ts](src/features/sso-auth/lib/user-link.ts))
   ищет по `(oidc_provider_id, oidc_subject)` или по email, авто-создаёт новых
   как `user` без пароля → ставит сессионный cookie → редирект на returnTo.

ENV для SSO:

- `APP_AUTH_SECRET` — HMAC для state-cookie. Сгенерить: `openssl rand -hex 32`.
  В dev есть fallback с console.warn.
- `APP_PUBLIC_URL` — публичный origin (`https://app.example.com`). Используется
  для построения redirect_uri. В dev fallback `http://localhost:3044`.

`redirect_uri` в настройках IdP: `<APP_PUBLIC_URL>/api/auth/oidc/callback/<slug>`.
Менять `slug` после регистрации в IdP нельзя — URL сломается.

### shadcn-компоненты

Атомарные shadcn-ui компоненты лежат в [src/shared/ui/](src/shared/ui/).
Алиасы в [components.json](components.json) настроены так, чтобы
`bunx shadcn add <name>` клал новые компоненты сразу в `src/shared/ui/`.

## Структура папок (FSD)

Проект организован по [Feature-Sliced Design](https://fsd.how) v2.1. Слои
сверху вниз: `app → routes → widgets → features → entities → shared`. Импорт
только из слоя ниже своего; cross-import между слайсами одного слоя запрещён.

```
src/
  app/                         инициализация приложения
  routes/                      file-based routing TanStack Router (= pages в FSD)
  widgets/                     крупные композитные блоки UI
    app-shell/                 хедер + сайдбар
  features/                    переиспользуемые user-actions / интерактивные фичи
    profile-edit               редактирование своего профиля
    sso-auth                   OIDC хелперы
  entities/                    бизнес-домены (CRUD + типы + локальный store)
    user                       пользователи (CRUD)
    oidc-provider              SSO-провайдеры
  shared/                      инфраструктура без бизнес-логики (сегменты)
    ui/                        shadcn-атомики
    lib/                       dates, pagination, format-name, theme, ...
    auth/                      cookie, middleware, password, session, token
    db/                        Drizzle client + schema/

drizzle/                       сгенерированные миграции
db/init.sql                    системный seed (пустой)
```

**Правила публичного API:** каждый слайс в `widgets/`, `features/`, `entities/`
имеет `index.ts`, который реэкспортирует наружное API. Потребители импортируют
через корень слайса (`@/entities/user`, `@/features/profile-edit`), а не во
внутренности (`@/entities/user/api/server-fns`). `shared/` организован
сегментами без слайсов — deep-импорты внутри `shared/` допустимы.

## Что НЕ делать

- Module-level helper-ы с `db` без `createServerOnlyFn` — drizzle утечёт в клиент.
- Локальные `fixed inset-0 z-50` для модалок — не размывают фон. Использовать `<Modal>`.
- `hover:bg-[#xxx]` или другие hex в Tailwind utility-классах — использовать
  `bg-(--primary-hover)` и т.п.
- `color-mix(in oklab, var(--sand) X%, white)` в dark-теме — даёт светлое пятно сверху.
- Менять `bun` на `npm`/`npx`/`pnpm` — bun зафиксирован как стандарт проекта.
- Писать комментарии и сообщения коммитов на английском — проект русскоязычный.
