/**
 * Конверсии и парсеры цветов для кастомного пикера.
 *
 * Внутреннее представление, с которым работает пикер - HSV (H ∈ [0,360),
 * S, V ∈ [0,1]): оно удобнее всего для 2D-квадрата «saturation × value»
 * и hue-слайдера. RGB используется как «общий язык» между форматами,
 * HSL и OKLCH - только для отображения и ручного ввода.
 *
 * Контракт хранения наружу (БД, форма, проп компонента) - `#RRGGBB`.
 * Прозрачность нативно не поддерживается схемой PG; парсеры её игнорируют.
 */

export type RGB = { r: number; g: number; b: number }
export type HSV = { h: number; s: number; v: number }
export type HSL = { h: number; s: number; l: number }
export type OKLCH = { l: number; c: number; h: number }

// ─── HEX ↔ RGB ──────────────────────────────────────────────────────────────

export function hexToRgb(hex: string): RGB | null
{
    const s = hex.trim().replace(/^#/, '')
    if (!/^[0-9a-fA-F]+$/.test(s)) return null
    if (s.length === 3)
    {
        const r = parseInt(s[0]! + s[0], 16)
        const g = parseInt(s[1]! + s[1], 16)
        const b = parseInt(s[2]! + s[2], 16)
        return { r, g, b }
    }
    if (s.length === 6)
    {
        return {
            r: parseInt(s.slice(0, 2), 16),
            g: parseInt(s.slice(2, 4), 16),
            b: parseInt(s.slice(4, 6), 16),
        }
    }
    if (s.length === 8)
    {
        // RRGGBBAA - alpha игнорируем.
        return {
            r: parseInt(s.slice(0, 2), 16),
            g: parseInt(s.slice(2, 4), 16),
            b: parseInt(s.slice(4, 6), 16),
        }
    }
    return null
}

export function rgbToHex({ r, g, b }: RGB): string
{
    const h = (n: number) => clamp255(n).toString(16).padStart(2, '0')
    return `#${h(r)}${h(g)}${h(b)}`
}

function clamp255(n: number): number
{
    return Math.max(0, Math.min(255, Math.round(n)))
}

function clamp01(n: number): number
{
    return Math.max(0, Math.min(1, n))
}

// ─── RGB ↔ HSV ──────────────────────────────────────────────────────────────

export function rgbToHsv({ r, g, b }: RGB): HSV
{
    const R = r / 255
    const G = g / 255
    const B = b / 255
    const max = Math.max(R, G, B)
    const min = Math.min(R, G, B)
    const d = max - min
    let h = 0
    if (d !== 0)
    {
        if (max === R) h = ((G - B) / d) % 6
        else if (max === G) h = (B - R) / d + 2
        else h = (R - G) / d + 4
        h *= 60
        if (h < 0) h += 360
    }
    const s = max === 0 ? 0 : d / max
    return { h, s, v: max }
}

export function hsvToRgb({ h, s, v }: HSV): RGB
{
    const C = v * s
    const Hp = (((h % 360) + 360) % 360) / 60
    const X = C * (1 - Math.abs((Hp % 2) - 1))
    let r1 = 0
    let g1 = 0
    let b1 = 0
    if (Hp < 1)
    {
        r1 = C
        g1 = X
    }
    else if (Hp < 2)
    {
        r1 = X
        g1 = C
    }
    else if (Hp < 3)
    {
        g1 = C
        b1 = X
    }
    else if (Hp < 4)
    {
        g1 = X
        b1 = C
    }
    else if (Hp < 5)
    {
        r1 = X
        b1 = C
    }
    else
    {
        r1 = C
        b1 = X
    }
    const m = v - C
    return {
        r: clamp255((r1 + m) * 255),
        g: clamp255((g1 + m) * 255),
        b: clamp255((b1 + m) * 255),
    }
}

// ─── RGB ↔ HSL ──────────────────────────────────────────────────────────────

export function rgbToHsl({ r, g, b }: RGB): HSL
{
    const R = r / 255
    const G = g / 255
    const B = b / 255
    const max = Math.max(R, G, B)
    const min = Math.min(R, G, B)
    const l = (max + min) / 2
    let h = 0
    let s = 0
    const d = max - min
    if (d !== 0)
    {
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
        if (max === R) h = ((G - B) / d) % 6
        else if (max === G) h = (B - R) / d + 2
        else h = (R - G) / d + 4
        h *= 60
        if (h < 0) h += 360
    }
    return { h, s, l }
}

function hslToRgb({ h, s, l }: HSL): RGB
{
    const C = (1 - Math.abs(2 * l - 1)) * s
    const Hp = (((h % 360) + 360) % 360) / 60
    const X = C * (1 - Math.abs((Hp % 2) - 1))
    let r1 = 0
    let g1 = 0
    let b1 = 0
    if (Hp < 1)
    {
        r1 = C
        g1 = X
    }
    else if (Hp < 2)
    {
        r1 = X
        g1 = C
    }
    else if (Hp < 3)
    {
        g1 = C
        b1 = X
    }
    else if (Hp < 4)
    {
        g1 = X
        b1 = C
    }
    else if (Hp < 5)
    {
        r1 = X
        b1 = C
    }
    else
    {
        r1 = C
        b1 = X
    }
    const m = l - C / 2
    return {
        r: clamp255((r1 + m) * 255),
        g: clamp255((g1 + m) * 255),
        b: clamp255((b1 + m) * 255),
    }
}

// ─── sRGB ↔ OKLab ↔ OKLCh ───────────────────────────────────────────────────
// Источник матриц: https://bottosson.github.io/posts/oklab/

function srgbToLinear(c: number): number
{
    const x = c / 255
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
}

function linearToSrgb(c: number): number
{
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
    return clamp255(v * 255)
}

export function rgbToOklch({ r, g, b }: RGB): OKLCH
{
    const lR = srgbToLinear(r)
    const lG = srgbToLinear(g)
    const lB = srgbToLinear(b)
    const l = 0.4122214708 * lR + 0.5363325363 * lG + 0.0514459929 * lB
    const m = 0.2119034982 * lR + 0.6806995451 * lG + 0.1073969566 * lB
    const s = 0.0883024619 * lR + 0.2817188376 * lG + 0.6299787005 * lB
    const l_ = Math.cbrt(l)
    const m_ = Math.cbrt(m)
    const s_ = Math.cbrt(s)
    const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
    const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
    const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
    const C = Math.sqrt(a * a + bb * bb)
    let h = (Math.atan2(bb, a) * 180) / Math.PI
    if (h < 0) h += 360
    return { l: L, c: C, h }
}

function oklchToRgb({ l: L, c: C, h }: OKLCH): RGB
{
    const hRad = (h * Math.PI) / 180
    const a = C * Math.cos(hRad)
    const b = C * Math.sin(hRad)
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b
    const s_ = L - 0.0894841775 * a - 1.291_485_548 * b
    const lLin = l_ * l_ * l_
    const mLin = m_ * m_ * m_
    const sLin = s_ * s_ * s_
    const r = 4.0767416621 * lLin - 3.3077115913 * mLin + 0.2309699292 * sLin
    const g = -1.2684380046 * lLin + 2.6097574011 * mLin - 0.3413193965 * sLin
    const bb = -0.0041960863 * lLin - 0.7034186147 * mLin + 1.707_614_701 * sLin
    return {
        r: linearToSrgb(clamp01(r)),
        g: linearToSrgb(clamp01(g)),
        b: linearToSrgb(clamp01(bb)),
    }
}

// ─── Форматтеры (canonical человекочитаемые строки) ────────────────────────

export function formatRgbString(rgb: RGB): string
{
    return `rgb(${clamp255(rgb.r)}, ${clamp255(rgb.g)}, ${clamp255(rgb.b)})`
}

export function formatHslString(hsl: HSL): string
{
    const h = Math.round(hsl.h)
    const s = Math.round(hsl.s * 100)
    const l = Math.round(hsl.l * 100)
    return `hsl(${h}, ${s}%, ${l}%)`
}

export function formatOklchString(oklch: OKLCH): string
{
    const l = (oklch.l * 100).toFixed(1)
    const c = oklch.c.toFixed(3)
    const h = oklch.h.toFixed(1)
    return `oklch(${l}% ${c} ${h})`
}

// ─── Универсальный парсер ───────────────────────────────────────────────────

/**
 * Принимает любую из форм: `#hex`, `rgb()`/`rgba()`, `hsl()`/`hsla()`,
 * `oklch()` (с процентами или 0–1 для L). Возвращает RGB или null если
 * формат не распознан / значения вне диапазона.
 */
export function parseColor(input: string): RGB | null
{
    const s = input.trim().toLowerCase()
    if (!s) return null

    // hex
    if (s.startsWith('#') || /^[0-9a-f]{3,8}$/.test(s))
    {
        return hexToRgb(s)
    }

    // rgb(...) / rgba(...)
    const rgbMatch = s.match(
        /^rgba?\(\s*([0-9.]+%?)\s*[, ]\s*([0-9.]+%?)\s*[, ]\s*([0-9.]+%?)\s*(?:[, /]\s*[0-9.]+%?)?\s*\)$/,
    )
    if (rgbMatch)
    {
        const r = parseRgbChan(rgbMatch[1]!)
        const g = parseRgbChan(rgbMatch[2]!)
        const b = parseRgbChan(rgbMatch[3]!)
        if (r === null || g === null || b === null) return null
        return { r, g, b }
    }

    // hsl(...) / hsla(...)
    const hslMatch = s.match(
        /^hsla?\(\s*([0-9.]+)(?:deg)?\s*[, ]\s*([0-9.]+)%?\s*[, ]\s*([0-9.]+)%?\s*(?:[, /]\s*[0-9.]+%?)?\s*\)$/,
    )
    if (hslMatch)
    {
        const h = Number(hslMatch[1])
        const s2 = Number(hslMatch[2]) / 100
        const l = Number(hslMatch[3]) / 100
        if (!Number.isFinite(h) || !Number.isFinite(s2) || !Number.isFinite(l))
            return null
        return hslToRgb({ h, s: clamp01(s2), l: clamp01(l) })
    }

    // oklch(L C H)  - L может быть процентом или 0..1, разделители - пробел
    // (CSS-spec) или запятая (мягкая совместимость).
    const oklchMatch = s.match(
        /^oklch\(\s*([0-9.]+%?)\s*[, ]\s*([0-9.]+)\s*[, ]\s*([0-9.]+)(?:deg)?\s*(?:[, /]\s*[0-9.]+%?)?\s*\)$/,
    )
    if (oklchMatch)
    {
        const rawL = oklchMatch[1]!
        const L = rawL.endsWith('%')
            ? Number(rawL.slice(0, -1)) / 100
            : Number(rawL)
        const C = Number(oklchMatch[2])
        const H = Number(oklchMatch[3])
        if (!Number.isFinite(L) || !Number.isFinite(C) || !Number.isFinite(H))
            return null
        return oklchToRgb({ l: clamp01(L), c: Math.max(0, C), h: H })
    }

    return null
}

function parseRgbChan(s: string): number | null
{
    if (s.endsWith('%'))
    {
        const v = Number(s.slice(0, -1))
        if (!Number.isFinite(v)) return null
        return clamp255((v / 100) * 255)
    }
    const v = Number(s)
    if (!Number.isFinite(v)) return null
    return clamp255(v)
}
