/**
 * Конвертер относительных импортов в алиас `@/*` → `./src/*`.
 *
 * Идемпотентный: повторный запуск ничего не ломает.
 * - Тронет: `from '../../foo.ts'`, `import '../../foo.css'`, `import('../../foo')`
 *   когда specifier резолвится внутрь `src/`.
 * - Не тронет: `./foo` (та же папка), `'@/foo'` (уже алиас), внешние пакеты,
 *   `routeTree.gen.ts` (автоген TanStack Router).
 *
 * Режимы:
 *   bun run imports:fix     - переписывает файлы, выводит сводку (exit 0).
 *   bun run imports:check   - ничего не пишет, в конце:
 *                             - exit 0 если всё чисто
 *                             - exit 1 если нашлись относительные импорты,
 *                               которые надо мигрировать (для CI / pre-commit).
 *
 * Можно безопасно запускать в любой момент - например после крупного рефактора
 * или периодически, как линтер.
 */

import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, posix, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')
const srcDir = resolve(repoRoot, 'src')

const mode = process.argv.includes('--check') ? 'check' : 'fix'

async function* walk(dir: string): AsyncGenerator<string>
{
    const entries = await readdir(dir, { withFileTypes: true })
    for (const entry of entries)
    {
        const full = resolve(dir, entry.name)
        if (entry.isDirectory())
        {
            yield* walk(full)
        }
        else if (entry.isFile())
        {
            yield full
        }
    }
}

// Покрывает три формы:
//   from '...' / from "..."
//   import '...'  (side-effect)
//   import('...')  (dynamic)
const IMPORT_RE =
    /(\bfrom\s+['"]|\bimport\s*\(\s*['"]|\bimport\s+['"])(\.\.[^'"]*)(['"])/g

type FileResult =
{
    file: string
    count: number
    next: string
}

const results: Array<FileResult> = []

for await (const file of walk(srcDir))
{
    if (!/\.(ts|tsx)$/.test(file)) continue
    if (file.endsWith('routeTree.gen.ts')) continue

    const original = await readFile(file, 'utf8')
    let count = 0
    const next = original.replace(IMPORT_RE, (match, pre, spec, post) =>
    {
        const target = resolve(dirname(file), spec)
        if (!target.startsWith(srcDir)) return match
        let rel = relative(srcDir, target)
        rel = rel.split(/[\\/]/).join(posix.sep)
        if (rel === '') return match
        count++
        return `${pre}@/${rel}${post}`
    })

    if (count > 0)
    {
        results.push({ file, count, next })
    }
}

if (results.length === 0)
{
    console.log('✓ Относительных импортов вверх по дереву нет - всё через @/*.')
    process.exit(0)
}

if (mode === 'check')
{
    console.error(
        `✗ Найдено ${sum(results)} относительных импортов в ${results.length} ${pluralize(
            results.length,
            'файле',
            'файлах',
            'файлах',
        )}. Запустите: bun run imports:fix`,
    )
    for (const r of results)
    {
        console.error(`  - ${relative(repoRoot, r.file)} - ${r.count}`)
    }
    process.exit(1)
}

// mode === 'fix'
for (const r of results)
{
    await writeFile(r.file, r.next)
    console.log(`  ${relative(repoRoot, r.file)} - ${r.count}`)
}
console.log(
    `\n✓ Переписано ${sum(results)} импортов в ${results.length} ${pluralize(
        results.length,
        'файле',
        'файлах',
        'файлах',
    )}.`,
)

function sum(rs: ReadonlyArray<FileResult>): number
{
    return rs.reduce((acc, r) => acc + r.count, 0)
}

function pluralize(n: number, one: string, few: string, many: string): string
{
    const m10 = n % 10
    const m100 = n % 100
    if (m10 === 1 && m100 !== 11) return one
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few
    return many
}
