import type { SelectHTMLAttributes } from 'react'

import { cn } from '@/shared/lib/utils.ts'

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>

export function Select({ className, ...rest }: SelectProps)
{
    return (
        <select
            className={cn(
                'h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none transition-colors focus:border-primary disabled:opacity-60 disabled:cursor-not-allowed appearance-none bg-size-[1rem] bg-position-[right_0.75rem_center] bg-no-repeat pr-9 cursor-pointer',
                "bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')]",
                className,
            )}
            {...rest}
        />
    )
}
