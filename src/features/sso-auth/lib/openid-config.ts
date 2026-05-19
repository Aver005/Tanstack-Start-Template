import * as oidc from 'openid-client'

import type { OidcProvider } from '@/shared/db/schema/oidc-providers.ts'

/**
 * Кэш `Configuration` (результат OIDC discovery) - по `providerId`.
 *
 * Discovery ходит сетью к IdP, и делать это на каждый login-запрос дорого.
 * Кэшируем in-memory: ключ - `providerId` + версия конфига (`updatedAt`),
 * чтобы инвалидация была автоматической при правке провайдера админом.
 */
type CacheEntry =
{
    cacheKey: string
    config: oidc.Configuration
}

const cache = new Map<string, CacheEntry>()

function buildCacheKey(provider: OidcProvider): string
{
    return `${provider.id}:${provider.updatedAt.getTime()}:${provider.clientId}`
}

/**
 * Ручной fetch `.well-known/openid-configuration` + конструктор `Configuration`.
 *
 * Зачем не `oidc.discovery(...)`: в v6 он строго сверяет issuer из metadata
 * с URL, который мы передали. Любая мелочь (trailing slash, прокси отдаёт
 * внешний URL, а app ходит на внутренний) - и валится с
 * `OAUTH_JSON_ATTRIBUTE_COMPARISON_FAILED`. Здесь мы доверяем тому, что
 * вернула discovery-точка (мы пришли по TLS на адрес, который ввёл админ),
 * и конструируем `Configuration` напрямую из metadata. Подпись id_token
 * всё равно проверяется при обмене кода - через `iss` из самой metadata.
 *
 * Конструируем URL well-known так:
 *   - `https://kc.example.com/realms/ota` → `.../realms/ota/.well-known/openid-configuration`
 * Trailing slash в issuerUrl убирается выше (на сохранении в БД).
 */
async function fetchServerMetadata(
    issuerUrl: string,
): Promise<oidc.ServerMetadata>
{
    const base = issuerUrl.replace(/\/+$/, '')
    const wellKnownUrl = `${base}/.well-known/openid-configuration`
    const response = await fetch(wellKnownUrl)
    if (!response.ok)
    {
        throw new Error(
            `OIDC discovery не удался: ${response.status} ${response.statusText} (${wellKnownUrl})`,
        )
    }
    const metadata = (await response.json()) as oidc.ServerMetadata
    if (typeof metadata.issuer !== 'string')
    {
        throw new Error(`OIDC discovery: в ответе нет issuer (${wellKnownUrl})`)
    }
    return metadata
}

/**
 * Выбираем метод аутентификации клиента на token endpoint.
 *
 * - `auto` (дефолт): по `token_endpoint_auth_methods_supported` из metadata.
 *   По спеке OIDC, при отсутствии указания - `client_secret_basic`.
 * - явный выбор: используется как есть. Нужно для случаев, когда автодетект
 *   не угадывает, например:
 *   * клиент в Keycloak зарегистрирован как PUBLIC (`Client authentication: OFF`) -
 *     тогда `none`. Иначе IdP возвращает `invalid_client`, ведь не ждёт creds;
 *   * клиент confidential, но настроен исключительно под `client_secret_post`.
 *
 * Логирует выбранный метод - видно в `docker compose logs` для диагностики.
 */
function pickClientAuth(
    metadata: oidc.ServerMetadata,
    provider: OidcProvider,
): oidc.ClientAuth
{
    const supported = metadata.token_endpoint_auth_methods_supported ?? []

    let chosen: 'client_secret_basic' | 'client_secret_post' | 'none'
    if (provider.authMethod !== 'auto')
    {
        chosen = provider.authMethod
    }
    else if (
        supported.length === 0 ||
        supported.includes('client_secret_basic')
    )
    {
        chosen = 'client_secret_basic'
    }
    else if (supported.includes('client_secret_post'))
    {
        chosen = 'client_secret_post'
    }
    else if (supported.includes('none'))
    {
        chosen = 'none'
    }
    else
    {
        chosen = 'client_secret_basic'
    }

    console.log(
        `[sso-auth] provider="${provider.providerId}" authMethod="${chosen}" (configured="${provider.authMethod}", supported=${JSON.stringify(supported)})`,
    )

    if (chosen === 'client_secret_post')
    {
        return oidc.ClientSecretPost(provider.clientSecret)
    }
    if (chosen === 'none')
    {
        return oidc.None()
    }
    return oidc.ClientSecretBasic(provider.clientSecret)
}

export async function getOidcConfig(
    provider: OidcProvider,
): Promise<oidc.Configuration>
{
    const cacheKey = buildCacheKey(provider)
    const cached = cache.get(provider.providerId)
    if (cached && cached.cacheKey === cacheKey) return cached.config

    const metadata = await fetchServerMetadata(provider.issuerUrl)
    const config = new oidc.Configuration(
        metadata,
        provider.clientId,
        undefined,
        pickClientAuth(metadata, provider),
    )

    // Локальные/dev IdP по http:// - openid-client по умолчанию режет такие
    // запросы к token/jwks endpoint'ам. Разрешаем только если сам issuerUrl
    // http (значит админ явно так настроил).
    if (provider.issuerUrl.startsWith('http://'))
    {
        oidc.allowInsecureRequests(config)
    }

    cache.set(provider.providerId, { cacheKey, config })
    return config
}

/**
 * Базовый URL приложения для построения redirect_uri.
 * Берём из ENV `APP_PUBLIC_URL`; на dev fallback к `http://localhost:3044`.
 * Этот URL должен быть зарегистрирован в IdP как allowed redirect_uri в
 * виде `<APP_PUBLIC_URL>/api/auth/oidc/callback/<providerId>`.
 */
function getPublicBaseUrl(): string
{
    const raw = process.env.APP_PUBLIC_URL
    if (raw && raw.length > 0) return raw.replace(/\/$/, '')
    return 'http://localhost:3044'
}

export function buildRedirectUri(providerId: string): string
{
    return `${getPublicBaseUrl()}/api/auth/oidc/callback/${providerId}`
}
