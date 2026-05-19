/**
 * Иерархическая фабрика queryKey для shared-инфраструктуры.
 *
 * Сюда попадают ключи, не привязанные к какому-то одному entity: например,
 * generic combobox, поднимающий любой ресурс через `fetchPage`. Сами entity
 * держат свои фабрики у себя в `model/query-keys.ts`.
 */
const COMBOBOX_QUERY_KEY = 'combobox'

export const ComboboxQueryKeys =
{
    ALL: [COMBOBOX_QUERY_KEY] as const,
    /** Пространство имён комбобокса (например, "bulk-users", "owner-user"). */
    NAMESPACE: (namespace: string) => [COMBOBOX_QUERY_KEY, namespace] as const,
    /** Конкретная страница поиска: namespace + текущий search. */
    SEARCH: (namespace: string, search: string) =>
        [COMBOBOX_QUERY_KEY, namespace, search] as const,
}
