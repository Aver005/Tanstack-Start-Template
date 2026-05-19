/**
 * Хелпер для head() в роутерах TanStack Start.
 * Собирает meta-теги (title / description / Open Graph / Twitter / robots)
 * на базе единого «бренд-конфига» из этого же файла.
 *
 * Использование:
 *
 *     export const Route = createFileRoute('/path')({
 *         head: () => ({ meta: seo({ title: 'Команды' }) }),
 *         component: PageComponent,
 *     })
 *
 * Эти значения подменяются скриптом scripts/setup.ts.
 */

export const SITE_NAME = 'App'

export const SITE_DESCRIPTION = 'Описание приложения.'

export const SITE_KEYWORDS = ['app'].join(', ')

/** Цвет для <meta name="theme-color"> - приближённый hex к oklch(0.5366 0.2574 270.85). */
export const SITE_THEME_COLOR_LIGHT = '#5b3fe6'
/** Чуть светлее для тёмной темы - соответствует --primary в .dark. */
export const SITE_THEME_COLOR_DARK = '#a48cff'

/** Дефолтная картинка превью (используем существующий logo512.png). */
export const SITE_OG_IMAGE = '/logo512.png'

export interface SeoOptions
{
    /** Заголовок страницы (без суффикса). `undefined` - используется только SITE_NAME. */
    title?: string
    /** Описание страницы, fallback - SITE_DESCRIPTION. */
    description?: string
    /** Кастомный набор ключевых слов через запятую. */
    keywords?: string
    /** Полный путь / абсолютный URL картинки для og:image и twitter:image. */
    image?: string
    /** Запретить индексирование (служебные / приватные страницы). */
    noindex?: boolean
}

type MetaTag =
    | { title: string }
    | { name: string; content: string }
    | { property: string; content: string }

export function seo(opts: SeoOptions = {}): Array<MetaTag>
{
    const title = opts.title ? `${opts.title} · ${SITE_NAME}` : SITE_NAME
    const description = opts.description ?? SITE_DESCRIPTION
    const keywords = opts.keywords ?? SITE_KEYWORDS
    const image = opts.image ?? SITE_OG_IMAGE
    const robots = opts.noindex ? 'noindex, nofollow' : 'index, follow'

    return [
        { title },
        { name: 'description', content: description },
        { name: 'keywords', content: keywords },
        { name: 'robots', content: robots },
        { name: 'application-name', content: SITE_NAME },
        { name: 'apple-mobile-web-app-title', content: SITE_NAME },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'format-detection', content: 'telephone=no' },

        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: SITE_NAME },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:locale', content: 'ru_RU' },
        { property: 'og:image', content: image },

        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image', content: image },
    ]
}
