import { pgEnum } from 'drizzle-orm/pg-core'

export const roleEnum = pgEnum('role', ['admin', 'user'])

/**
 * Способ аутентификации клиента на token endpoint OIDC-провайдера.
 *  - `auto` - автоопределение по `token_endpoint_auth_methods_supported` из
 *    well-known. По дефолту OIDC - `client_secret_basic`.
 *  - `client_secret_basic` - id+secret в HTTP Basic заголовке (дефолт OIDC).
 *  - `client_secret_post` - id+secret в теле запроса.
 *  - `none` - без credentials. Для PUBLIC-клиентов (Keycloak с
 *    "Client authentication: OFF"). Любая попытка прислать creds → `invalid_client`.
 */
export const oidcAuthMethodEnum = pgEnum('oidc_auth_method', [
    'auto',
    'client_secret_basic',
    'client_secret_post',
    'none',
])
