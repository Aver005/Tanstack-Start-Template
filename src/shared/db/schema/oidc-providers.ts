import { boolean, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { oidcAuthMethodEnum } from './_enums.ts'

/**
 * Сконфигурированные OIDC-провайдеры для SSO (Keycloak, Google, Yandex и т.п.).
 *
 * Редактируется админом через `/admin/oidc-providers`. На странице `/login`
 * показываются только включённые (`isEnabled=true`).
 *
 * Конфиденциальные поля (`clientSecret`) никогда не уезжают в клиентский
 * бандл - публичный fn `listEnabledOidcProvidersFn` отдаёт только id, name
 * и иконку.
 *
 * `providerId` - короткий slug, используется в URL: `/api/auth/oidc/login/<providerId>`,
 * `/api/auth/oidc/callback/<providerId>`. Должен быть стабильным - изменение
 * сломает уже зарегистрированный redirect URI в IdP.
 *
 * `issuerUrl` - base URL для OIDC discovery; обычно сам IdP, например
 * `https://keycloak.example.com/realms/ota` (без `/.well-known/openid-configuration`).
 */
export const oidcProviders = pgTable('oidc_providers', {
    id: uuid().primaryKey().defaultRandom(),
    providerId: text('provider_id').notNull().unique(),
    providerName: text('provider_name').notNull(),
    issuerUrl: text('issuer_url').notNull(),
    clientId: text('client_id').notNull(),
    clientSecret: text('client_secret').notNull(),
    scopes: text().notNull().default('openid profile email'),
    /**
     * Как наш сервер аутентифицируется на token endpoint провайдера.
     * `auto` - выбрать по `token_endpoint_auth_methods_supported` из metadata
     * (по спеке OIDC дефолт `client_secret_basic`). Для public-клиентов (Keycloak
     * с `Client authentication: OFF`) ставим вручную `none` - иначе IdP вернёт
     * `invalid_client`, потому что не ждёт credentials.
     */
    authMethod: oidcAuthMethodEnum('auth_method').notNull().default('auto'),
    isEnabled: boolean('is_enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
        .notNull()
        .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
        .notNull()
        .defaultNow()
        .$onUpdate(() => new Date()),
})

export type OidcProvider = typeof oidcProviders.$inferSelect
export type NewOidcProvider = typeof oidcProviders.$inferInsert
