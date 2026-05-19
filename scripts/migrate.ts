/**
 * Запускатель миграций - каноничный путь, привязан к `bun run db:migrate`
 * как локально, так и в CI/проде. Решает две проблемы базового
 * `drizzle-kit migrate`:
 *
 * 1. **Глухой stderr.** drizzle-kit на сбое говорит только «exited with code 1»;
 *    здесь печатается полный stack + текст SQL-ошибки от PG.
 *
 * 2. **`ALTER TYPE ... ADD VALUE` в той же транзакции, что и использование
 *    нового значения.** PG: «New enum values must be committed before they
 *    can be used.» Drizzle-orm-овский `migrate()` всегда оборачивает все
 *    pending миграции в один BEGIN…COMMIT - это архитектурное решение, а не
 *    окружение. Если миграция добавляет enum-значение и тут же его использует
 *    (например в `CREATE INDEX ... WHERE kind = 'seat'`) - падение в любой
 *    среде, включая прод. Здесь мы заранее, до старта drizzle-овской
 *    транзакции, выполняем все `ALTER TYPE ... ADD VALUE` из миграций
 *    отдельными auto-commit-запросами. IF NOT EXISTS делает их идемпотентными,
 *    поэтому повторные запуски (или прогон на уже накатанной БД) безопасны.
 *
 * Запуск: `bun run db:migrate`.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Pool } from 'pg'

import 'dotenv/config'

const url = process.env.DATABASE_URL
if (!url)
{
    console.error('DATABASE_URL не задан в окружении')
    process.exit(1)
}

const migrationsFolder = './drizzle'
const pool = new Pool({ connectionString: url })

const ALTER_TYPE_ADD_VALUE_RE =
    /ALTER\s+TYPE\s+[^;]*?ADD\s+VALUE\s+(?:IF\s+NOT\s+EXISTS\s+)?'[^']+'/gi

async function preCommitEnumValues(): Promise<void>
{
    const sqlFiles = readdirSync(migrationsFolder)
        .filter((f) => f.endsWith('.sql'))
        .sort()
    for (const file of sqlFiles)
    {
        const sql = readFileSync(join(migrationsFolder, file), 'utf-8')
        const matches = sql.match(ALTER_TYPE_ADD_VALUE_RE)
        if (!matches) continue
        for (const raw of matches)
        {
            const safe = /IF\s+NOT\s+EXISTS/i.test(raw)
                ? raw
                : raw.replace(/ADD\s+VALUE\s+/i, 'ADD VALUE IF NOT EXISTS ')
            console.log(`▸ pre-commit (${file}): ${safe}`)
            await pool.query(safe)
        }
    }
}

try
{
    await preCommitEnumValues()
    const db = drizzle(pool)
    await migrate(db, { migrationsFolder })
    console.log('✓ Миграции применены')
    process.exit(0)
}
catch (err)
{
    console.error('✗ Миграция упала:')
    console.error(err)
    process.exit(1)
}
