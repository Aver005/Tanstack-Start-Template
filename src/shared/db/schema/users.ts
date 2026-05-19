import { relations, sql } from 'drizzle-orm'
import {
    boolean,
    index,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from 'drizzle-orm/pg-core'

import { roleEnum } from './_enums.ts'
import { oidcProviders } from './oidc-providers.ts'

export const users = pgTable(
    'users',
    {
        id: uuid().primaryKey().defaultRandom(),
        email: text().notNull().unique(),
        /** Опциональный логин для входа в дополнение к email. Lowercase, [a-z0-9_-]{3,32}, без `@`. */
        login: text().unique(),
        /**
         * Hash пароля (argon2). Nullable - у SSO-only пользователей пароля нет,
         * они входят исключительно через привязанного OIDC-провайдера.
         */
        passwordHash: text('password_hash'),
        role: roleEnum().notNull().default('user'),

        fullName: text('full_name'),
        avatarUrl: text('avatar_url'),

        isBlocked: boolean('is_blocked').notNull().default(false),

        /**
         * Провайдер, через который пользователь привязан к SSO. `null` - обычный
         * пользователь, входит по email/паролю.
         */
        oidcProviderId: uuid('oidc_provider_id').references(
            () => oidcProviders.id,
            { onDelete: 'set null' },
        ),
        /**
         * Внешний `sub` claim из id_token. Уникален в паре с `oidcProviderId`,
         * чтобы один и тот же OIDC-аккаунт у IdP не мог быть привязан к двум
         * разным пользователям одновременно.
         */
        oidcSubject: text('oidc_subject'),

        createdAt: timestamp('created_at', { withTimezone: true })
            .notNull()
            .defaultNow(),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .notNull()
            .defaultNow()
            .$onUpdate(() => new Date()),
    },
    (t) => [
        index('users_role_idx').on(t.role),
        uniqueIndex('users_oidc_subject_idx')
            .on(t.oidcProviderId, t.oidcSubject)
            .where(sql`${t.oidcSubject} IS NOT NULL`),
    ],
)

export const usersRelations = relations(users, ({ one }) => ({
    oidcProvider: one(oidcProviders, {
        fields: [users.oidcProviderId],
        references: [oidcProviders.id],
    }),
}))

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
