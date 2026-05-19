import { useEffect, useState } from 'react'

/**
 * Slушает media query, SSR-safe. Начальное значение читается синхронно на
 * клиенте - нет «вспышки» от false к true при гидрации, если viewport уже
 * подходит. На сервере возвращает false.
 */
export function useMediaQuery(query: string): boolean
{
    const [matches, setMatches] = useState(() =>
        typeof window === 'undefined'
            ? false
            : window.matchMedia(query).matches,
    )

    useEffect(() =>
    {
        const mql = window.matchMedia(query)
        setMatches(mql.matches)
        function listener(event: MediaQueryListEvent)
        {
            setMatches(event.matches)
        }
        mql.addEventListener('change', listener)
        return () => mql.removeEventListener('change', listener)
    }, [query])

    return matches
}
