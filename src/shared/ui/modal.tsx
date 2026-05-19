import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/utils.ts'

/**
 * Модалка-обёртка через React-портал в `document.body`. Нужно из-за того,
 * что в проекте есть элементы с `backdrop-filter` (например `.island-shell`):
 * они создают собственный stacking context, и любой `position: fixed`
 * внутри них перестаёт быть «вьюпортным» - модалка визуально «утопает»
 * между блоками и не размывает фон.
 *
 * Портал на `document.body` ставит overlay строго над всем DOM-деревом,
 * вне любых backdrop-filter родителей.
 *
 * Возвращает `null` до монтирования - `document.body` нет на SSR, иначе
 * упадёт при первом рендере.
 */
export function Modal({
    open,
    onClose,
    children,
    className,
    size = 'md',
}: {
    open: boolean
    onClose: () => void
    children: ReactNode
    className?: string
    size?: 'sm' | 'md' | 'lg'
})
{
    const [mounted, setMounted] = useState(false)

    useEffect(() =>
    {
        setMounted(true)
    }, [])

    useEffect(() =>
    {
        if (!open) return
        function onKey(e: KeyboardEvent)
        {
            if (e.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKey)
        // Замок скролла под модалкой.
        const prev = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        return () =>
        {
            window.removeEventListener('keydown', onKey)
            document.body.style.overflow = prev
        }
    }, [open, onClose])

    if (!mounted || !open) return null

    const sizeClass =
        size === 'sm' ? 'max-w-sm' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg'

    return createPortal(
        <div
            role="presentation"
            onClick={onClose}
            className="fixed inset-0 z-100 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
            <div
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
                className={cn(
                    'island-shell rounded-2xl w-full max-h-[85dvh] overflow-y-auto scroll-thin flex flex-col gap-3 p-4',
                    sizeClass,
                    className,
                )}
            >
                {children}
            </div>
        </div>,
        document.body,
    )
}
