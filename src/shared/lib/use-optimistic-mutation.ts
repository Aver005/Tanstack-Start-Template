import { useMutation, useQueryClient } from '@tanstack/react-query'
import type {
    MutationFunctionContext,
    QueryKey,
    UseMutationOptions,
    UseMutationResult,
} from '@tanstack/react-query'

import { useUiPrefs } from '@/shared/lib/ui-prefs-store.ts'

/**
 * Architecture: оптимистичные обновления через `useOptimisticMutation`.
 *
 * Каждой мутации передаётся набор patch'ей. Patch описывает, какой кэш
 * react-query надо тронуть до ответа сервера и как именно. Если пользователь
 * выключил флаг `optimisticEnabled` в [ui-prefs-store.ts] - hook ведёт себя
 * как обычный `useMutation` (patch'и не применяются), и видимая UX'у задержка
 * = сервер + network.
 *
 * Семантика:
 *  1) onMutate: для каждого patch'а cancel inflight, snapshot текущего кэша,
 *     запись нового значения. Snapshots возвращаются в контексте для отката.
 *  2) onError: rollback всех snapshot'ов. Сторонний `onError` вызывается после
 *     rollback'а.
 *  3) onSettled: invalidate указанных в `invalidate` ключей (по умолчанию -
 *     ключи patch'ей). Это гарантирует сходимость кэша с сервером даже если
 *     updater чуть разошёлся со server-side логикой.
 *
 * Поддерживаемые формы queryKey в patch:
 *  - точное совпадение (по умолчанию): `qc.setQueryData(key, ...)`
 *  - префикс (`matchPrefix: true`): применяется ко всем queries с этим
 *    префиксом через `setQueriesData` - удобно для GRID, у которого ключ
 *    зависит от диапазона/команд.
 *
 * Использование - см. [grid.tsx], [pin-toggle-button.tsx],
 * [admin/statuses.tsx] и т.д.
 */

export type OptimisticPatch<TVars> =
{
    /**
     * Ключ кэша (или функция, вычисляющая ключ из vars). При `matchPrefix:true`
     * считается префиксом и попадает в `setQueriesData`/`getQueriesData`.
     */
    queryKey: QueryKey | ((vars: TVars) => QueryKey)
    /** См. описание `queryKey`. По умолчанию false (точное совпадение). */
    matchPrefix?: boolean
    /**
     * Обновлятор кэша. Чтобы оставить кэш без изменений - вернуть `old`
     * как есть.
     */
    updater: (old: unknown, vars: TVars) => unknown
}

export type OptimisticContext =
{
    /** Снимки до изменений - для отката при ошибке. */
    snapshots: Array<{ key: QueryKey; value: unknown }>
}

type Invalidate<TVars, TResult> =
    | ReadonlyArray<QueryKey>
    | ((vars: TVars, result: TResult | undefined) => ReadonlyArray<QueryKey>)

export type UseOptimisticMutationOptions<TResult, TVars> = UseMutationOptions<
    TResult,
    Error,
    TVars,
    OptimisticContext
> & {
    /** Список patch'ей; применяются в указанном порядке. */
    optimistic?: ReadonlyArray<OptimisticPatch<TVars>>
    /**
     * Какие ключи инвалидировать в `onSettled`. По умолчанию - набор
     * ключей из `optimistic` (если они статичны). Если задано явно -
     * используется только это.
     */
    invalidate?: Invalidate<TVars, TResult>
}

export function useOptimisticMutation<TResult, TVars>(
    options: UseOptimisticMutationOptions<TResult, TVars>,
): UseMutationResult<TResult, Error, TVars, OptimisticContext>
{
    const qc = useQueryClient()
    const enabled = useUiPrefs((s) => s.optimisticEnabled)

    return useMutation<TResult, Error, TVars, OptimisticContext>({
        ...options,
        onMutate: async (vars, mutCtx) =>
        {
            const snapshots: Array<{ key: QueryKey; value: unknown }> = []
            if (enabled && options.optimistic)
            {
                for (const patch of options.optimistic)
                {
                    const key =
                        typeof patch.queryKey === 'function'
                            ? patch.queryKey(vars)
                            : patch.queryKey
                    await qc.cancelQueries({ queryKey: key })
                    if (patch.matchPrefix)
                    {
                        const entries = qc.getQueriesData({ queryKey: key })
                        for (const [k, v] of entries)
                        {
                            snapshots.push({ key: k, value: v })
                        }
                        qc.setQueriesData({ queryKey: key }, (prev) =>
                            patch.updater(prev, vars),
                        )
                    }
                    else
                    {
                        const value = qc.getQueryData(key)
                        snapshots.push({ key, value })
                        qc.setQueryData(key, (prev: unknown) =>
                            patch.updater(prev, vars),
                        )
                    }
                }
            }
            // Прокидываем дальше пользовательский onMutate, если есть.
            await options.onMutate?.(vars, mutCtx)
            return { snapshots }
        },
        onError: (err, vars, ctx, mutCtx: MutationFunctionContext) =>
        {
            if (ctx)
            {
                for (const s of ctx.snapshots)
                {
                    qc.setQueryData(s.key, s.value)
                }
            }
            options.onError?.(err, vars, ctx, mutCtx)
        },
        onSettled: (data, err, vars, ctx, mutCtx: MutationFunctionContext) =>
        {
            const keysToInvalidate = resolveInvalidate(options, vars, data)
            for (const key of keysToInvalidate)
            {
                void qc.invalidateQueries({ queryKey: key })
            }
            options.onSettled?.(data, err, vars, ctx, mutCtx)
        },
    })
}

function resolveInvalidate<TResult, TVars>(
    options: UseOptimisticMutationOptions<TResult, TVars>,
    vars: TVars,
    result: TResult | undefined,
): ReadonlyArray<QueryKey>
{
    if (options.invalidate)
    {
        return typeof options.invalidate === 'function'
            ? options.invalidate(vars, result)
            : options.invalidate
    }
    if (!options.optimistic) return []
    // Дефолт - ключи patch'ей (для prefix-патчей - тот же префикс,
    // invalidateQueries прокачает иерархию).
    const keys: Array<QueryKey> = []
    for (const patch of options.optimistic)
    {
        const k =
            typeof patch.queryKey === 'function'
                ? patch.queryKey(vars)
                : patch.queryKey
        keys.push(k)
    }
    return keys
}

/**
 * Хелпер для оптимистичного обновления `useInfiniteQuery`-кэша. Принимает
 * mapper, который применяется ко всем `rows` всех страниц.
 *
 * Удобно для CRUD-страниц админки: статус/юзер обновился - мы хотим увидеть
 * изменения в текущей странице, не ожидая refetch.
 */
export function patchInfinitePages<TRow>(
    old: unknown,
    map: (rows: ReadonlyArray<TRow>) => ReadonlyArray<TRow>,
): unknown
{
    if (!old || typeof old !== 'object') return old
    const data = old as {
        pages?: ReadonlyArray<{ rows?: ReadonlyArray<TRow> }>
        pageParams?: ReadonlyArray<unknown>
    }
    if (!data.pages) return old
    return {
        ...data,
        pages: data.pages.map((p) => ({
            ...p,
            rows: p.rows ? map(p.rows) : p.rows,
        })),
    }
}
