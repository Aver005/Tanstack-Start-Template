import { stdin as input, stdout as output } from 'node:process'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'

import { config } from 'dotenv'

config({ path: ['.env.local', '.env'] })

if (!process.env.DATABASE_URL)
{
    console.error(
        'DATABASE_URL не задан. Запустите `bun run dev` чтобы заклеймить Neon-БД, или задайте переменную вручную.',
    )
    process.exit(1)
}

const LOGIN_REGEX = /^[a-z0-9_-]{3,32}$/

const { values } = parseArgs({
    options: {
        email: { type: 'string' },
        login: { type: 'string' },
        password: { type: 'string' },
        name: { type: 'string' },
    },
})

const rl = createInterface({ input, output })

async function ask(q: string, fallback: string | undefined): Promise<string>
{
    if (fallback !== undefined) return fallback
    return (await rl.question(q)).trim()
}

const email = (await ask('Email: ', values.email)).toLowerCase()
const loginRaw = (
    await ask('Логин (опционально): ', values.login)
).toLowerCase()
const password = await ask('Пароль: ', values.password)
const fullName = await ask('ФИО (опционально): ', values.name)

rl.close()

if (!email || !password)
{
    console.error('Email и пароль обязательны.')
    process.exit(1)
}

const login = loginRaw || null
if (login !== null && !LOGIN_REGEX.test(login))
{
    console.error(
        `Логин "${login}" не подходит. Допустимо: a-z, 0-9, _, -, длина 3–32.`,
    )
    process.exit(1)
}

// Динамический импорт после dotenv-config: src/db/index.ts читает DATABASE_URL при импорте.
const { eq, or } = await import('drizzle-orm')
const { db } = await import('../src/shared/db/index.ts')
const { users } = await import('../src/shared/db/schema/users.ts')
const { hashPassword } = await import('../src/shared/auth/password.ts')

const existing = await db
    .select({ id: users.id, email: users.email, login: users.login })
    .from(users)
    .where(
        login
            ? or(eq(users.email, email), eq(users.login, login))
            : eq(users.email, email),
    )
    .limit(1)

const [collision] = existing
if (collision)
{
    console.error(
        collision.email === email
            ? `Пользователь с email ${email} уже существует.`
            : `Пользователь с логином ${login} уже существует.`,
    )
    process.exit(1)
}

const passwordHash = await hashPassword(password)

const [created] = await db
    .insert(users)
    .values({
        email,
        login,
        passwordHash,
        role: 'admin',
        fullName: fullName || null,
    })
    .returning({ id: users.id, email: users.email, login: users.login })

if (!created)
{
    console.error('Не удалось создать админа.')
    process.exit(1)
}

console.log(
    `✓ Админ создан: ${created.email}${created.login ? ` (@${created.login})` : ''} - ${created.id}`,
)
process.exit(0)
