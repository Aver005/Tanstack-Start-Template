import { ChevronDown, Plus, RotateCcw, X } from 'lucide-react'
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import { createPortal } from 'react-dom'

import { BRAND_DEFAULT_HEX } from '@/shared/lib/colors.ts'
import {
    formatHslString,
    formatOklchString,
    formatRgbString,
    hexToRgb,
    hsvToRgb,
    parseColor,
    rgbToHex,
    rgbToHsl,
    rgbToHsv,
    rgbToOklch,
} from '@/shared/lib/color-utils.ts'
import type { HSV, RGB } from '@/shared/lib/color-utils.ts'
import { cn } from '@/shared/lib/utils.ts'
import {
    COLOR_PALETTE_MAX,
    useColorPickerStore,
} from '@/shared/ui/color-picker-store.ts'

/**
 * Кастомный пикер цвета. Заменяет нативный `<input type="color">`, потому
 * что нативный некрасивый и не одинаковый между ОС/браузерами.
 *
 * Контракт совместим с предыдущей версией: `value: string | null` (hex или
 * null если цвет не задан), `onChange(next: string | null)`. БД и формы
 * ничего не правят.
 *
 * Внутренняя модель - HSV (для 2D-квадрата S×V + hue-слайдера). Все ручные
 * вводы парсятся через `parseColor` (hex / rgb() / hsl() / oklch()) и
 * нормализуются в HSV. Отдаём наружу всегда `#rrggbb`.
 *
 * Popover рендерится в портал на `document.body` (как Modal), чтобы не
 * клипаться внутри `.island-shell` с `backdrop-filter`. Coords пересчитываем
 * на scroll/resize.
 */

type Format = 'hex' | 'rgb' | 'hsl' | 'oklch'

const FORMATS: ReadonlyArray<{ id: Format; label: string }> =
[
    { id: 'hex', label: 'HEX' },
    { id: 'rgb', label: 'RGB' },
    { id: 'hsl', label: 'HSL' },
    { id: 'oklch', label: 'OKLCH' },
]

