import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import {
    applyTheme,
    readStoredTheme,
    resolveTheme,
    writeStoredTheme,
} from '@/shared/lib/theme.ts'
import type { ResolvedTheme, ThemeChoice } from '@/shared/lib/theme.ts'
import { ThemeContext } from '@/shared/lib/theme-context.ts'
import type { ThemeContextValue } from '@/shared/lib/theme-context.ts'

export function ThemeProvider({ children }: { children: ReactNode })
{
    // На SSR - `system`; на клиенте после mount читаем localStorage.
    const [choice, setChoiceState] = useState<ThemeChoice>('system')
    const [resolved, setResolved] = useState<ResolvedTheme>('light')

    // Инициализация после гидратации. Эффект не бежит на SSR, так что
    // отдельный `mounted`-флаг не нужен: subscribe-эффект ниже всё равно
    // запустится только на клиенте.
    useEffect(() =>
    {
        const initial = readStoredTheme()
        setChoiceState(initial)
        const r = resolveTheme(initial)
        setResolved(r)
        applyTheme(r)
    }, [])

    // Подписка на системные изменения - нужны только когда выбран `system`.
    useEffect(() =>
    {
        if (choice !== 'system') return
        const mql = window.matchMedia('(prefers-color-scheme: dark)')
        function handle()
        {
            const r: ResolvedTheme = mql.matches ? 'dark' : 'light'
            setResolved(r)
            applyTheme(r)
        }
        mql.addEventListener('change', handle)
        return () => mql.removeEventListener('change', handle)
    }, [choice])

    const setChoice = useCallback((next: ThemeChoice) =>
    {
        setChoiceState(next)
        writeStoredTheme(next)
        const r = resolveTheme(next)
        setResolved(r)
        applyTheme(r)
    }, [])

    const cycle = useCallback(() =>
    {
        setChoiceState((prev) =>
        {
            const next: ThemeChoice =
                prev === 'light' ? 'dark' : prev === 'dark' ? 'system' : 'light'
            writeStoredTheme(next)
            const r = resolveTheme(next)
            setResolved(r)
            applyTheme(r)
            return next
        })
    }, [])

    const value = useMemo<ThemeContextValue>(
        () => ({ choice, resolved, setChoice, cycle }),
        [choice, resolved, setChoice, cycle],
    )

    return (
        <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
    )
}
