import { z } from 'zod'

/**
 * Общая абстракция offset/limit пагинации. Сервер-fn принимают `{ limit, offset }`
 * через `paginationSchema.extend({...})`, возвращают `PaginatedResult<T>`. Клиент
 * через `useInfiniteQuery` + `getNextPageParam: nextPageOffset` подгружает следующую
 * страницу; `<LoadMoreFooter>` рисует «Показано N из M» + кнопку.
 */

export const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_LIMIT = 100

export type PaginatedResult<T> =
{
    rows: Array<T>
    total: number
    offset: number
    limit: number
}

/**
 * Базовая Zod-схема параметров. Конкретные fn используют `.extend({...})`.
 * `search` опционален - fn, поддерживающие фильтрацию по подстроке (имя/email/etc),
 * применяют ILIKE; остальные игнорируют поле.
 */
export const paginationSchema = z.object({
    limit: z.number().int().min(1).max(MAX_PAGE_LIMIT),
    offset: z.number().int().min(0),
    search: z.string().trim().max(120).nullable().optional(),
})

/**
 * Для React Query `getNextPageParam`: возвращает offset следующей страницы,
 * либо `undefined` когда страниц больше нет.
 */
export function nextPageOffset<T>(
    lastPage: PaginatedResult<T>,
): number | undefined
{
    const next = lastPage.offset + lastPage.rows.length
    return next < lastPage.total ? next : undefined
}
