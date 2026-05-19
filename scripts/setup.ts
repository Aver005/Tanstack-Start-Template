/**
 * Скрипт первичной настройки шаблона.
 *
 *   bun run setup
 *
 * Что делает:
 *   1. Спрашивает имя проекта, slug (package.json name), описание, ключевые
 *      слова - подменяет в `package.json`, `src/shared/lib/seo.ts`,
 *      `src/widgets/app-shell/ui/app-shell.tsx`.
 *   2. Спрашивает базовый brand-hue (0..360, OKLCH H) - подменяет в
 *      `src/styles.css` (`--brand-h` в `:root` и `.dark`).
 *   3. Генерирует `.env`: DATABASE_URL (опц.), APP_AUTH_SECRET (рандомный hex),
 *      APP_PUBLIC_URL (с дефолтом).
 *   4. По желанию: удаляет `.git/`, инициализирует свежий репозиторий и делает
 *      первый коммит.
 *
 * Идемпотентность: повторный запуск перепишет все заданные значения. Скрипт
 * не падает, если значение уже было задано раньше - просто заменит. Сам файл
 * `scripts/setup.ts` можно удалить после первого успешного прогона.
 */

import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { stdin as input, stdout as output } from 'node:process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')

const rl = createInterface({ input, output })

async function ask(question: string, fallback?: string): Promise<string>
{
    const suffix = fallback ? ` [${fallback}]` : ''
    const raw = (await rl.question(`${question}${suffix}: `)).trim()
    return raw || fallback || ''
}

async function askBoolean(question: string, def: boolean): Promise<boolean>
{
    const hint = def ? 'Y/n' : 'y/N'
    const raw = (await rl.question(`${question} [${hint}]: `)).trim().toLowerCase()
    if (raw === '') return def
    return raw === 'y' || raw === 'yes' || raw === 'д' || raw === 'да'
}

function isValidSlug(slug: string): boolean
{
    return /^[a-z0-9][a-z0-9-_.]*$/.test(slug)
}

function toSlug(name: string): string
{
    return name
        .toLowerCase()
        .replace(/[^a-z0-9-_.]+/g, '-')
        .replace(/^-+|-+$/g, '')
        || 'app'
}

async function replaceInFile(
    path: string,
    edits: ReadonlyArray<{ from: RegExp | string; to: string }>,
): Promise<void>
{
    const full = resolve(repoRoot, path)
    if (!existsSync(full))
    {
        console.warn(`◦ ${path} не найден, пропускаю`)
        return
    }
    let text = await readFile(full, 'utf8')
    for (const e of edits)
    {
        if (typeof e.from === 'string')
        {
            text = text.split(e.from).join(e.to)
        }
        else
        {
            text = text.replace(e.from, e.to)
        }
    }
    await writeFile(full, text)
    console.log(`✓ ${path}`)
}

// ─── 1. Имя проекта, slug, описание ───────────────────────────────────────

console.log('\n━━━ Настройка шаблона ━━━\n')

const projectName = await ask(
    'Отображаемое имя проекта (для UI и og:site_name)',
    'My App',
)

const defaultSlug = toSlug(projectName)
let slug = await ask(
    'Slug для package.json (a-z, 0-9, -, _)',
    defaultSlug,
)
if (!isValidSlug(slug))
{
    console.warn(`Slug "${slug}" не подходит, использую "${defaultSlug}"`)
    slug = defaultSlug
}

const description = await ask(
    'Описание проекта (для meta description / og:description)',
    `${projectName} - описание приложения.`,
)

const keywordsRaw = await ask(
    'Ключевые слова через запятую (для meta keywords)',
    slug,
)
const keywordsArr = keywordsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

// ─── 2. Brand hue (OKLCH H) ───────────────────────────────────────────────

const hueRaw = await ask(
    'Базовый brand-hue OKLCH (0..360 - 0 красный, 120 зелёный, 240 синий, 300 фиолетовый)',
    '270.85',
)
const hueNum = Number.parseFloat(hueRaw)
const hue = Number.isFinite(hueNum) && hueNum >= 0 && hueNum < 360 ? hueNum : 270.85
if (hue !== hueNum)
{
    console.warn(`Hue "${hueRaw}" не подходит, использую ${hue}`)
}

// ─── 3. .env ──────────────────────────────────────────────────────────────

const envPath = resolve(repoRoot, '.env')
const envExisted = existsSync(envPath)
const writeEnv = await askBoolean(
    envExisted
        ? '.env уже существует, перезаписать?'
        : 'Сгенерировать .env?',
    !envExisted,
)

let databaseUrl = ''
let publicUrl = 'http://localhost:3044'
let authSecret = randomBytes(32).toString('hex')

