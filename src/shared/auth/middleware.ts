import { createMiddleware } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'

import { db } from '@/shared/db/index.ts'
import { users } from '@/shared/db/schema/users.ts'
import type { User } from '@/shared/db/schema/users.ts'
import { readSessionToken } from './cookie.ts'
import { validateSessionToken } from './session.ts'

class AuthError extends Error
{
    readonly code: 'UNAUTHORIZED' | 'FORBIDDEN'
    constructor(code: 'UNAUTHORIZED' | 'FORBIDDEN', message?: string)
    {
        super(message ?? code)
        this.code = code
        this.name = 'AuthError'
    }
}

type AuthContext =
{
    user: User
    sessionId: string
}

export const authMiddleware = createMiddleware({ type: 'function' }).server(
    async ({ next }) =>
    {
        const token = readSessionToken()
        if (!token) throw new AuthError('UNAUTHORIZED')

        const session = await validateSessionToken(token)
        if (!session) throw new AuthError('UNAUTHORIZED')

        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.id, session.userId))
            .limit(1)
        if (!user || user.isBlocked) throw new AuthError('UNAUTHORIZED')

        return next({
            context: { user, sessionId: session.id } satisfies AuthContext,
        })
    },
)

export function roleMiddleware(...allowed: ReadonlyArray<User['role']>)
{
    return createMiddleware({ type: 'function' })
        .middleware([authMiddleware])
        .server(async ({ next, context }) =>
        {
            if (!allowed.includes(context.user.role))
            {
                throw new AuthError('FORBIDDEN')
            }
            return next({ context })
        })
}

export const adminMiddleware = roleMiddleware('admin')
