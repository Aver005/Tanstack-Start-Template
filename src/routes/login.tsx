import { useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'

import { loginFn, meFn } from '@/shared/auth/server-fns.ts'
import { ThemeToggle } from '@/shared/ui/theme-toggle.tsx'
import {
    listEnabledOidcProvidersFn,
    OidcProviderQueryKeys,
} from '@/entities/oidc-provider'
import { seo } from '@/shared/lib/seo.ts'

const ssoErrorMessages: Record<string, string> =
{
    sso_state_missing: 'Сессия SSO истекла, попробуйте ещё раз.',
    sso_provider_disabled: 'Этот SSO-провайдер сейчас отключён.',
    sso_token_exchange_failed: 'Провайдер отклонил запрос. Повторите вход.',
    sso_missing_claims: 'Провайдер не вернул email - нечего привязать.',
    sso_user_blocked: 'Аккаунт заблокирован.',
    sso_link_failed: 'Не удалось связать SSO с аккаунтом.',
}

const searchSchema = z.object({
    sso_error: z.string().optional(),
    returnTo: z.string().optional(),
})

export const Route = createFileRoute('/login')({
    validateSearch: searchSchema,
    beforeLoad: async () =>
    {
        const user = await meFn()
        if (user) throw redirect({ to: '/' })
    },
    head: () => ({
        meta: seo({
            title: 'Вход',
            description:
                'Войти в приложение. Поддержка email-пароль и SSO (Keycloak, Google, Yandex и любые OIDC-провайдеры).',
        }),
    }),
    component: LoginPage,
})

function LoginPage()
{
    const { sso_error, returnTo } = Route.useSearch()
    const router = useRouter()
    const [identifier, setIdentifier] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState<string | null>(
        sso_error ? (ssoErrorMessages[sso_error] ?? 'Ошибка SSO') : null,
    )
    const [pending, setPending] = useState(false)

    const providersQuery = useQuery({
        queryKey: OidcProviderQueryKeys.ENABLED,
        queryFn: () => listEnabledOidcProvidersFn(),
    })
    const providers = providersQuery.data ?? []

    async function onSubmit(event: React.FormEvent<HTMLFormElement>)
    {
        event.preventDefault()
        if (pending) return
        setError(null)
        setPending(true)
        try
        {
            await loginFn({ data: { identifier, password } })
            await router.invalidate()
            await router.navigate({ to: '/' })
        }
        catch (err)
        {
            setError(err instanceof Error ? err.message : 'Не удалось войти')
            setPending(false)
        }
    }

    function ssoHref(providerSlug: string): string
    {
        const params = new URLSearchParams()
        if (returnTo) params.set('returnTo', returnTo)
        const qs = params.toString()
        return `/api/auth/oidc/login/${providerSlug}${qs ? `?${qs}` : ''}`
    }

    return (
        <div className="min-h-dvh flex items-center justify-center p-4 relative">
            <div className="absolute top-3 right-3">
                <ThemeToggle />
            </div>
            <div className="island-shell rounded-2xl p-6 sm:p-8 w-full max-w-sm flex flex-col gap-4">
                <div>
                    <div className="island-kicker">App</div>
                    <h1 className="display-title text-2xl mt-1">Вход</h1>
                </div>

                <form onSubmit={onSubmit} className="flex flex-col gap-4">
                    <label className="flex flex-col gap-1.5 text-sm">
                        <span className="text-muted-foreground">
                            Email или логин
                        </span>
                        <input
                            type="text"
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            required
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            autoFocus
                            className="rounded-md border border-input bg-card px-3 py-2 outline-none focus:border-primary"
                        />
                    </label>

                    <label className="flex flex-col gap-1.5 text-sm">
                        <span className="text-muted-foreground">Пароль</span>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            autoComplete="current-password"
                            className="rounded-md border border-input bg-card px-3 py-2 outline-none focus:border-primary"
                        />
                    </label>

                    {error ? (
                        <div
                            role="alert"
                            className="text-sm text-destructive bg-[color-mix(in_oklab,var(--destructive)_8%,transparent)] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] rounded-md px-3 py-2"
                        >
                            {error}
                        </div>
                    ) : null}

                    <button
                        type="submit"
                        disabled={pending}
                        className="mt-2 rounded-md bg-primary text-primary-foreground py-2.5 font-medium hover:bg-(--primary-hover) disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        {pending ? 'Входим…' : 'Войти'}
                    </button>
                </form>

                {providers.length > 0 ? (
                    <>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground my-1">
                            <span className="h-px flex-1 bg-border" />
                            или
                            <span className="h-px flex-1 bg-border" />
                        </div>
                        <div className="flex flex-col gap-2">
                            {providers.map((p) => (
                                <a
                                    key={p.id}
                                    href={ssoHref(p.providerId)}
                                    className="rounded-md border border-primary text-primary hover:bg-primary/10 font-medium py-2.5 text-center transition-colors"
                                >
                                    Войти через {p.providerName}
                                </a>
                            ))}
                        </div>
                    </>
                ) : null}
            </div>
        </div>
    )
}
