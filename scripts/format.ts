/**
 * Собственный форматтер для проекта Ota Space.
 *
 * Зачем: Prettier и Biome не поддерживают Allman-style фигурные скобки -
 * это намеренное ограничение авторов. Здесь мы делаем тонкую обёртку:
 *
 *   1. Prettier (programmatic API) - для всего baseline-форматирования:
 *      отступы (4 пробела), длина строки, кавычки, trailing commas, line
 *      wrapping для длинных выражений, JSX, и т.п.
 *   2. Постпроцессор на TypeScript Compiler API - переставляет `{` на
 *      новую строку только для блочных конструкций (function/class/if/else/
 *      for/while/switch/try/catch/finally/do/arrow-with-block). НЕ трогает
 *      object/array literals, type literals, JSX - там K&R сохраняется.
 *
 * AST-парсер корректно различает фигурные скобки в реальном коде от тех,
 * что внутри строк/комментариев/template literals - без хрупких регексов.
 *
 * Запуск:
 *   bun run format              - переформатировать всё (запись)
 *   bun run format --check      - только проверка, exit 1 если есть изменения
 *
 * Глобы исключений в `.formatignore` (плюс хардкод-дефолты ниже).
 */

import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import prettier from 'prettier'
import ts from 'typescript'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')

const PRETTIER_OPTIONS: prettier.Options =
{
    semi: false,
    singleQuote: true,
    trailingComma: 'all',
    tabWidth: 4,
    useTabs: false,
    endOfLine: 'lf',
}

const SUPPORTED_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])

/** Глобы исключений по умолчанию - добавляются к содержимому `.formatignore`. */
const DEFAULT_IGNORES =
[
    'node_modules/**',
    'dist/**',
    'build/**',
    '.output/**',
    '.tanstack/**',
    '.nitro/**',
    '.vite/**',
    'drizzle/**',
    'src/routeTree.gen.ts',
]

const mode = process.argv.includes('--check') ? 'check' : 'write'

async function loadIgnores(): Promise<Array<RegExp>>
{
    const path = resolve(repoRoot, '.formatignore')
    let extra: Array<string> = []
    try
    {
        const text = await readFile(path, 'utf8')
        extra = text
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l !== '' && !l.startsWith('#'))
    }
    catch
    {
        // .formatignore опционален
    }
    return [...DEFAULT_IGNORES, ...extra].map(globToRegex)
}

