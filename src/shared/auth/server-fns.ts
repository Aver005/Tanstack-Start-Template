import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/shared/db/index.ts'
import { users } from '@/shared/db/schema/users.ts'
import {
    clearSessionCookie,
    readClientIp,
    readSessionToken,
    readUserAgent,
    setSessionCookie,
} from './cookie.ts'
import { authMiddleware } from './middleware.ts'
import { DUMMY_PASSWORD_HASH, verifyPassword } from './password.ts'
import { toPublicUser } from './public-user.ts'
import type { PublicUser } from './public-user.ts'
import {
    createSession,
    invalidateSession,
    validateSessionToken,
} from './session.ts'

const loginSchema = z.object({
    identifier: z.string().trim().toLowerCase().min(1),
    password: z.string().min(1),
})

export const loginFn = createServerFn({ method: 'POST' })
    .inputValidator(loginSchema)
    .handler(async ({ data }): Promise<{ ok: true; user: PublicUser }> =>
    {
        const isEmail = data.identifier.includes('@')
        const [user] = await db
            .select()
            .from(users)
            .where(
                isEmail
                    ? eq(users.email, data.identifier)
                    : eq(users.login, data.identifier),
            )
            .limit(1)

        // Всегда выполняем verify, даже если юзер не найден - иначе по таймингу можно
        // перебирать существующие email-ы.
        const hashToCheck = user?.passwordHash ?? DUMMY_PASSWORD_HASH
        const passwordMatches = await verifyPassword(hashToCheck, data.password)

        if (!user || !passwordMatches || user.isBlocked)
        {
            throw new Error('Неверный email или пароль')
        }

        const { token } = await createSession({
            userId: user.id,
            userAgent: readUserAgent(),
            ipAddress: readClientIp(),
        })
        setSessionCookie(token)

        return { ok: true, user: toPublicUser(user) }
    })

export const logoutFn = createServerFn({ method: 'POST' })
    .middleware([authMiddleware])
    .handler(async ({ context }): Promise<{ ok: true }> =>
    {
        await invalidateSession(context.sessionId)
        clearSessionCookie()
        return { ok: true }
    })

export const meFn = createServerFn({ method: 'GET' }).handler(
    async (): Promise<PublicUser | null> =>
    {
        const token = readSessionToken()
        if (!token) return null
        const session = await validateSessionToken(token)
        if (!session) return null
        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.id, session.userId))
            .limit(1)
        if (!user || user.isBlocked) return null
        return toPublicUser(user)
    },
)
