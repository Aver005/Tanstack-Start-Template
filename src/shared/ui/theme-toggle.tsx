import { Laptop, Moon, Sun } from 'lucide-react'

import type { ThemeChoice } from '@/shared/lib/theme.ts'
import { Button } from './button.tsx'
import { useTheme } from '@/shared/lib/theme-context.ts'

/**
 * Циклический переключатель темы: light → dark → system → light.
 * Иконка отражает текущий ВЫБОР (не резолв), чтобы пользователь видел что
 * он переключился в режим «как у системы».
 */
export function ThemeToggle()
{
    const { choice, cycle } = useTheme()
    const label = LABELS[choice]
    const Icon = ICONS[choice]
    return (
        <Button
            variant="ghost"
            size="sm"
            onClick={cycle}
            aria-label={`Тема: ${label}. Сменить.`}
            title={`Тема: ${label}`}
        >
            <Icon className="size-4" />
        </Button>
    )
}

const LABELS: Record<ThemeChoice, string> =
{
    light: 'светлая',
    dark: 'тёмная',
    system: 'системная',
}

const ICONS: Record<ThemeChoice, typeof Sun> =
{
    light: Sun,
    dark: Moon,
    system: Laptop,
}
