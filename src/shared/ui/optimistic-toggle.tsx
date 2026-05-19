import { Zap, ZapOff } from 'lucide-react'

import { useUiPrefs } from '@/shared/lib/ui-prefs-store.ts'
import { Button } from '@/shared/ui/button.tsx'

/**
 * Toggle оптимистичных обновлений: иконка-молния в навбаре. Включено -
 * `useOptimisticMutation` пишет в кэш до ответа сервера; выключено - hook
 * работает как обычный `useMutation`.
 */
export function OptimisticToggle()
{
    const enabled = useUiPrefs((s) => s.optimisticEnabled)
    const toggle = useUiPrefs((s) => s.toggleOptimistic)
    const label = enabled
        ? 'Оптимистичные обновления: включены'
        : 'Оптимистичные обновления: выключены'
    return (
        <Button
            variant="ghost"
            size="sm"
            onClick={toggle}
            aria-label={label}
            aria-pressed={enabled}
            title={label}
        >
            {enabled ? (
                <Zap className="size-4 text-primary" />
            ) : (
                <ZapOff className="size-4 text-muted-foreground" />
            )}
        </Button>
    )
}
