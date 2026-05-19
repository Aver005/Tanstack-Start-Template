import { Button } from './button.tsx'

/**
 * Универсальный футер для списков с пагинацией: «Показано N из M» + кнопка
 * «Загрузить ещё». Если страниц больше нет - кнопка не показывается.
 */
export function LoadMoreFooter({
    loaded,
    total,
    isFetching,
    hasMore,
    onLoadMore,
}: {
    loaded: number
    total: number
    isFetching: boolean
    hasMore: boolean
    onLoadMore: () => void
})
{
    if (loaded === 0 && total === 0) return null
    return (
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>
                Показано {loaded} из {total}
            </span>
            {hasMore ? (
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={onLoadMore}
                    disabled={isFetching}
                >
                    {isFetching ? 'Загружаем…' : 'Загрузить ещё'}
                </Button>
            ) : null}
        </div>
    )
}
