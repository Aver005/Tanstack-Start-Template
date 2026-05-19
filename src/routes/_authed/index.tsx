import { createFileRoute } from '@tanstack/react-router'

import { seo } from '@/shared/lib/seo.ts'

export const Route = createFileRoute('/_authed/')({
    head: () => ({ meta: seo({ title: 'Главная' }) }),
    component: HomePage,
})

function HomePage()
{
    const { user } = Route.useRouteContext()
    return (
        <div className="flex flex-col gap-4 max-w-3xl mx-auto w-full">
            <div className="island-shell rounded-2xl p-6">
                <h1 className="display-title text-2xl mb-2">
                    Привет, {user.fullName ?? user.email}!
                </h1>
                <p className="text-sm text-muted-foreground">
                    Это стартовая страница шаблона. Замените её содержимым своей
                    бизнес-логики. Каркас уже включает: auth (email + OIDC SSO),
                    тёмную тему, FSD-структуру, линтер, форматтер, миграции
                    Drizzle и админ-разделы для пользователей и SSO-провайдеров.
                </p>
            </div>

            {user.role === 'admin' ? (
                <div className="island-shell rounded-2xl p-6">
                    <h2 className="font-medium">У вас роль администратора</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        Зайдите в раздел «Админка» в боковом меню, чтобы
                        управлять пользователями и SSO-провайдерами.
                    </p>
                </div>
            ) : null}
        </div>
    )
}
