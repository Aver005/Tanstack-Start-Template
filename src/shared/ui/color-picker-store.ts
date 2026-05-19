import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Сохраняемое состояние кастомного пикера цвета.
 *
 * - `history` - последние выбранные цвета, max 6. Самый свежий - в начале.
 *   Дубли удаляются, новый кладётся в head.
 * - `palette` - пользовательские слоты, max 12. Это «пин» - пользователь
 *   сам решает, что туда положить. Дубли отсекаются.
 *
 * Хранение - localStorage через zustand-persist; ключ один на всё приложение
 * (`ota-color-picker`), чтобы один и тот же набор открывался во всех формах.
 *
 * Цвета хранятся в `#RRGGBB` (нижний регистр), чтобы избежать «два разных
 * слота для одного цвета только из-за регистра».
 */

const STORAGE_KEY = 'ota-color-picker'
const HISTORY_MAX = 6
const PALETTE_MAX = 12

export type ColorPickerStore =
{
    history: ReadonlyArray<string>
    palette: ReadonlyArray<string>
    pushHistory: (hex: string) => void
    addToPalette: (hex: string) => void
    removeFromPalette: (hex: string) => void
}

function normalize(hex: string): string
{
    return hex.toLowerCase()
}

export const useColorPickerStore = create<ColorPickerStore>()(
    persist(
        (set) => ({
            history: [],
            palette: [],
            pushHistory: (hex) =>
                set((s) =>
                {
                    const norm = normalize(hex)
                    const next = [norm, ...s.history.filter((c) => c !== norm)]
                    return { history: next.slice(0, HISTORY_MAX) }
                }),
            addToPalette: (hex) =>
                set((s) =>
                {
                    const norm = normalize(hex)
                    if (s.palette.includes(norm)) return s
                    return {
                        palette: [...s.palette, norm].slice(0, PALETTE_MAX),
                    }
                }),
            removeFromPalette: (hex) =>
                set((s) =>
                {
                    const norm = normalize(hex)
                    return {
                        palette: s.palette.filter((c) => c !== norm),
                    }
                }),
        }),
        {
            name: STORAGE_KEY,
            // Сохраняем только данные, не функции (defaults в zustand-persist).
            partialize: (s) => ({ history: s.history, palette: s.palette }),
        },
    ),
)

export const COLOR_PALETTE_MAX = PALETTE_MAX
