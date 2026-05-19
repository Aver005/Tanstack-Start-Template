/**
 * Тёмная тема. Поддерживаются три значения:
 *  - `light` / `dark` - явный выбор пользователя, сохраняется в localStorage
 *  - `system` - следуем за `prefers-color-scheme`, тема обновляется на лету
 *    при смене настройки ОС.
 *
 * Чтобы избежать FOUC при загрузке SSR-страницы, ровно эта логика дублируется
 * inline-скриптом в `<head>` (см. `__root.tsx`) - он синхронно ставит класс
 * `dark` на `<html>` до первого пейнта.
 */

export type ThemeChoice = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'ota-theme'

/** Прочесть выбор из localStorage; в SSR / при сбое возвращает `system`. */
export function readStoredTheme(): ThemeChoice
{
    if (typeof window === 'undefined') return 'system'
    try
    {
        const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
        if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
    }
    catch
    {
        // localStorage может быть заблокирован (приватный режим / iframe) - ОК.
    }
    return 'system'
}

export function writeStoredTheme(choice: ThemeChoice): void
{
    if (typeof window === 'undefined') return
    try
    {
        window.localStorage.setItem(THEME_STORAGE_KEY, choice)
    }
    catch
    {
        // ignore
    }
}

/** Резолвит `system` в фактическую тему по `prefers-color-scheme`. */
export function resolveTheme(choice: ThemeChoice): ResolvedTheme
{
    if (choice === 'light' || choice === 'dark') return choice
    if (typeof window === 'undefined') return 'light'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
}

/** Синхронно проставить/убрать класс `dark` на корне документа. */
export function applyTheme(resolved: ResolvedTheme): void
{
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (resolved === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    // colorScheme подсказывает браузеру про нативные элементы (scrollbar,
    // дефолтные form-контролы), чтобы они тоже переключились.
    root.style.colorScheme = resolved
}

/**
 * Inline-скрипт для встраивания в `<head>` - выполнить ДО первого пейнта,
 * чтобы избежать вспышки светлой темы у пользователей с тёмным system pref.
 *
 * Самодостаточный, без зависимостей; копирует логику `resolveTheme`
 * минимально, чтобы быть компактным.
 */
export const ANTI_FOUC_SCRIPT = `(function(){try{var k=${JSON.stringify(
    THEME_STORAGE_KEY,
)};var s=localStorage.getItem(k);var p=window.matchMedia('(prefers-color-scheme: dark)').matches;var dark=s==='dark'||(s!=='light'&&p);var root=document.documentElement;if(dark){root.classList.add('dark');}root.style.colorScheme=dark?'dark':'light';}catch(e){}})()`
