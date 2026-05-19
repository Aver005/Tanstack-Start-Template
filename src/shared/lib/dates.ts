// Все даты в проекте - календарные (без часового пояса). Внутри используем
// UTC-конструкторы, чтобы избежать сдвигов на ±1 день при изменении локального
// timezone. Сериализуем как YYYY-MM-DD.

export function formatYMD(d: Date): string
{
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

export function parseYMD(s: string): Date
{
    const parts = s.split('-').map(Number)
    if (parts.length !== 3)
    {
        throw new Error(`Ожидался формат YYYY-MM-DD, получено: ${s}`)
    }
    const [y, m, d] = parts as [number, number, number]
    return new Date(Date.UTC(y, m - 1, d))
}

export function todayYMD(): string
{
    return formatYMD(new Date())
}

export function addDays(d: Date, days: number): Date
{
    const r = new Date(d.getTime())
    r.setUTCDate(r.getUTCDate() + days)
    return r
}

export function daysBetween(a: Date, b: Date): number
{
    return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24))
}

export function startOfMonth(d: Date): Date
{
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
}

export function endOfMonth(d: Date): Date
{
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
}

export function rangeYMD(start: Date, end: Date): Array<string>
{
    const result: Array<string> = []
    let cursor = new Date(start.getTime())
    while (cursor.getTime() <= end.getTime())
    {
        result.push(formatYMD(cursor))
        cursor = addDays(cursor, 1)
    }
    return result
}

/** Сб (6) или Вс (0). */
export function isWeekend(d: Date): boolean
{
    const dow = d.getUTCDay()
    return dow === 0 || dow === 6
}

// Русские локализации
export const WEEKDAYS_SHORT_RU = [
    'Вс',
    'Пн',
    'Вт',
    'Ср',
    'Чт',
    'Пт',
    'Сб',
] as const
const MONTHS_SHORT_RU = [
    'Янв',
    'Фев',
    'Мар',
    'Апр',
    'Май',
    'Июн',
    'Июл',
    'Авг',
    'Сен',
    'Окт',
    'Ноя',
    'Дек',
] as const

export function formatDayMonthRu(d: Date): string
{
    return `${d.getUTCDate()} ${MONTHS_SHORT_RU[d.getUTCMonth()]}`
}
