import { Link, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_authed/admin/')({
    head: () => ({ meta: [{ title: 'Админка' }] }),
    component: AdminHome,
})

const sections: Array<{
    to: '/admin/users' | '/admin/oidc-providers'
    title: string
    description: string
}> =
[
    {
        to: '/admin/users',
        title: 'Пользователи',
        description:
            'Создавать и редактировать пользователей, менять роли и блокировать',
    },
    {
        to: '/admin/oidc-providers',
        title: 'SSO-провайдеры',
        description:
            'OIDC-кнопки на /login: Keycloak / Google / Yandex и т.п. через openid-client',
    },
]

function AdminHome()
{
    return (
        <div className="flex flex-col gap-3 max-w-3xl mx-auto w-full">
            <h1 className="display-title text-2xl mb-2">Управление</h1>
            {sections.map((s) => (
                <Link
                    key={s.to}
                    to={s.to}
                    className="island-shell rounded-2xl p-4 hover:scale-[1.005] transition-transform"
                >
                    <div className="font-medium">{s.title}</div>
                    <div className="text-sm text-muted-foreground mt-0.5">
                        {s.description}
                    </div>
                </Link>
            ))}
        </div>
    )
}
