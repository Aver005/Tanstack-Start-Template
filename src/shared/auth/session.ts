import { eq } from 'drizzle-orm'

import { db } from '@/shared/db/index.ts'
import { sessions } from '@/shared/db/schema/sessions.ts'
import type { Session } from '@/shared/db/schema/sessions.ts'
import { generateSessionToken, hashSessionToken } from './token.ts'

const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30 // 30 дней
const SESSION_REFRESH_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 15 // продлеваем, если осталось < 15 дней

export type CreatedSession = { token: string; session: Session }

export async function createSession(input: {
    userId: string
    userAgent?: string | null
    ipAddress?: string | null
}): Promise<CreatedSession>
{
    const token = generateSessionToken()
    const tokenHash = hashSessionToken(token)
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS)
    const [session] = await db
        .insert(sessions)
        .values({
            userId: input.userId,
            tokenHash,
            expiresAt,
            userAgent: input.userAgent ?? null,
            ipAddress: input.ipAddress ?? null,
        })
        .returning()
    if (!session) throw new Error('Не удалось создать сессию')
    return { token, session }
}

export async function validateSessionToken(
    token: string,
): Promise<Session | null>
{
    const tokenHash = hashSessionToken(token)
    const [session] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.tokenHash, tokenHash))
        .limit(1)
    if (!session) return null

    const now = Date.now()
    if (session.expiresAt.getTime() < now)
    {
        await db.delete(sessions).where(eq(sessions.id, session.id))
        return null
    }

    const remaining = session.expiresAt.getTime() - now
    const nowDate = new Date(now)
    if (remaining < SESSION_REFRESH_THRESHOLD_MS)
    {
        const newExpiry = new Date(now + SESSION_DURATION_MS)
        await db
            .update(sessions)
            .set({ expiresAt: newExpiry, lastUsedAt: nowDate })
            .where(eq(sessions.id, session.id))
        session.expiresAt = newExpiry
        session.lastUsedAt = nowDate
    }
    else
    {
        await db
            .update(sessions)
            .set({ lastUsedAt: nowDate })
            .where(eq(sessions.id, session.id))
        session.lastUsedAt = nowDate
    }

    return session
}

export async function invalidateSession(sessionId: string): Promise<void>
{
    await db.delete(sessions).where(eq(sessions.id, sessionId))
}

export async function invalidateAllUserSessions(userId: string): Promise<void>
{
    await db.delete(sessions).where(eq(sessions.userId, userId))
}
