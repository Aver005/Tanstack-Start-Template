import { useInfiniteQuery } from '@tanstack/react-query'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { ComboboxQueryKeys } from '@/shared/lib/query-keys.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from './button.tsx'

/**
 * Универсальный мульти-селектор с серверным поиском и +10 при прокрутке вниз.
 *
 * - `selected` всегда содержит `{id, label}` элементов, чтобы рисовать чипы
 *   независимо от того, попадает ли элемент в текущую страницу поиска.
 * - `fetchPage` - генерик: вызывается с `(search, offset, limit)` и возвращает
 *   `{rows, total}`. Конкретный вызов server-fn инкапсулирует родитель.
 * - `queryKey` - стабильный неймспейс кэша react-query (например, 'users'); чтобы
 *   не сталкиваться с другими списками, ключ дополняется префиксом `combobox`.
 */
export type ComboItem =
{
    id: string
    label: string
    color?: string | null
}

export type FetchPageResult =
{
    rows: Array<ComboItem>
    total: number
}

const PAGE_SIZE = 10
const SEARCH_DEBOUNCE_MS = 220

export function MultiSelectCombobox({
    ariaLabel,
    placeholder,
    emptyText,
    selected,
    onChange,
    fetchPage,
    queryKey,
    disabled,
    className,
    singleSelect = false,
}: {
    ariaLabel: string
    placeholder: string
    emptyText?: string
    selected: ReadonlyArray<ComboItem>
    onChange: (next: Array<ComboItem>) => void
    fetchPage: (params: {
        search: string
        offset: number
        limit: number
    }) => Promise<FetchPageResult>
    queryKey: string
    disabled?: boolean
    className?: string
    /**
     * В режиме single-select хранит максимум один элемент, клик по новому
     * заменяет предыдущий и закрывает дропдаун. Чипы рисуются так же, но
     * без множественности.
     */
    singleSelect?: boolean
})
{
    const [open, setOpen] = useState(false)
    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')
    const [mounted, setMounted] = useState(false)
    // Геометрия портал-панели в координатах viewport'а. position: fixed,
    // потому что сама панель - портал в document.body, и наш ближайший
    // позиционированный предок (например `.island-shell` модалки с
    // `backdrop-filter`) создаёт свой stacking context, в котором absolute
    // тонет.
    const [panelRect, setPanelRect] = useState<{
        left: number
        top: number
        width: number
    } | null>(null)
    const containerRef = useRef<HTMLDivElement | null>(null)
    const triggerRef = useRef<HTMLButtonElement | null>(null)
    const panelRef = useRef<HTMLDivElement | null>(null)
    const listRef = useRef<HTMLDivElement | null>(null)
    const searchInputRef = useRef<HTMLInputElement | null>(null)

    useEffect(() =>
    {
        setMounted(true)
    }, [])

    // Дебаунс поиска: меняем `search` (триггер react-query) только спустя паузу.
    useEffect(() =>
    {
        const id = window.setTimeout(
            () => setSearch(searchInput.trim()),
            SEARCH_DEBOUNCE_MS,
        )
        return () => window.clearTimeout(id)
    }, [searchInput])

    // Пересчёт координат панели - на открытие, scroll/resize, изменения размера
    // триггера. Слушаем scroll с capture, чтобы ловить прокрутку внутренних
    // контейнеров (например, модалки или sidenav-а), а не только window.
    useLayoutEffect(() =>
    {
        if (!open) return
        function update()
        {
            const el = triggerRef.current
            if (!el) return
            const r = el.getBoundingClientRect()
            setPanelRect({ left: r.left, top: r.bottom + 4, width: r.width })
        }
        update()
        window.addEventListener('scroll', update, true)
        window.addEventListener('resize', update)
        const ro = new ResizeObserver(update)
        if (triggerRef.current) ro.observe(triggerRef.current)
        return () =>
        {
            window.removeEventListener('scroll', update, true)
            window.removeEventListener('resize', update)
            ro.disconnect()
        }
    }, [open])

    // Закрытие на клик вне (триггера И панели) / Esc.
    useEffect(() =>
    {
        if (!open) return
        function onPointer(event: PointerEvent)
        {
            const t = event.target as Node | null
            if (!t) return
            if (containerRef.current?.contains(t)) return
            if (panelRef.current?.contains(t)) return
            setOpen(false)
        }
        function onKey(event: KeyboardEvent)
        {
            if (event.key === 'Escape') setOpen(false)
        }
        window.addEventListener('pointerdown', onPointer)
        window.addEventListener('keydown', onKey)
        return () =>
        {
            window.removeEventListener('pointerdown', onPointer)
            window.removeEventListener('keydown', onKey)
        }
    }, [open])

    // Фокус в поиск при открытии.
    useEffect(() =>
    {
        if (open)
        {
            // requestAnimationFrame, чтобы input уже был в DOM.
            requestAnimationFrame(() => searchInputRef.current?.focus())
        }
    }, [open])

    const query = useInfiniteQuery({
        queryKey: ComboboxQueryKeys.SEARCH(queryKey, search),
        queryFn: ({ pageParam }) =>
            fetchPage({ search, offset: pageParam, limit: PAGE_SIZE }),
        initialPageParam: 0,
        getNextPageParam: (lastPage, allPages) =>
        {
            const loaded = allPages.reduce((sum, p) => sum + p.rows.length, 0)
            return loaded < lastPage.total ? loaded : undefined
        },
        enabled: open,
    })

    const rows = useMemo(
        () => query.data?.pages.flatMap((p) => p.rows) ?? [],
        [query.data],
    )
    const total = query.data?.pages[0]?.total ?? 0

    function onScroll(event: React.UIEvent<HTMLDivElement>)
    {
        const el = event.currentTarget
        if (
            query.hasNextPage &&
            !query.isFetchingNextPage &&
            el.scrollTop + el.clientHeight >= el.scrollHeight - 24
        )
        {
            void query.fetchNextPage()
        }
    }

    const selectedById = useMemo(() =>
    {
        const map = new Map<string, ComboItem>()
        for (const s of selected) map.set(s.id, s)
        return map
    }, [selected])

    function toggle(item: ComboItem)
    {
        if (singleSelect)
        {
            // Single-select: повторный клик по тому же - снимает выбор; иначе заменяет.
            if (selectedById.has(item.id))
            {
                onChange([])
            }
            else
            {
                onChange([item])
                setOpen(false)
            }
            return
        }
        if (selectedById.has(item.id))
        {
            onChange(selected.filter((s) => s.id !== item.id))
        }
        else
        {
            onChange([...selected, item])
        }
    }

    function remove(id: string)
    {
        onChange(selected.filter((s) => s.id !== id))
    }

    function clearAll()
    {
        onChange([])
    }

    return (
        <div ref={containerRef} className={cn('relative', className)}>
            <ComboboxTrigger
                ref={triggerRef}
                ariaLabel={ariaLabel}
                placeholder={placeholder}
                selected={selected}
                open={open}
                disabled={disabled}
                onToggle={() => setOpen((v) => !v)}
                onRemoveChip={remove}
            />

            {mounted && open && panelRect
                ? createPortal(
                      <ComboboxPanel
                          ref={panelRef}
                          panelRect={panelRect}
                          searchInputRef={searchInputRef}
                          listRef={listRef}
                          searchInput={searchInput}
                          onSearchInputChange={setSearchInput}
                          onScroll={onScroll}
                          query={query}
                          rows={rows}
                          total={total}
                          emptyText={emptyText}
                          selectedById={selectedById}
                          selectedCount={selected.length}
                          onToggle={toggle}
                          onClearAll={clearAll}
                          onClose={() => setOpen(false)}
                      />,
                      document.body,
                  )
                : null}
        </div>
    )
}

