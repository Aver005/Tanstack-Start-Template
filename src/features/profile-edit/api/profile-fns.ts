import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { toPublicUser } from '@/shared/auth/public-user.ts'
import type { PublicUser } from '@/shared/auth/public-user.ts'
import { authMiddleware } from '@/shared/auth/middleware.ts'
import { db } from '@/shared/db/index.ts'
import { users } from '@/shared/db/schema/users.ts'

const LOGIN_RE = /^[a-z0-9_-]{3,32}$/

export const updateMyProfileSchema = z.object({
    fullName: z.string().trim().max(120).nullable(),
    login: z
        .string()
        .nullable()
        .refine((v) => v === null || LOGIN_RE.test(v), {
            message: 'Логин: строчные a-z, цифры 0-9, _ и -, длина 3–32',
        }),
    avatarUrl: z
        .string()
        .nullable()
        .refine(
            (v) =>
            {
                if (v === null) return true
                try
                {
                    new URL(v)
                    return true
                }
                catch
                {
                    return false
                }
            },
            { message: 'Некорректный URL' },
        ),
})

const doPatch = createServerOnlyFn(
    async (
        userId: string,
        patch: z.infer<typeof updateMyProfileSchema>,
    ): Promise<PublicUser> =>
    {
        try
        {
            const [updated] = await db
                .update(users)
                .set(patch)
                .where(eq(users.id, userId))
                .returning()
            if (!updated) throw new Error('Пользователь не найден')
            return toPublicUser(updated)
        }
        catch (err)
        {
            if (isUniqueViolation(err))
            {
                const c = (err as { constraint?: string }).constraint ?? ''
                if (c.includes('login') && patch.login)
                    throw new Error(`Логин ${patch.login} уже занят`)
                throw new Error('Логин уже занят')
            }
            throw err
        }
    },
)

export const updateMyProfileFn = createServerFn({ method: 'POST' })
    .middleware([authMiddleware])
    .inputValidator(updateMyProfileSchema)
    .handler(
        async ({ data, context }): Promise<PublicUser> =>
            doPatch(context.user.id, data),
    )

function isUniqueViolation(err: unknown): boolean
{
    return (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === '23505'
    )
}
