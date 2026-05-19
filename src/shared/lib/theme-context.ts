import { createContext, use } from 'react'

import type { ResolvedTheme, ThemeChoice } from '@/shared/lib/theme.ts'

/**
 * Контекст темы и хук для чтения. Сам `<ThemeProvider>` живёт в `app/providers/`
 * - это правильное место для верхнеуровневых провайдеров. Но **контекст + хук**
 * мы держим в `shared/lib/`, чтобы любые потребители (виджеты, shared/ui)
 * могли подписаться, не нарушая FSD-правило «нельзя импортировать из app/».
 */
export type ThemeContextValue =
{
    /** Выбор пользователя - `light` / `dark` / `system`. */
    choice: ThemeChoice
    /** Фактически применённая тема (с резолвом `system`). */
    resolved: ResolvedTheme
    setChoice: (next: ThemeChoice) => void
    /** Цикл `light → dark → system → light` - для быстрого toggle. */
    cycle: () => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue
{
    const ctx = use(ThemeContext)
    if (!ctx)
    {
        throw new Error('useTheme должен использоваться внутри <ThemeProvider>')
    }
    return ctx
}
