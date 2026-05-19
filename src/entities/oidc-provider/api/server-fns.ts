import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/shared/db/index.ts'
import { oidcProviders } from '@/shared/db/schema/oidc-providers.ts'
import type { OidcProvider } from '@/shared/db/schema/oidc-providers.ts'
import { adminMiddleware } from '@/shared/auth/middleware.ts'

/**
 * Урезанная для клиента форма провайдера: без secrets.
 * `listEnabledOidcProvidersFn` отдаёт только это, чтобы клиентский бандл
 * никогда не получил `clientSecret` через сетевой ответ.
 */
export type PublicOidcProvider =
{
    id: string
    providerId: string
    providerName: string
}

function toPublic(row: OidcProvider): PublicOidcProvider
{
    return {
        id: row.id,
        providerId: row.providerId,
        providerName: row.providerName,
    }
}

// ─── Публичный: список включённых провайдеров для /login ────────────────────

const fetchEnabled = createServerOnlyFn(
    async (): Promise<PublicOidcProvider[]> =>
    {
        const rows = await db
            .select()
            .from(oidcProviders)
            .where(eq(oidcProviders.isEnabled, true))
            .orderBy(asc(oidcProviders.providerName))
        return rows.map(toPublic)
    },
)

export const listEnabledOidcProvidersFn = createServerFn({
    method: 'GET',
}).handler(async () => fetchEnabled())

// ─── Админский: полный список (с секретами) ────────────────────────────────

const fetchAll = createServerOnlyFn(async () =>
{
    return db
        .select()
        .from(oidcProviders)
        .orderBy(asc(oidcProviders.providerName))
})

export const listOidcProvidersFn = createServerFn({ method: 'GET' })
    .middleware([adminMiddleware])
    .handler(async (): Promise<OidcProvider[]> => fetchAll())

// ─── Админский: CRUD ───────────────────────────────────────────────────────

const providerIdSchema = z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9_-]+$/, 'Slug: только [a-z0-9_-], 2..64 символа')

/**
 * Нормализация issuer URL: убираем trailing slash(и), чтобы избежать
 * расхождения с тем, что отдаёт IdP в `.well-known/openid-configuration`.
 * openid-client v6 строго сверяет - лишний слеш роняет flow.
 */
const issuerUrlSchema = z
    .string()
    .trim()
    .url()
    .transform((s) => s.replace(/\/+$/, ''))

const authMethodSchema = z.enum([
    'auto',
    'client_secret_basic',
    'client_secret_post',
    'none',
])

const createSchema = z.object({
    providerId: providerIdSchema,
    providerName: z.string().trim().min(1).max(120),
    issuerUrl: issuerUrlSchema,
    clientId: z.string().trim().min(1),
    clientSecret: z.string().trim().min(1),
    scopes: z.string().trim().min(1).default('openid profile email'),
    authMethod: authMethodSchema.default('auto'),
    isEnabled: z.boolean().default(true),
})

const insertProvider = createServerOnlyFn(
    async (data: z.infer<typeof createSchema>): Promise<OidcProvider> =>
    {
        const [row] = await db.insert(oidcProviders).values(data).returning()
        if (!row) throw new Error('Не удалось создать провайдер')
        return row
    },
)

export const createOidcProviderFn = createServerFn({ method: 'POST' })
    .middleware([adminMiddleware])
    .inputValidator(createSchema)
    .handler(async ({ data }) => insertProvider(data))

const updateSchema = z.object({
    id: z.string().uuid(),
    providerName: z.string().trim().min(1).max(120).optional(),
    issuerUrl: issuerUrlSchema.optional(),
    clientId: z.string().trim().min(1).optional(),
    /**
     * Пустая строка трактуется как «не менять секрет» - чтобы админ не был
     * обязан перевводить секрет каждый раз, когда правит имя/scope. `undefined`
     * аналогично; для очистки секрета - невозможно (он `NOT NULL`).
     * `.trim()` как в createSchema: пробелы/переносы при copy-paste ломают
     * client authentication на token endpoint.
     */
    clientSecret: z.string().trim().optional(),
    scopes: z.string().trim().min(1).optional(),
    authMethod: authMethodSchema.optional(),
    isEnabled: z.boolean().optional(),
})

const patchProvider = createServerOnlyFn(
    async (data: z.infer<typeof updateSchema>): Promise<OidcProvider> =>
    {
        const { id, clientSecret, ...rest } = data
        const patch: Partial<typeof oidcProviders.$inferInsert> = { ...rest }
        if (clientSecret && clientSecret.length > 0)
        {
            patch.clientSecret = clientSecret
        }
        const [row] = await db
            .update(oidcProviders)
            .set(patch)
            .where(eq(oidcProviders.id, id))
            .returning()
        if (!row) throw new Error('Провайдер не найден')
        return row
    },
)

export const updateOidcProviderFn = createServerFn({ method: 'POST' })
    .middleware([adminMiddleware])
    .inputValidator(updateSchema)
    .handler(async ({ data }) => patchProvider(data))

const deleteProvider = createServerOnlyFn(async (id: string) =>
{
    await db.delete(oidcProviders).where(eq(oidcProviders.id, id))
})

export const deleteOidcProviderFn = createServerFn({ method: 'POST' })
    .middleware([adminMiddleware])
    .inputValidator(z.object({ id: z.string().uuid() }))
    .handler(async ({ data }) =>
    {
        await deleteProvider(data.id)
        return { ok: true as const }
    })

// ─── Утилита для серверных route handlers (login/callback): найти по slug ───

export const findEnabledOidcProviderByProviderId = createServerOnlyFn(
    async (providerId: string): Promise<OidcProvider | null> =>
    {
        const [row] = await db
            .select()
            .from(oidcProviders)
            .where(eq(oidcProviders.providerId, providerId))
            .limit(1)
        if (!row || !row.isEnabled) return null
        return row
    },
)
