import type { InputHTMLAttributes } from 'react'

import { cn } from '@/shared/lib/utils.ts'

export type InputProps = InputHTMLAttributes<HTMLInputElement>

export function Input({ className, type = 'text', ...rest }: InputProps)
{
    return (
        <input
            type={type}
            className={cn(
                'h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none transition-colors focus:border-primary disabled:opacity-60 disabled:cursor-not-allowed',
                className,
            )}
            {...rest}
        />
    )
}