function globToRegex(glob: string): RegExp
{
    const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    const pattern = escaped
        .replace(/\*\*\//g, '__DSTARSLASH__')
        .replace(/\*\*/g, '__DSTAR__')
        .replace(/\*/g, '[^/]*')
        .replace(/\?/g, '[^/]')
        .replace(/__DSTARSLASH__/g, '(?:.*/)?')
        .replace(/__DSTAR__/g, '.*')
    return new RegExp(`^${pattern}$`)
}

function isIgnored(relPath: string, regexes: Array<RegExp>): boolean
{
    const norm = relPath.split(sep).join('/')
    return regexes.some((rx) => rx.test(norm))
}

async function* walk(dir: string): AsyncGenerator<string>
{
    const entries = await readdir(dir, { withFileTypes: true })
    for (const e of entries)
    {
        const full = resolve(dir, e.name)
        if (e.isDirectory()) yield* walk(full)
        else if (e.isFile()) yield full
    }
}

// ─── Allman post-processor ─────────────────────────────────────────────────

type Edit = { start: number; end: number; replace: string }

/**
 * Превращает K&R в Allman только для блочных конструкций.
 * Не трогает object literals, array literals, type literals и JSX.
 */
function postProcessAllman(source: string, filename: string): string
{
    const scriptKind =
        filename.endsWith('.tsx') || filename.endsWith('.jsx')
            ? ts.ScriptKind.TSX
            : filename.endsWith('.js') ||
                filename.endsWith('.mjs') ||
                filename.endsWith('.cjs')
              ? ts.ScriptKind.JS
              : ts.ScriptKind.TS

    const sf = ts.createSourceFile(
        filename,
        source,
        ts.ScriptTarget.Latest,
        true,
        scriptKind,
    )
    const text = source
    const edits: Array<Edit> = []

    function moveBraceToNewLine(braceStart: number): void
    {
        const ch = text[braceStart]
        if (ch !== '{' && ch !== '[') return
        // Начало строки, на которой стоит `{` / `[`
        let lineStart = braceStart
        while (lineStart > 0 && text[lineStart - 1] !== '\n') lineStart--
        const lineHead = text.slice(lineStart, braceStart)
        if (lineHead.trim() === '') return // уже на отдельной строке
        // Индент строки = пробелы в начале
        let indent = ''
        for (let i = lineStart; i < braceStart; i++)
        {
            const c = text[i]
            if (c === ' ' || c === '\t') indent += c
            else break
        }
        // Пробельный «хвост» непосредственно перед `{`
        let wsStart = braceStart
        while (
            wsStart > lineStart &&
            (text[wsStart - 1] === ' ' || text[wsStart - 1] === '\t')
        )
        {
            wsStart--
        }
        edits.push({ start: wsStart, end: braceStart, replace: `\n${indent}` })
    }

    function moveKeywordToNewLine(keywordStart: number): void
    {
        // Идём влево, через пробелы/табы (но не через newline). Если упёрлись в `}`,
        // переносим ключевое слово на новую строку с индентом строки `}`.
        let cursor = keywordStart
        while (
            cursor > 0 &&
            (text[cursor - 1] === ' ' || text[cursor - 1] === '\t')
        )
        {
            cursor--
        }
        if (cursor === 0 || text[cursor - 1] !== '}') return
        // Индент строки, на которой стоит `}`
        let braceLineStart = cursor - 1
        while (braceLineStart > 0 && text[braceLineStart - 1] !== '\n')
        {
            braceLineStart--
        }
        let braceIndent = ''
        for (let i = braceLineStart; i < cursor - 1; i++)
        {
            const c = text[i]
            if (c === ' ' || c === '\t') braceIndent += c
            else break
        }
        edits.push({
            start: cursor,
            end: keywordStart,
            replace: `\n${braceIndent}`,
        })
    }

    /** Найти позицию ключевого слова, начиная с `from`, пропуская пробелы и `}`. */
    function findKeyword(from: number, keyword: string): number
    {
        let i = from
        while (i < text.length)
        {
            const c = text[i]
            if (
                c === ' ' ||
                c === '\t' ||
                c === '\n' ||
                c === '\r' ||
                c === '}'
            )
            {
                i++
                continue
            }
            if (text.startsWith(keyword, i))
            {
                const after = text[i + keyword.length]
                if (after === undefined || /[\s({]/.test(after)) return i
            }
            return -1
        }
        return -1
    }

    /**
     * Литерал стоит в «структурном» контексте - там, где Allman-перенос
     * открывающей скобки уместен и безопасен. Не путать с произвольным
     * выражением внутри функции/return/argument: после `return` перенос `{`
     * на новую строку в JS ломает ASI (`return\n{...}` → undefined), внутри
     * argument list - просто уродливо.
     *
     * Структурные контексты:
     *   - `const x = NODE` / `let x = NODE`
     *   - `type T = NODE`
     *   - `{ key: NODE }` - значение property assignment
     *   - `{ key: NODE }` - type-литерал внутри TypeLiteralNode (PropertySignature)
     *   - элемент массива (для глубокого Allman матриц)
     */
    function isStructuralContext(node: ts.Node): boolean
    {
        // node.parent гарантирован non-null при `setParentNodes: true` в
        // createSourceFile - root SourceFile литералом быть не может.
        const parent = node.parent
        if (ts.isVariableDeclaration(parent) && parent.initializer === node)
        {
            return true
        }
        if (ts.isTypeAliasDeclaration(parent) && parent.type === node)
        {
            return true
        }
        if (ts.isPropertyAssignment(parent) && parent.initializer === node)
        {
            return true
        }
        if (ts.isPropertySignature(parent) && parent.type === node)
        {
            return true
        }
        if (ts.isArrayLiteralExpression(parent))
        {
            return true
        }
        return false
    }

    /**
     * Перенести открывающую скобку multi-line литерала на новую строку.
     * Только если литерал многострочный И стоит в структурном контексте.
     */
    function maybeMoveLiteralOpener(
        node:
            | ts.ObjectLiteralExpression
            | ts.ArrayLiteralExpression
            | ts.TypeLiteralNode,
    ): void
    {
        if (!isStructuralContext(node)) return
        const opener = node
            .getChildren(sf)
            .find(
                (c) =>
                    c.kind === ts.SyntaxKind.OpenBraceToken ||
                    c.kind === ts.SyntaxKind.OpenBracketToken,
            )
        if (!opener) return
        const openStart = opener.getStart(sf)
        const closer = node
            .getChildren(sf)
            .find(
                (c) =>
                    c.kind === ts.SyntaxKind.CloseBraceToken ||
                    c.kind === ts.SyntaxKind.CloseBracketToken,
            )
        if (!closer) return
        const openLine = sf.getLineAndCharacterOfPosition(openStart).line
        const closeLine = sf.getLineAndCharacterOfPosition(
            closer.getStart(sf),
        ).line
        if (openLine === closeLine) return // однострочный - не трогаем
        moveBraceToNewLine(openStart)
        // Рекурсивно - для вложенных структурных литералов внутри
        for (const child of node.getChildren(sf))
        {
            visitForLiterals(child)
        }
    }

    /**
     * Идёт по дереву внутри initializer/type и применяет Allman к литералам
     * в структурных контекстах. Не входит в выражения произвольного содержания
     * (например, аргументы вызовов или return-statements) - это контролируется
     * проверкой `isStructuralContext` в `maybeMoveLiteralOpener`.
     */
    function visitForLiterals(node: ts.Node): void
    {
        if (
            ts.isObjectLiteralExpression(node) ||
            ts.isArrayLiteralExpression(node) ||
            ts.isTypeLiteralNode(node)
        )
        {
            maybeMoveLiteralOpener(node)
            return // maybeMoveLiteralOpener сам рекурсирует через своих children
        }
        for (const child of node.getChildren(sf))
        {
            visitForLiterals(child)
        }
    }

    function visit(node: ts.Node): void
    {
        // Function-like с блочным телом
        if (
            ts.isFunctionDeclaration(node) ||
            ts.isFunctionExpression(node) ||
            ts.isMethodDeclaration(node) ||
            ts.isConstructorDeclaration(node) ||
            ts.isGetAccessorDeclaration(node) ||
            ts.isSetAccessorDeclaration(node)
        )
        {
            if (node.body && ts.isBlock(node.body))
            {
                moveBraceToNewLine(node.body.getStart(sf))
            }
        }
        if (ts.isArrowFunction(node) && ts.isBlock(node.body))
        {
            moveBraceToNewLine(node.body.getStart(sf))
        }
        // Class / Interface / Enum
        if (
            ts.isClassDeclaration(node) ||
            ts.isClassExpression(node) ||
            ts.isInterfaceDeclaration(node) ||
            ts.isEnumDeclaration(node)
        )
        {
            const openBrace = node
                .getChildren(sf)
                .find((c) => c.kind === ts.SyntaxKind.OpenBraceToken)
            if (openBrace) moveBraceToNewLine(openBrace.getStart(sf))
        }
        // namespace / module
        if (
            ts.isModuleDeclaration(node) &&
            node.body &&
            ts.isModuleBlock(node.body)
        )
        {
            moveBraceToNewLine(node.body.getStart(sf))
        }
        // if / else
        if (ts.isIfStatement(node))
        {
            if (ts.isBlock(node.thenStatement))
            {
                moveBraceToNewLine(node.thenStatement.getStart(sf))
            }
            if (node.elseStatement)
            {
                const elsePos = findKeyword(node.thenStatement.end, 'else')
                if (elsePos !== -1) moveKeywordToNewLine(elsePos)
                if (ts.isBlock(node.elseStatement))
                {
                    moveBraceToNewLine(node.elseStatement.getStart(sf))
                }
                // else if(...) - IfStatement, его обработает рекурсивно
            }
        }
        // Loops
        if (
            (ts.isForStatement(node) ||
                ts.isForInStatement(node) ||
                ts.isForOfStatement(node) ||
                ts.isWhileStatement(node)) &&
            ts.isBlock(node.statement)
        )
        {
            moveBraceToNewLine(node.statement.getStart(sf))
        }
        if (ts.isDoStatement(node))
        {
            if (ts.isBlock(node.statement))
            {
                moveBraceToNewLine(node.statement.getStart(sf))
            }
            const whilePos = findKeyword(node.statement.end, 'while')
            if (whilePos !== -1) moveKeywordToNewLine(whilePos)
        }
        // Switch
        if (ts.isSwitchStatement(node))
        {
            moveBraceToNewLine(node.caseBlock.getStart(sf))
        }
        // Try / Catch / Finally
        if (ts.isTryStatement(node))
        {
            moveBraceToNewLine(node.tryBlock.getStart(sf))
            if (node.catchClause)
            {
                const catchPos = findKeyword(node.tryBlock.end, 'catch')
                if (catchPos !== -1) moveKeywordToNewLine(catchPos)
                moveBraceToNewLine(node.catchClause.block.getStart(sf))
            }
            if (node.finallyBlock)
            {
                const startFrom = node.catchClause
                    ? node.catchClause.end
                    : node.tryBlock.end
                const finallyPos = findKeyword(startFrom, 'finally')
                if (finallyPos !== -1) moveKeywordToNewLine(finallyPos)
                moveBraceToNewLine(node.finallyBlock.getStart(sf))
            }
        }
        // VariableDeclaration: `const x = { ... }` / `const x = [ ... ]`
        // Применяем глубокий Allman ко всему дереву литералов в initializer.
        // Внутри function-arguments / return / throw - НЕ трогаем (там либо
        // уродливо, либо `return\n{...}` ломает ASI в JS).
        if (ts.isVariableDeclaration(node) && node.initializer)
        {
            visitForLiterals(node.initializer)
        }
        // TypeAliasDeclaration: `type T = { name: string }`
        if (ts.isTypeAliasDeclaration(node))
        {
            visitForLiterals(node.type)
        }
        ts.forEachChild(node, visit)
    }

    visit(sf)

    if (edits.length === 0) return source

    // Сортируем от конца к началу - чтобы позиции не съезжали при apply
    edits.sort((a, b) => b.start - a.start)
    let result = source
    for (const e of edits)
    {
        result = result.slice(0, e.start) + e.replace + result.slice(e.end)
    }
    return result
}

// ─── Main pipeline ─────────────────────────────────────────────────────────

async function formatFile(file: string): Promise<string>
{
    const source = await readFile(file, 'utf8')
    const prettied = await prettier.format(source, {
        filepath: file,
        ...PRETTIER_OPTIONS,
    })
    const ext = extname(file)
    if (
        ext === '.ts' ||
        ext === '.tsx' ||
        ext === '.js' ||
        ext === '.jsx' ||
        ext === '.mjs' ||
        ext === '.cjs'
    )
    {
        return postProcessAllman(prettied, file)
    }
    return prettied
}

const ignores = await loadIgnores()
const changed: Array<string> = []
let unchanged = 0
let processed = 0

for await (const file of walk(repoRoot))
{
    const rel = relative(repoRoot, file)
    if (isIgnored(rel, ignores)) continue
    const ext = extname(file)
    if (!SUPPORTED_EXTS.has(ext)) continue

    processed++
    const original = await readFile(file, 'utf8')
    let formatted: string
    try
    {
        formatted = await formatFile(file)
    }
    catch (err)
    {
        const msg = err instanceof Error ? err.message : String(err)
        console.error(`✗ Ошибка в ${rel}: ${msg}`)
        continue
    }

    if (original !== formatted)
    {
        changed.push(rel)
        if (mode === 'write')
        {
            await writeFile(file, formatted)
        }
    }
    else
    {
        unchanged++
    }
}

if (mode === 'check')
{
    if (changed.length === 0)
    {
        console.log(`✓ Все ${processed} файлов отформатированы корректно.`)
        process.exit(0)
    }
    console.error(
        `✗ Нужно переформатировать ${changed.length} ${pluralize(changed.length, 'файл', 'файла', 'файлов')}:`,
    )
    for (const f of changed.slice(0, 50)) console.error(`  - ${f}`)
    if (changed.length > 50) console.error(`  …и ещё ${changed.length - 50}`)
    console.error(`\nЗапустите: bun run format`)
    process.exit(1)
}
else
{
    console.log(
        `✓ Отформатировано ${changed.length} ${pluralize(changed.length, 'файл', 'файла', 'файлов')} (${unchanged} без изменений).`,
    )
}

function pluralize(n: number, one: string, few: string, many: string): string
{
    const m10 = n % 10
    const m100 = n % 100
    if (m10 === 1 && m100 !== 11) return one
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few
    return many
}
