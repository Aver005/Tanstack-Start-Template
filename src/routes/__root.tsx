import {
    HeadContent,
    Scripts,
    createRootRouteWithContext,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { NuqsAdapter } from 'nuqs/adapters/tanstack-router'

import TanStackQueryDevtools from '@/app/tanstack-query/devtools'
import { ANTI_FOUC_SCRIPT } from '@/shared/lib/theme.ts'
import { ThemeProvider } from '@/app/providers/theme-provider.tsx'
import {
    seo,
    SITE_THEME_COLOR_DARK,
    SITE_THEME_COLOR_LIGHT,
} from '@/shared/lib/seo.ts'

import appCss from '@/styles.css?url'

import type { QueryClient } from '@tanstack/react-query'

interface MyRouterContext
{
    queryClient: QueryClient
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
    head: () => ({
        meta: [
            { charSet: 'utf-8' },
            {
                name: 'viewport',
                content:
                    'width=device-width, initial-scale=1, viewport-fit=cover',
            },
            {
                httpEquiv: 'Content-Language',
                content: 'ru',
            },
            { name: 'color-scheme', content: 'light dark' },
            {
                name: 'theme-color',
                media: '(prefers-color-scheme: light)',
                content: SITE_THEME_COLOR_LIGHT,
            },
            {
                name: 'theme-color',
                media: '(prefers-color-scheme: dark)',
                content: SITE_THEME_COLOR_DARK,
            },
            ...seo(),
        ],
        links: [
            { rel: 'stylesheet', href: appCss },
            { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
            {
                rel: 'icon',
                type: 'image/png',
                sizes: '192x192',
                href: '/logo192.png',
            },
            {
                rel: 'icon',
                type: 'image/png',
                sizes: '512x512',
                href: '/logo512.png',
            },
            { rel: 'apple-touch-icon', href: '/logo192.png' },
            { rel: 'manifest', href: '/manifest.json' },
        ],
    }),
    shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode })
{
    return (
        <html lang="ru" suppressHydrationWarning>
            <head>
                {/* Anti-FOUC: ставим dark-класс на <html> синхронно до первого пейнта,
            до загрузки React. Без этого пользователь с тёмной системой видит
            вспышку светлой темы при каждом SSR-рендере. */}
                <script
                    dangerouslySetInnerHTML={{ __html: ANTI_FOUC_SCRIPT }}
                />
                <HeadContent />
            </head>
            <body>
                <ThemeProvider>
                    <NuqsAdapter>{children}</NuqsAdapter>
                </ThemeProvider>
                <TanStackDevtools
                    config={{
                        position: 'bottom-right',
                    }}
                    plugins={[
                        {
                            name: 'Tanstack Router',
                            render: <TanStackRouterDevtoolsPanel />,
                        },
                        TanStackQueryDevtools,
                    ]}
                />
                <Scripts />
            </body>
        </html>
    )
}
