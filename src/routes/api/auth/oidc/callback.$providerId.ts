import { createFileRoute } from '@tanstack/react-router'
import * as oidc from 'openid-client'

import { findEnabledOidcProviderByProviderId } from '@/entities/oidc-provider'
import {
    buildRedirectUri,
    clearOidcStateCookie,
    getOidcConfig,
    linkOrCreateUserByOidcClaims,
    readOidcStateCookie,
} from '@/features/sso-auth'
import {
    readClientIp,
    readUserAgent,
    setSessionCookie,
} from '@/shared/auth/cookie.ts'
import { createSession } from '@/shared/auth/session.ts'

/**
 * Извлекаем отображаемое имя из id_token claims.
 *
 * Порядок приоритетов:
 *  1. `name` - стандартный full-name claim (OIDC profile scope)
 *  2. `given_name` + `family_name` - Keycloak часто отдаёт раздельно
 *  3. `preferred_username` - Keycloak username как последний резерв
 */
function extractFullName(
    claims: Record<string, unknown> | undefined,
): string | null
{
    if (typeof claims?.name === 'string' && claims.name.trim())
        return claims.name.trim()

    const given =
        typeof claims?.given_name === 'string' ? claims.given_name.trim() : ''
    const family =
        typeof claims?.family_name === 'string' ? claims.family_name.trim() : ''
    const combined = [given, family].filter(Boolean).join(' ')
    if (combined) return combined

    if (
        typeof claims?.preferred_username === 'string' &&
        claims.preferred_username.trim()
    )
        return claims.preferred_username.trim()

    return null
}

/**
 * Callback от IdP: проверяем state-cookie, обмениваем code на токены,
 * валидируем id_token (openid-client делает всё внутри), достаём claims,
 * связываем/создаём юзера, ставим сессионный cookie, редиректим на
 * `returnTo` из state.
 */
export const Route = createFileRoute('/api/auth/oidc/callback/$providerId')({
    server: {
        handlers: {
            GET: async ({ request, params }) =>
            {
                const { providerId } = params
                const baseUrl = new URL(request.url)

                const cookieState = readOidcStateCookie()
                if (!cookieState || cookieState.providerId !== providerId)
                {
                    clearOidcStateCookie()
                    return errorRedirect(baseUrl, 'sso_state_missing')
                }

                const provider =
                    await findEnabledOidcProviderByProviderId(providerId)
                if (!provider)
                {
                    clearOidcStateCookie()
                    return errorRedirect(baseUrl, 'sso_provider_disabled')
                }

                const config = await getOidcConfig(provider)

                let tokens
                try
                {
                    // openid-client v6 выводит redirect_uri из второго аргумента,
                    // убирая query-параметры. В Docker за reverse proxy request.url
                    // содержит внутренний URL (http://localhost:3000/...), тогда как
                    // в запросе авторизации использовался APP_PUBLIC_URL. Чтобы
                    // redirect_uri совпал, подменяем origin/path на публичный,
                    // сохраняя query (?code=...&state=...) от реального callback.
                    const callbackUrl = new URL(
                        new URL(request.url).search,
                        buildRedirectUri(providerId),
                    )
                    // По RFC 6749 state на этом шаге не нужен, но некоторые IdP
                    // (включая отдельные конфигурации Keycloak) требуют его -
                    // иначе возвращают `invalid_client`. Лишний параметр стандарт
                    // не запрещает, поэтому отправляем всегда.
                    tokens = await oidc.authorizationCodeGrant(
                        config,
                        callbackUrl,
                        {
                            expectedState: cookieState.state,
                            expectedNonce: cookieState.nonce,
                            pkceCodeVerifier: cookieState.codeVerifier,
                        },
                        { state: cookieState.state },
                    )
                }
                catch (err)
                {
                    clearOidcStateCookie()

                    console.error(
                        '[sso-auth] authorizationCodeGrant failed',
                        err,
                    )
                    return errorRedirect(baseUrl, 'sso_token_exchange_failed')
                }

                const claims = tokens.claims()
                const sub = claims?.sub
                const email =
                    typeof claims?.email === 'string' ? claims.email : null
                const name = extractFullName(claims)

                if (!sub || !email)
                {
                    clearOidcStateCookie()
                    return errorRedirect(baseUrl, 'sso_missing_claims')
                }

                let user
                let isNew = false
                try
                {
                    ;({ user, isNew } = await linkOrCreateUserByOidcClaims({
                        providerId: provider.id,
                        subject: sub,
                        email,
                        fullName: name,
                    }))
                }
                catch (err)
                {
                    clearOidcStateCookie()

                    console.error('[sso-auth] linkOrCreateUser failed', err)
                    const msg =
                        err instanceof Error ? err.message : 'sso_link_failed'
                    return errorRedirect(
                        baseUrl,
                        msg.includes('заблокирован')
                            ? 'sso_user_blocked'
                            : 'sso_link_failed',
                    )
                }

                const { token } = await createSession({
                    userId: user.id,
                    userAgent: readUserAgent(),
                    ipAddress: readClientIp(),
                })
                setSessionCookie(token)
                clearOidcStateCookie()

                const returnTarget = new URL(cookieState.returnTo, request.url)
                if (isNew) returnTarget.searchParams.set('welcome', 'true')
                return mutableRedirect(returnTarget)
            },
        },
    },
})

/**
 * `Response.redirect()` создаёт immutable-ответ (спека), а TanStack Start
 * мержит свои response headers (set-cookie) в `.headers` и падает на
 * `headers.delete()` с `TypeError: immutable`. Строим обычный Response
 * сами - у него mutable headers.
 */
function mutableRedirect(to: URL): Response
{
    return new Response(null, {
        status: 302,
        headers: { Location: to.toString() },
    })
}

function errorRedirect(base: URL, code: string): Response
{
    return mutableRedirect(
        new URL(`/login?sso_error=${encodeURIComponent(code)}`, base),
    )
}
