import { relations } from 'drizzle-orm'
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { users } from './users.ts'

/**
 * Серверные сессии. В cookie хранится сырой токен, в БД - его sha256-хеш,
 * поэтому утечка БД не раскрывает живые сессии. Sliding renewal: при доступе
 * срок жизни продлевается, если осталось мало.
 */
export const sessions = pgTable(
    'sessions',
    {
        id: uuid().primaryKey().defaultRandom(),
        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        tokenHash: text('token_hash').notNull().unique(),
        expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
        lastUsedAt: timestamp('last_used_at', { withTimezone: true })
            .notNull()
            .defaultNow(),
        userAgent: text('user_agent'),
        ipAddress: text('ip_address'),

        createdAt: timestamp('created_at', { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (t) => [
        index('sessions_user_idx').on(t.userId),
        index('sessions_expires_idx').on(t.expiresAt),
    ],
)

export const sessionsRelations = relations(sessions, ({ one }) => ({
    user: one(users, { fields: [sessions.userId], references: [users.id] }),
}))

export type Session = typeof sessions.$inferSelect
export type NewSession = typeof sessions.$inferInsert
