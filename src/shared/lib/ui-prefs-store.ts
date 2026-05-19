import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Локальные UI-настройки пользователя, не требующие синхронизации между
 * устройствами. Хранятся в localStorage. Сейчас содержат единственный флаг:
 * `optimisticEnabled` - включает оптимистичные обновления через
 * `useOptimisticMutation`.
 */

const STORAGE_KEY = 'ota-ui-prefs'

type UiPrefsState =
{
    /** Оптимистичные обновления react-query: писать в кэш до ответа сервера. */
    optimisticEnabled: boolean
    setOptimisticEnabled: (v: boolean) => void
    toggleOptimistic: () => void
}

export const useUiPrefs = create<UiPrefsState>()(
    persist(
        (set) => ({
            optimisticEnabled: true,
            setOptimisticEnabled: (v) => set({ optimisticEnabled: v }),
            toggleOptimistic: () =>
                set((s) => ({ optimisticEnabled: !s.optimisticEnabled })),
        }),
        {
            name: STORAGE_KEY,
            partialize: (s) => ({ optimisticEnabled: s.optimisticEnabled }),
        },
    ),
)
