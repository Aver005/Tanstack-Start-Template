import type { TextareaHTMLAttributes } from 'react'

import { cn } from '@/shared/lib/utils.ts'

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>

export function Textarea({ className, ...rest }: TextareaProps)
{
    return (
        <textarea
            className={cn(
                'min-h-[80px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none transition-colors focus:border-primary disabled:opacity-60 disabled:cursor-not-allowed resize-y',
                className,
            )}
            {...rest}
        />
    )
}
