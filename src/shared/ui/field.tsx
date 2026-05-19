import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/utils.ts'

export function Field({
    label,
    hint,
    error,
    children,
    className,
}: {
    label: string
    hint?: string
    error?: string | null
    children: ReactNode
    className?: string
})
{
    return (
        <label className={cn('flex flex-col gap-1.5 text-sm', className)}>
            <span className="text-muted-foreground">{label}</span>
            {children}
            {hint && !error ? (
                <span className="text-xs text-muted-foreground">{hint}</span>
            ) : null}
            {error ? (
                <span className="text-xs text-destructive">{error}</span>
            ) : null}
        </label>
    )
}