// ─── Подкомпоненты ──────────────────────────────────────────────────────────

function ComboboxTrigger({
    ref,
    ariaLabel,
    placeholder,
    selected,
    open,
    disabled,
    onToggle,
    onRemoveChip,
}: {
    ref: React.Ref<HTMLButtonElement>
    ariaLabel: string
    placeholder: string
    selected: ReadonlyArray<ComboItem>
    open: boolean
    disabled?: boolean
    onToggle: () => void
    onRemoveChip: (id: string) => void
})
{
    return (
        <button
            ref={ref}
            type="button"
            aria-label={ariaLabel}
            aria-haspopup="listbox"
            aria-expanded={open}
            disabled={disabled}
            onClick={onToggle}
            className={cn(
                'min-h-10 min-w-56 w-full rounded-md border border-input bg-card pl-2 pr-9 py-1.5 text-left text-sm',
                'flex items-center flex-wrap gap-1 relative cursor-pointer',
                'transition-colors hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                'disabled:opacity-60 disabled:cursor-not-allowed',
                open && 'border-primary',
            )}
        >
            {selected.length === 0 ? (
                <span className="text-muted-foreground px-1">
                    {placeholder}
                </span>
            ) : (
                selected.map((s) => (
                    <SelectedChip
                        key={s.id}
                        item={s}
                        onRemove={() => onRemoveChip(s.id)}
                    />
                ))
            )}
            <ChevronDown
                aria-hidden
                className={cn(
                    'absolute right-2 top-1/2 -translate-y-1/2 size-4 text-muted-foreground transition-transform',
                    open && 'rotate-180',
                )}
            />
        </button>
    )
}