if (writeEnv)
{
    databaseUrl = await ask(
        'DATABASE_URL (можно оставить пустым - Neon Launchpad сам подставит при первом `bun run dev`)',
        '',
    )
    publicUrl = await ask(
        'APP_PUBLIC_URL (публичный origin для построения OIDC redirect_uri)',
        'http://localhost:3044',
    )
    const reuse = await askBoolean(
        'Сгенерировать новый APP_AUTH_SECRET (HMAC, 32 байта hex)? Если ответите "нет" - впишите свой',
        true,
    )
    if (!reuse)
    {
        authSecret = await ask(
            'APP_AUTH_SECRET (минимум 32 символа)',
            authSecret,
        )
    }
}

// ─── 4. Git init ──────────────────────────────────────────────────────────

const gitExists = existsSync(resolve(repoRoot, '.git'))
const doGitInit = await askBoolean(
    gitExists
        ? 'В папке уже есть .git - удалить и инициализировать заново?'
        : 'Инициализировать новый git-репозиторий?',
    !gitExists,
)

rl.close()

// ─── Применение изменений ─────────────────────────────────────────────────

console.log('\n━━━ Применяю изменения ━━━\n')

// package.json: name
await replaceInFile('package.json', [
    { from: /"name":\s*"[^"]*"/, to: `"name": "${slug}"` },
])

// src/shared/lib/seo.ts
const kwLiteral = `[\n${keywordsArr
    .map((k) => `    '${k.replace(/'/g, "\\'")}',`)
    .join('\n')}\n]`
await replaceInFile('src/shared/lib/seo.ts', [
    {
        from: /export const SITE_NAME = '[^']*'/,
        to: `export const SITE_NAME = '${projectName.replace(/'/g, "\\'")}'`,
    },
    {
        from: /export const SITE_DESCRIPTION = '[^']*'/,
        to: `export const SITE_DESCRIPTION = '${description.replace(/'/g, "\\'")}'`,
    },
    {
        from: /export const SITE_KEYWORDS = \[[\s\S]*?\]\.join\(', '\)/,
        to: `export const SITE_KEYWORDS = ${kwLiteral}.join(', ')`,
    },
])

// src/widgets/app-shell/ui/app-shell.tsx: подменяем заглушку 'App'
await replaceInFile('src/widgets/app-shell/ui/app-shell.tsx', [
    {
        from: /<img src="\/logo192\.png" alt="App" className="size-8" \/>\s*App/,
        to: `<img src="/logo192.png" alt="${projectName.replace(/"/g, '\\"')}" className="size-8" />\n                ${projectName}`,
    },
])

// src/routes/login.tsx: подменяем island-kicker
await replaceInFile('src/routes/login.tsx', [
    {
        from: /<div className="island-kicker">App<\/div>/,
        to: `<div className="island-kicker">${projectName.replace(/</g, '&lt;')}</div>`,
    },
])

// src/styles.css: brand-h
await replaceInFile('src/styles.css', [
    {
        from: /--brand-h:\s*[\d.]+;/g,
        to: `--brand-h: ${hue};`,
    },
])

// .env
if (writeEnv)
{
    const envBody = `# Сгенерировано scripts/setup.ts ${new Date().toISOString()}
DATABASE_URL=${databaseUrl}
DATABASE_URL_POOLER=

APP_AUTH_SECRET=${authSecret}
APP_PUBLIC_URL=${publicUrl}
`
    await writeFile(envPath, envBody)
    console.log('✓ .env')
}

// Git
if (doGitInit)
{
    const gitDir = resolve(repoRoot, '.git')
    if (existsSync(gitDir))
    {
        await rm(gitDir, { recursive: true, force: true })
        console.log('✓ удалил старый .git')
    }
    const run = (args: ReadonlyArray<string>) =>
    {
        const r = spawnSync('git', args, { cwd: repoRoot, stdio: 'inherit' })
        if (r.status !== 0)
        {
            throw new Error(`git ${args.join(' ')} вышел с кодом ${r.status}`)
        }
    }
    run(['init', '-b', 'main'])
    run(['add', '.'])
    run([
        'commit',
        '-m',
        `chore: init ${projectName} из шаблона`,
        '--no-verify',
    ])
    console.log('✓ git репозиторий инициализирован')
}

console.log(`
━━━ Готово ━━━

Дальше:
  1. bun install
  2. bun run dev               (если DATABASE_URL пустой - Neon Launchpad заклеймит БД)
  3. bun run db:migrate        (накатить схему)
  4. bun run db:seed           (применить системные сиды из db/init.sql)
  5. bun run create-admin      (создать первого админа)
  6. Этот скрипт (scripts/setup.ts) можно удалить.
`)
