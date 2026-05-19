/**
 * Иерархическая фабрика queryKey для слайса `entities/oidc-provider`.
 */
const OIDC_PROVIDERS_QUERY_KEY = 'oidc-providers'

export const OidcProviderQueryKeys =
{
    ALL: [OIDC_PROVIDERS_QUERY_KEY] as const,
    LIST: [OIDC_PROVIDERS_QUERY_KEY, 'list'] as const,
    ENABLED: [OIDC_PROVIDERS_QUERY_KEY, 'enabled'] as const,
}