function SelectedChip({
    item,
    onRemove,
}: {
    item: ComboItem
    onRemove: () => void
})
{
    return (
        <span className="inline-flex items-center gap-1 rounded-md bg-primary/15 text-primary px-1.5 py-0.5 text-xs max-w-48">
            {item.color ? (
                <span
                    aria-hidden
                    className="size-1.5 rounded-full shrink-0"
                    style={{ background: item.color }}
                />
            ) : null}
            <span className="truncate">{item.label}</span>
            <span
                role="button"
                tabIndex={-1}
                aria-label={`Убрать ${item.label}`}
                className="cursor-pointer hover:opacity-70"
                onClick={(e) =>
                {
                    e.stopPropagation()
                    onRemove()
                }}
            >
                <X className="size-3" />
            </span>
        </span>
    )
}

type PanelRect = { left: number; top: number; width: number }

function ComboboxPanel({
    ref,
    panelRect,
    searchInputRef,
    listRef,
    searchInput,
    onSearchInputChange,
    onScroll,
    query,
    rows,
    total,
    emptyText,
    selectedById,
    selectedCount,
    onToggle,
    onClearAll,
    onClose,
}: {
    ref: React.Ref<HTMLDivElement>
    panelRect: PanelRect
    searchInputRef: React.RefObject<HTMLInputElement | null>
    listRef: React.RefObject<HTMLDivElement | null>
    searchInput: string
    onSearchInputChange: (next: string) => void
    onScroll: (event: React.UIEvent<HTMLDivElement>) => void
    query: {
        isPending: boolean
        isFetchingNextPage: boolean
    }
    rows: ReadonlyArray<ComboItem>
    total: number
    emptyText: string | undefined
    selectedById: ReadonlyMap<string, ComboItem>
    selectedCount: number
    onToggle: (item: ComboItem) => void
    onClearAll: () => void
    onClose: () => void
})
{
    return (
        <div
            ref={ref}
            // z-110 - выше z-100 у Modal overlay'я.
            className="fixed z-110 island-shell rounded-md border border-border shadow-lg overflow-hidden flex flex-col"
            style={{
                left: panelRect.left,
                top: panelRect.top,
                width: panelRect.width,
            }}
        >
            <div className="relative border-b border-border">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <input
                    ref={searchInputRef}
                    type="text"
                    value={searchInput}
                    onChange={(e) => onSearchInputChange(e.target.value)}
                    placeholder="Поиск…"
                    className="w-full h-10 pl-9 pr-3 bg-transparent text-sm outline-none"
                />
            </div>
            <div
                ref={listRef}
                onScroll={onScroll}
                className="max-h-64 overflow-y-auto scroll-thin"
                role="listbox"
                aria-multiselectable
            >
                {query.isPending ? (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                        Загрузка…
                    </div>
                ) : rows.length === 0 ? (
                    <div className="p-3 text-sm text-muted-foreground text-center">
                        {emptyText ?? 'Ничего не найдено'}
                    </div>
                ) : (
                    rows.map((item) => (
                        <OptionRow
                            key={item.id}
                            item={item}
                            isSelected={selectedById.has(item.id)}
                            onClick={() => onToggle(item)}
                        />
                    ))
                )}
                {query.isFetchingNextPage ? (
                    <div className="px-3 py-2 text-xs text-muted-foreground text-center">
                        Подгружаем…
                    </div>
                ) : null}
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border text-xs text-muted-foreground bg-card/50">
                <span>
                    {rows.length}/{total}
                </span>
                <div className="flex gap-1">
                    {selectedCount > 0 ? (
                        <Button variant="ghost" size="sm" onClick={onClearAll}>
                            Сбросить
                        </Button>
                    ) : null}
                    <Button variant="secondary" size="sm" onClick={onClose}>
                        Готово
                    </Button>
                </div>
            </div>
        </div>
    )
}

function OptionRow({
    item,
    isSelected,
    onClick,
}: {
    item: ComboItem
    isSelected: boolean
    onClick: () => void
})
{
    return (
        <button
            type="button"
            role="option"
            aria-selected={isSelected}
            onClick={onClick}
            className={cn(
                'w-full flex items-center gap-2 px-3 py-2 text-sm text-left',
                'hover:bg-surface transition-colors',
                isSelected && 'bg-primary/5',
            )}
        >
            <span
                className={cn(
                    'size-4 rounded border flex items-center justify-center shrink-0',
                    isSelected
                        ? 'bg-primary border-primary text-primary-foreground'
                        : 'border-input',
                )}
            >
                {isSelected ? <Check className="size-3" /> : null}
            </span>
            {item.color ? (
                <span
                    aria-hidden
                    className="size-2.5 rounded-full shrink-0 border border-border"
                    style={{ background: item.color }}
                />
            ) : null}
            <span className="truncate flex-1">{item.label}</span>
        </button>
    )
}
