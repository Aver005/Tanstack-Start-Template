/**
 * Применяет системный сид (db/init.sql) поверх свежей БД.
 * Запускается строго ПОСЛЕ `bun run db:migrate` - сид рассчитывает на готовую
 * схему. DDL сидом писать нельзя - DDL только через drizzle-миграции.
 *
 * Если db/init.sql пуст или отсутствует - тихо завершаемся успехом.
 */
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'

import { config } from 'dotenv'
import { Client } from 'pg'

config({ path: ['.env.local', '.env'] })

if (!process.env.DATABASE_URL)
{
    console.error(
        'DATABASE_URL не задан. Запустите `bun run dev` чтобы заклеймить Neon-БД, или задайте переменную вручную.',
    )
    process.exit(1)
}

const seedPath = resolve(process.cwd(), 'db/init.sql')

let exists = true
try
{
    await stat(seedPath)
}
catch
{
    exists = false
}

if (!exists)
{
    console.log(`◦ Сид-файл ${seedPath} не найден - пропускаем.`)
    process.exit(0)
}

const sql = (await readFile(seedPath, 'utf8')).trim()
if (sql === '' || sql.replace(/--.*$/gm, '').trim() === '')
{
    console.log(`◦ Сид-файл ${seedPath} пустой - пропускаем.`)
    process.exit(0)
}

const client = new Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try
{
    await client.query(sql)
    console.log(`✓ Сид применён из ${seedPath}`)
}
catch (err)
{
    console.error('Сид упал:', err)
    process.exitCode = 1
}
finally
{
    await client.end()
}
