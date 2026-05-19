import { createFileRoute } from '@tanstack/react-router'
import * as oidc from 'openid-client'

import { findEnabledOidcProviderByProviderId } from '@/entities/oidc-provider'
import {
    buildRedirectUri,
    getOidcConfig,
    setOidcStateCookie,
} from '@/features/sso-auth'

/**
 * Старт OIDC-flow: получает `providerId` из URL, дёргает discovery,
 * выписывает state/nonce/PKCE в HMAC-cookie и редиректит юзера на authorize URL
 * провайдера. Возврат с IdP пойдёт в `/api/auth/oidc/callback/<providerId>`.
 */
export const Route = createFileRoute('/api/auth/oidc/login/$providerId')({
    server: {
        handlers: {
            GET: async ({ request, params }) =>
            {
                const { providerId } = params

                const provider =
                    await findEnabledOidcProviderByProviderId(providerId)
                if (!provider)
                {
                    return new Response(
                        'OIDC-провайдер не найден или выключен',
                        {
                            status: 404,
                        },
                    )
                }

                const config = await getOidcConfig(provider)

                const codeVerifier = oidc.randomPKCECodeVerifier()
                const codeChallenge =
                    await oidc.calculatePKCECodeChallenge(codeVerifier)
                const state = oidc.randomState()
                const nonce = oidc.randomNonce()

                // returnTo приходит в query (?returnTo=/grid), иначе на главную.
                const url = new URL(request.url)
                const returnTo = url.searchParams.get('returnTo') ?? '/'

                setOidcStateCookie({
                    providerId: provider.providerId,
                    state,
                    nonce,
                    codeVerifier,
                    returnTo: returnTo.startsWith('/') ? returnTo : '/',
                    issuedAt: Date.now(),
                })

                const authorizeUrl = oidc.buildAuthorizationUrl(config, {
                    redirect_uri: buildRedirectUri(provider.providerId),
                    scope: provider.scopes,
                    state,
                    nonce,
                    code_challenge: codeChallenge,
                    code_challenge_method: 'S256',
                })

                // `Response.redirect()` создаёт immutable-ответ (по спеке),
                // а TanStack Start потом мержит в него свои response headers
                // (set-cookie от setOidcStateCookie) - и падает на
                // `headers.delete()`. Поэтому строим обычный Response сами.
                return new Response(null, {
                    status: 302,
                    headers: { Location: authorizeUrl.toString() },
                })
            },
        },
    },
})
