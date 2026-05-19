/**
 * Иерархическая фабрика queryKey для слайса `entities/user`.
 *
 * Все ключи начинаются с одного из корней: `USERS_QUERY_KEY` (коллекции) или
 * `USER_QUERY_KEY` (одиночные сущности). Инвалидация корня чистит ветку
 * целиком.
 */
const USERS_QUERY_KEY = 'users'
const USER_QUERY_KEY = 'user'

export const UserQueryKeys =
{
    ALL: [USERS_QUERY_KEY] as const,
    LIST: [USERS_QUERY_KEY, 'list'] as const,
    PAGE: [USERS_QUERY_KEY, 'page'] as const,
    DETAIL: (id: string) => [USER_QUERY_KEY, id] as const,
    WHOAMI: [USER_QUERY_KEY, 'whoami'] as const,
}
