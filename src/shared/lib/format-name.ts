/**
 * Компактное отображение имени для узких списков и сеток:
 *   «Иванов»                       → «Иванов»
 *   «Иванов Иван»                  → «Иванов И.»
 *   «Иванов Иван Иванович»         → «Иванов И.И.»
 *   «Иванов-Петров Иван Иванович»  → «Иванов-Петров И.И.»
 *   ''                             → ''
 *
 * Первый токен - фамилия (берём целиком). Остальные сворачиваем в инициалы
 * (заглавная буква + точка, без пробела между ними).
 */
export function formatNameCompact(fullName: string): string
{
    const parts = fullName.trim().split(/\s+/).filter(Boolean)
    const [surname, ...rest] = parts
    if (surname === undefined) return ''
    if (rest.length === 0) return surname
    let initials = ''
    for (const p of rest)
    {
        const c = p[0]
        if (!c) continue
        initials += `${c.toUpperCase()}.`
    }
    return `${surname} ${initials}`
}
