import { cva } from 'class-variance-authority'
import type { VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'

import { cn } from '@/shared/lib/utils.ts'

const buttonVariants = cva(
    'inline-flex items-center justify-center rounded-md font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    {
        variants: {
            variant: {
                primary:
                    'bg-primary text-primary-foreground hover:bg-(--primary-hover)',
                secondary:
                    'bg-surface text-foreground border border-border hover:bg-(--link-bg-hover)',
                destructive:
                    'bg-destructive text-destructive-foreground hover:opacity-90',
                ghost: 'bg-transparent text-foreground hover:bg-surface',
            },
            size: {
                sm: 'h-8 px-3 text-sm gap-1.5',
                md: 'h-10 px-4 text-sm gap-2',
            },
        },
        defaultVariants: { variant: 'primary', size: 'md' },
    },
)

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof buttonVariants>

export function Button({
    variant,
    size,
    className,
    type = 'button',
    ...rest
}: ButtonProps)
{
    return (
        <button
            type={type}
            className={cn(buttonVariants({ variant, size }), className)}
            {...rest}
        />
    )
}