export function ColorPicker({
    value,
    onChange,
    ariaLabel,
    className,
}: {
    value: string | null
    onChange: (next: string | null) => void
    ariaLabel?: string
    className?: string
})
{
    const [open, setOpen] = useState(false)
    const [mounted, setMounted] = useState(false)
    const [rect, setRect] = useState<{
        left: number
        top: number
    } | null>(null)
    const triggerRef = useRef<HTMLButtonElement | null>(null)
    const panelRef = useRef<HTMLDivElement | null>(null)

    useEffect(() =>
    {
        setMounted(true)
    }, [])

    // Пересчёт координат панели. Слушаем scroll с capture, чтобы ловить
    // прокрутку внутри модалок/панелей, а не только window.
    useLayoutEffect(() =>
    {
        if (!open) return
        function update()
        {
            const el = triggerRef.current
            const panel = panelRef.current
            if (!el) return
            const t = el.getBoundingClientRect()
            const pw = panel?.offsetWidth ?? 320
            const ph = panel?.offsetHeight ?? 480
            // Дефолт - снизу от триггера. Если упираемся в низ - перекидываем
            // наверх. По горизонтали - выравниваем по левому краю триггера,
            // но не выезжаем за правый/левый край вьюпорта.
            const M = 8
            let top = t.bottom + 4
            if (top + ph > window.innerHeight - M)
            {
                const above = t.top - ph - 4
                top =
                    above >= M
                        ? above
                        : Math.max(M, window.innerHeight - ph - M)
            }
            let left = t.left
            if (left + pw > window.innerWidth - M)
            {
                left = window.innerWidth - pw - M
            }
            if (left < M) left = M
            setRect({ left, top })
        }
        update()
        window.addEventListener('scroll', update, true)
        window.addEventListener('resize', update)
        return () =>
        {
            window.removeEventListener('scroll', update, true)
            window.removeEventListener('resize', update)
        }
    }, [open])

    // Закрытие на клик вне (триггер + панель) и Esc.
    useEffect(() =>
    {
        if (!open) return
        function onPointer(e: PointerEvent)
        {
            const t = e.target as Node | null
            if (!t) return
            if (triggerRef.current?.contains(t)) return
            if (panelRef.current?.contains(t)) return
            setOpen(false)
        }
        function onKey(e: KeyboardEvent)
        {
            if (e.key === 'Escape') setOpen(false)
        }
        window.addEventListener('pointerdown', onPointer)
        window.addEventListener('keydown', onKey)
        return () =>
        {
            window.removeEventListener('pointerdown', onPointer)
            window.removeEventListener('keydown', onKey)
        }
    }, [open])

    const swatchHex = value ?? BRAND_DEFAULT_HEX

    return (
        <div
            className={cn('relative inline-flex items-center gap-2', className)}
        >
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-label={ariaLabel ?? 'Выбрать цвет'}
                aria-haspopup="dialog"
                aria-expanded={open}
                className="h-10 min-w-16 rounded-md border border-input bg-card flex items-center gap-2 px-2 cursor-pointer hover:border-primary/60 transition-colors"
            >
                <span
                    aria-hidden
                    className={cn(
                        'size-6 rounded-sm border border-border shrink-0',
                        value === null &&
                            'bg-size-[8px_8px] bg-[linear-gradient(45deg,#9ca3af_25%,transparent_25%),linear-gradient(-45deg,#9ca3af_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#9ca3af_75%),linear-gradient(-45deg,transparent_75%,#9ca3af_75%)]',
                    )}
                    style={
                        value !== null ? { background: swatchHex } : undefined
                    }
                />
                <span className="text-xs text-muted-foreground font-mono">
                    {value ?? '-'}
                </span>
                <ChevronDown
                    aria-hidden
                    className={cn(
                        'size-3 text-muted-foreground transition-transform',
                        open && 'rotate-180',
                    )}
                />
            </button>
            {value !== null ? (
                <button
                    type="button"
                    onClick={() => onChange(null)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                    aria-label="Сбросить цвет"
                    title="Сбросить цвет"
                >
                    Сбросить
                </button>
            ) : null}

            {mounted && open && rect
                ? createPortal(
                      <ColorPickerPopover
                          ref={panelRef}
                          value={value ?? BRAND_DEFAULT_HEX}
                          left={rect.left}
                          top={rect.top}
                          onChange={onChange}
                          onClose={() => setOpen(false)}
                      />,
                      document.body,
                  )
                : null}
        </div>
    )
}

// ─── Popover ───────────────────────────────────────────────────────────────

/**
 * Popover-панель. Открывается со «стартовым» hex, далее ведёт собственный
 * HSV-стейт и пушит каждое изменение наружу через `onChange`. На закрытии
 * пушит финальный цвет в историю (один раз, не на каждый dragmove).
 */
const ColorPickerPopover = function ColorPickerPopoverImpl({
    ref,
    value,
    left,
    top,
    onChange,
    onClose,
}: {
    ref: React.RefObject<HTMLDivElement | null>
    value: string
    left: number
    top: number
    onChange: (next: string) => void
    onClose: () => void
})
{
    const pushHistory = useColorPickerStore((s) => s.pushHistory)
    const history = useColorPickerStore((s) => s.history)
    const palette = useColorPickerStore((s) => s.palette)
    const addToPalette = useColorPickerStore((s) => s.addToPalette)
    const removeFromPalette = useColorPickerStore((s) => s.removeFromPalette)

    // Стартовое HSV - из props.value один раз; дальше source-of-truth внутри.
    const [hsv, setHsv] = useState<HSV>(() =>
    {
        const rgb = hexToRgb(value) ?? { r: 0, g: 0, b: 0 }
        return rgbToHsv(rgb)
    })

    const rgb = useMemo<RGB>(() => hsvToRgb(hsv), [hsv])
    const hex = useMemo(() => rgbToHex(rgb), [rgb])
    const hsl = useMemo(() => rgbToHsl(rgb), [rgb])
    const oklch = useMemo(() => rgbToOklch(rgb), [rgb])

    // Стабилизируем коллбэки и hex через ref, чтобы effect-ы зависели только
    // от hex/что они реально читают, а не пересоздавались на каждый render
    // родителя.
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange
    const pushHistoryRef = useRef(pushHistory)
    pushHistoryRef.current = pushHistory
    const hexRef = useRef(hex)
    hexRef.current = hex

    // Пуш цвета наружу на каждое реальное изменение hex.
    useEffect(() =>
    {
        onChangeRef.current(hex)
    }, [hex])

    // На размонтировании popover-а - пушим финальный цвет в историю один раз.
    useEffect(() =>
    {
        return () =>
        {
            pushHistoryRef.current(hexRef.current)
        }
    }, [])

    const setHue = useCallback((h: number) => setHsv((s) => ({ ...s, h })), [])
    const setSV = useCallback(
        (s: number, v: number) => setHsv((p) => ({ ...p, s, v })),
        [],
    )
    const setFromRgb = useCallback((r: RGB) => setHsv(rgbToHsv(r)), [])

    const isInPalette = palette.includes(hex)

    return (
        <div
            ref={ref}
            role="dialog"
            aria-label="Выбор цвета"
            className="fixed z-110 island-shell rounded-2xl p-3 sm:p-4 flex flex-col gap-3 shadow-2xl w-[min(20rem,calc(100vw-1rem))]"
            style={{ left, top }}
        >
            <header className="flex items-center justify-between">
                <h2 className="font-medium text-sm">Цвет</h2>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть"
                    className="size-7 inline-flex items-center justify-center rounded-md hover:bg-surface text-muted-foreground"
                >
                    <X className="size-4" />
                </button>
            </header>

            <SaturationValueField hsv={hsv} onChange={setSV} />
            <HueSlider hue={hsv.h} onChange={setHue} />

            <FormatInput
                hex={hex}
                rgb={rgb}
                hsl={hsl}
                oklch={oklch}
                onRgb={setFromRgb}
            />

            <SwatchRow
                title="История"
                colors={history}
                currentHex={hex}
                emptyHint="Пока пусто - выбери цвет и он сохранится сюда"
                onPick={(c) =>
                {
                    const r = hexToRgb(c)
                    if (r) setFromRgb(r)
                }}
            />

            <SwatchRow
                title={`Моя палитра (${palette.length}/${COLOR_PALETTE_MAX})`}
                colors={palette}
                currentHex={hex}
                emptyHint="Сохрани сюда часто используемые цвета - кнопкой «+»"
                action={
                    isInPalette ? (
                        <button
                            type="button"
                            onClick={() => removeFromPalette(hex)}
                            className="text-xs text-muted-foreground hover:text-destructive"
                        >
                            Убрать
                        </button>
                    ) : palette.length < COLOR_PALETTE_MAX ? (
                        <button
                            type="button"
                            onClick={() => addToPalette(hex)}
                            className="text-xs inline-flex items-center gap-1 text-primary hover:underline"
                        >
                            <Plus className="size-3" />В палитру
                        </button>
                    ) : null
                }
                onPick={(c) =>
                {
                    const r = hexToRgb(c)
                    if (r) setFromRgb(r)
                }}
                onRemove={(c) => removeFromPalette(c)}
            />

            <div className="flex items-center justify-end">
                <button
                    type="button"
                    onClick={() =>
                    {
                        const r = hexToRgb(BRAND_DEFAULT_HEX)
                        if (r) setFromRgb(r)
                    }}
                    className="text-xs inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    title="Сбросить к дефолтному цвету бренда"
                >
                    <RotateCcw className="size-3" />К дефолту
                </button>
            </div>
        </div>
    )
}

// ─── 2D-поле «saturation × value» ──────────────────────────────────────────

function SaturationValueField({
    hsv,
    onChange,
}: {
    hsv: HSV
    onChange: (s: number, v: number) => void
})
{
    const ref = useRef<HTMLDivElement | null>(null)
    const dragging = useRef<number | null>(null)

    const update = useCallback(
        (clientX: number, clientY: number) =>
        {
            const el = ref.current
            if (!el) return
            const r = el.getBoundingClientRect()
            const x = (clientX - r.left) / r.width
            const y = (clientY - r.top) / r.height
            const s = Math.max(0, Math.min(1, x))
            const v = 1 - Math.max(0, Math.min(1, y))
            onChange(s, v)
        },
        [onChange],
    )

    function onPointerDown(e: React.PointerEvent)
    {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        dragging.current = e.pointerId
        update(e.clientX, e.clientY)
    }
    function onPointerMove(e: React.PointerEvent)
    {
        if (dragging.current !== e.pointerId) return
        update(e.clientX, e.clientY)
    }
    function onPointerUp(e: React.PointerEvent)
    {
        if (dragging.current === e.pointerId) dragging.current = null
        e.currentTarget.releasePointerCapture(e.pointerId)
    }

    // Фон: hue из стейта × горизонтальная белая→hue × вертикальная transparent→чёрная.
    const pureHueHex = useMemo(
        () => rgbToHex(hsvToRgb({ h: hsv.h, s: 1, v: 1 })),
        [hsv.h],
    )

    return (
        <div
            ref={ref}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="relative w-full h-40 sm:h-44 rounded-md cursor-crosshair touch-none select-none overflow-hidden border border-border"
            style={{
                background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pureHueHex})`,
            }}
            role="slider"
            aria-label="Насыщенность и яркость"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hsv.v * 100)}
        >
            <span
                aria-hidden
                className="absolute size-3 rounded-full border-2 border-white shadow pointer-events-none -translate-x-1/2 -translate-y-1/2"
                style={{
                    left: `${hsv.s * 100}%`,
                    top: `${(1 - hsv.v) * 100}%`,
                    background: rgbToHex(hsvToRgb(hsv)),
                }}
            />
        </div>
    )
}

// ─── Слайдер Hue ───────────────────────────────────────────────────────────

function HueSlider({
    hue,
    onChange,
}: {
    hue: number
    onChange: (h: number) => void
})
{
    const ref = useRef<HTMLDivElement | null>(null)
    const dragging = useRef<number | null>(null)

    const update = useCallback(
        (clientX: number) =>
        {
            const el = ref.current
            if (!el) return
            const r = el.getBoundingClientRect()
            const x = (clientX - r.left) / r.width
            onChange(Math.max(0, Math.min(1, x)) * 360)
        },
        [onChange],
    )

    function onPointerDown(e: React.PointerEvent)
    {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        dragging.current = e.pointerId
        update(e.clientX)
    }
    function onPointerMove(e: React.PointerEvent)
    {
        if (dragging.current !== e.pointerId) return
        update(e.clientX)
    }
    function onPointerUp(e: React.PointerEvent)
    {
        if (dragging.current === e.pointerId) dragging.current = null
        e.currentTarget.releasePointerCapture(e.pointerId)
    }

    return (
        <div
            ref={ref}
            role="slider"
            aria-label="Оттенок (hue)"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hue)}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="relative w-full h-4 rounded-full cursor-pointer touch-none select-none border border-border"
            style={{
                background:
                    'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
            }}
        >
            <span
                aria-hidden
                className="absolute top-1/2 size-4 rounded-full border-2 border-white shadow pointer-events-none -translate-x-1/2 -translate-y-1/2"
                style={{
                    left: `${(hue / 360) * 100}%`,
                    background: rgbToHex(hsvToRgb({ h: hue, s: 1, v: 1 })),
                }}
            />
        </div>
    )
}

// ─── Ввод цвета в одном из форматов ─────────────────────────────────────────

function FormatInput({
    hex,
    rgb,
    hsl,
    oklch,
    onRgb,
}: {
    hex: string
    rgb: RGB
    hsl: { h: number; s: number; l: number }
    oklch: { l: number; c: number; h: number }
    onRgb: (r: RGB) => void
})
{
    const [format, setFormat] = useState<Format>('hex')
    const display = useMemo(() =>
    {
        switch (format)
        {
            case 'hex':
                return hex
            case 'rgb':
                return formatRgbString(rgb)
            case 'hsl':
                return formatHslString(hsl)
            case 'oklch':
                return formatOklchString(oklch)
        }
    }, [format, hex, rgb, hsl, oklch])

    // Локальный editing-стейт чтобы не дёргать onChange на каждом нажатии и
    // не сбрасывать каретку посередине ввода.
    const [draft, setDraft] = useState<string | null>(null)
    const [error, setError] = useState(false)
    const editing = draft !== null

    function commit()
    {
        if (draft === null) return
        const parsed = parseColor(draft)
        if (parsed)
        {
            onRgb(parsed)
            setError(false)
        }
        else
        {
            setError(true)
        }
        setDraft(null)
    }

    return (
        <div className="flex flex-col gap-2">
            <div role="tablist" className="flex gap-1 flex-wrap">
                {FORMATS.map((f) => (
                    <button
                        key={f.id}
                        type="button"
                        role="tab"
                        aria-selected={format === f.id}
                        onClick={() =>
                        {
                            setFormat(f.id)
                            setDraft(null)
                            setError(false)
                        }}
                        className={cn(
                            'h-7 px-2.5 rounded text-xs transition-colors',
                            format === f.id
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:bg-surface',
                        )}
                    >
                        {f.label}
                    </button>
                ))}
            </div>
            <input
                type="text"
                value={editing ? draft : display}
                onChange={(e) =>
                {
                    setDraft(e.target.value)
                    setError(false)
                }}
                onBlur={commit}
                onKeyDown={(e) =>
                {
                    if (e.key === 'Enter')
                    {
                        commit()
                        ;(e.target as HTMLInputElement).blur()
                    }
                    if (e.key === 'Escape')
                    {
                        setDraft(null)
                        setError(false)
                        ;(e.target as HTMLInputElement).blur()
                    }
                }}
                spellCheck={false}
                aria-invalid={error}
                className={cn(
                    'h-9 w-full rounded-md border bg-card px-3 text-xs font-mono outline-none transition-colors focus:border-primary',
                    error ? 'border-destructive' : 'border-input',
                )}
            />
        </div>
    )
}

// ─── Ряд свотчей (история / палитра) ───────────────────────────────────────

function SwatchRow({
    title,
    colors,
    currentHex,
    emptyHint,
    action,
    onPick,
    onRemove,
}: {
    title: string
    colors: ReadonlyArray<string>
    currentHex: string
    emptyHint: string
    action?: React.ReactNode
    onPick: (hex: string) => void
    onRemove?: (hex: string) => void
})
{
    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
                <span>{title}</span>
                {action}
            </div>
            {colors.length === 0 ? (
                <div className="text-xs text-muted-foreground">{emptyHint}</div>
            ) : (
                <div className="grid grid-cols-6 gap-1.5">
                    {colors.map((c) =>
                    {
                        const isCurrent =
                            c.toLowerCase() === currentHex.toLowerCase()
                        return (
                            <div key={c} className="relative group">
                                <button
                                    type="button"
                                    onClick={() => onPick(c)}
                                    className={cn(
                                        'size-7 rounded-md border w-full transition-transform hover:scale-110',
                                        isCurrent
                                            ? 'border-primary ring-2 ring-primary/30'
                                            : 'border-border',
                                    )}
                                    style={{ background: c }}
                                    aria-label={`Выбрать ${c}`}
                                    title={c}
                                />
                                {onRemove ? (
                                    <button
                                        type="button"
                                        onClick={(e) =>
                                        {
                                            e.stopPropagation()
                                            onRemove(c)
                                        }}
                                        className="absolute -top-1 -right-1 size-4 rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                                        aria-label={`Убрать ${c} из палитры`}
                                    >
                                        <X className="size-2.5" />
                                    </button>
                                ) : null}
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
