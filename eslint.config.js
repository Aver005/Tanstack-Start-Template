//  @ts-check

import { tanstackConfig } from '@tanstack/eslint-config'
import dropEmDash from 'eslint-plugin-drop-em-dash'
import { createNodeResolver } from 'eslint-plugin-import-x'

/**
 * FSD layer-direction guard.
 *
 * Слои сверху вниз: app → routes → widgets → features → entities → shared.
 * Импорт разрешён только из слоёв НИЖЕ своего.
 *
 * Семантика `import/no-restricted-paths`:
 *   target — файл, который ИМПОРТИРУЕТ (= где находится сама строка `import`)
 *   from   — пути, импортировать ИЗ которых этому файлу запрещено
 *
 * Поэтому правила для FSD: «файлам слоя L нельзя импортировать из слоёв
 * ВЫШЕ L». app — самый верхний, поэтому правил для него нет.
 *
 * Исключение: `src/routes/__root.tsx` — корневой документ TanStack Router,
 * который обязан подцепить ThemeProvider и tanstack-query devtools из `app/`.
 * По file-routing convention он живёт в `routes/`, но по сути это app-init.
 * Поэтому правило для него отключено в отдельной секции ниже.
 */
const fsdLayerGuard =
{
    'import/no-restricted-paths':
    [
        'error',
        {
            zones:
            [
                {
                    target: './src/routes',
                    from: ['./src/app'],
                    message:
                        'FSD: routes/ не может импортировать из app/ — app выше по иерархии.',
                },
                {
                    target: './src/widgets',
                    from: ['./src/app', './src/routes'],
                    message:
                        'FSD: widgets/ не может импортировать из app/ или routes/ — это слои выше.',
                },
                {
                    target: './src/features',
                    from: ['./src/app', './src/routes', './src/widgets'],
                    message:
                        'FSD: features/ не может импортировать из app/routes/widgets/ — это слои выше.',
                },
                {
                    target: './src/entities',
                    from:
                    [
                        './src/app',
                        './src/routes',
                        './src/widgets',
                        './src/features',
                    ],
                    message:
                        'FSD: entities/ не может импортировать из app/routes/widgets/features/ — это слои выше.',
                },
                {
                    target: './src/shared',
                    from:
                    [
                        './src/app',
                        './src/routes',
                        './src/widgets',
                        './src/features',
                        './src/entities',
                    ],
                    message:
                        'FSD: shared/ — самый нижний слой, не может импортировать ни из чего выше; бизнес-логика здесь запрещена.',
                },
            ],
        },
    ],
}

/**
 * Резолвер с поддержкой tsconfig paths (`@/*` → `./src/*`).
 * Без него `import/no-restricted-paths` не понимает алиасы и не ловит
 * нарушения вида `import x from '@/widgets/...'` из нижнего слоя.
 */
const tsPathResolver = createNodeResolver({
    extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json'],
    tsconfig: { configFile: './tsconfig.json' },
})

export default [
    ...tanstackConfig,
    {
        plugins: { 'drop-em-dash': dropEmDash },
        settings: {
            'import-x/resolver-next': [tsPathResolver],
        },
        rules: {
            'import/no-cycle': 'off',
            'import/order': 'off',
            'sort-imports': 'off',
            '@typescript-eslint/array-type': 'off',
            '@typescript-eslint/require-await': 'off',
            'pnpm/json-enforce-catalog': 'off',
            'drop-em-dash/drop-em-dash': 'warn',
            ...fsdLayerGuard,
        },
    },
    {
        // __root.tsx по file-routing convention живёт в routes/, но по сути
        // это app-init: подцепляет ThemeProvider и devtools. Снимаем для него
        // layer-guard, чтобы он мог импортировать из @/app/*.
        files: ['src/routes/__root.tsx'],
        rules: {
            'import/no-restricted-paths': 'off',
        },
    },
    {
        ignores: ['eslint.config.js', 'prettier.config.js'],
    },
]
