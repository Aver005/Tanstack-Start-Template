import { createServerFn } from '@tanstack/react-start'
import { asc, count, eq, ilike, or } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/shared/db/index.ts'
import { users } from '@/shared/db/schema/users.ts'
import type { User } from '@/shared/db/schema/users.ts'
import { paginationSchema } from '@/shared/lib/pagination.ts'
import type { PaginatedResult } from '@/shared/lib/pagination.ts'
import { adminMiddleware, authMiddleware } from '@/shared/auth/middleware.ts'
import { hashPassword } from '@/shared/auth/password.ts'
import { invalidateAllUserSessions } from '@/shared/auth/session.ts'

const LOGIN_REGEX = /^[a-z0-9_-]{3,32}$/
const PASSWORD_MIN = 8

/** User-объект, безопасный для отдачи в админ-UI: всё, кроме password_hash. */
export type AdminUser = Omit<User, 'passwordHash'>

const ADMIN_USER_COLUMNS = {
    id: users.id,
    email: users.email,
    login: users.login,
    role: users.role,
    fullName: users.fullName,
    avatarUrl: users.avatarUrl,
    isBlocked: users.isBlocked,
    oidcProviderId: users.oidcProviderId,
    oidcSubject: users.oidcSubject,
    createdAt: users.createdAt,
    updatedAt: users.updatedAt,
} as const

const userBaseSchema = z.object({
    email: z.string().trim().toLowerCase().email(),
    login: z
        .string()
        .nullable()
        .refine((v) => v === null || LOGIN_REGEX.test(v), {
            message: 'Логин: a-z, 0-9, _, -, длина 3–32',
        }),
    role: z.enum(['admin', 'user']),
    fullName: z.string().trim().max(120).nullable(),
    avatarUrl: z
        .string()
        .nullable()
        .refine((v) => v === null || isValidUrl(v), {
            message: 'Некорректный URL',
        }),
    isBlocked: z.boolean(),
})

const createUserSchema = userBaseSchema.extend({
    password: z.string().min(PASSWORD_MIN, `Минимум ${PASSWORD_MIN} символов`),
})

const updateUserSchema = userBaseSchema.extend({ id: z.string().uuid() })

const userIdSchema = z.object({ id: z.string().uuid() })
const changePasswordSchema = z.object({
    id: z.string().uuid(),
    password: z.string().min(PASSWORD_MIN, `Минимум ${PASSWORD_MIN} символов`),
})

export const listUsersPageFn = createServerFn({ method: 'GET' })
    .middleware([adminMiddleware])
    .inputValidator(paginationSchema)
    .handler(async ({ data }): Promise<PaginatedResult<AdminUser>> =>
    {
        const where: SQL | undefined = data.search
            ? or(
                  ilike(users.fullName, `%${data.search}%`),
                  ilike(users.email, `%${data.search}%`),
                  ilike(users.login, `%${data.search}%`),
              )
            : undefined
        const baseRows = db
            .select(ADMIN_USER_COLUMNS)
            .from(users)
            .orderBy(asc(users.fullName), asc(users.email))
        const baseCount = db.select({ value: count() }).from(users)
        const [rows, totalRow] = await Promise.all([
            (where ? baseRows.where(where) : baseRows)
                .limit(data.limit)
                .offset(data.offset),
            where ? baseCount.where(where) : baseCount,
        ])
        return {
            rows,
            total: totalRow[0]?.value ?? 0,
            offset: data.offset,
            limit: data.limit,
        }
    })

export const createUserFn = createServerFn({ method: 'POST' })
    .middleware([adminMiddleware])
    .inputValidator(createUserSchema)
    .handler(async ({ data }): Promise<AdminUser> =>
    {
        const { password, ...rest } = data
        const passwordHash = await hashPassword(password)
        try
        {
            const [created] = await db
                .insert(users)
                .values({ ...rest, passwordHash })
                .returning(ADMIN_USER_COLUMNS)
            if (!created) throw new Error('Не удалось создать пользователя')
            return created
        }
        catch (err)
        {
            throw mapUniqueViolation(err, data.email, data.login)
        }
    })

export const updateUserFn = createServerFn({ method: 'POST' })
    .middleware([adminMiddleware])
    .inputValidator(updateUserSchema)
    .handler(async ({ data, context }): Promise<AdminUser> =>
    {
        const { id, ...patch } = data
        if (context.user.id === id)
        {
            if (patch.role !== 'admin')
            {
                throw new Error('Нельзя забрать у самого себя роль admin')
            }
            if (patch.isBlocked)
            {
                throw new Error('Нельзя заблокировать самого себя')
            }
        }
        try
        {
            const [updated] = await db
                .update(users)
                .set(patch)
                .where(eq(users.id, id))
                .returning(ADMIN_USER_COLUMNS)
            if (!updated) throw new Error('Пользователь не найден')
            if (patch.isBlocked)
            {
                await invalidateAllUserSessions(id)
            }
            return updated
        }
        catch (err)
        {
            throw mapUniqueViolation(err, data.email, data.login)
        }
    })

export const changeUserPasswordFn = createServerFn({ method: 'POST' })
    .middleware([adminMiddleware])
    .inputValidator(changePasswordSchema)
    .handler(async ({ data, context }): Promise<{ ok: true }> =>
    {
        const passwordHash = await hashPassword(data.password)
        const [updated] = await db
            .update(users)
            .set({ passwordHash })
            .where(eq(users.id, data.id))
            .returning({ id: users.id })
        if (!updated) throw new Error('Пользователь не найден')
        // Чужие сессии гасим. Свою при смене собственного пароля - оставляем,
        // чтобы админ не вылогинился, меняя себе пароль.
        if (context.user.id !== data.id)
        {
            await invalidateAllUserSessions(data.id)
        }
        return { ok: true }
    })

export type UserProfile = AdminUser

export const getUserProfileFn = createServerFn({ method: 'GET' })
    .middleware([authMiddleware])
    .inputValidator(userIdSchema)
    .handler(async ({ data }): Promise<UserProfile> =>
    {
        const [row] = await db
            .select(ADMIN_USER_COLUMNS)
            .from(users)
            .where(eq(users.id, data.id))
            .limit(1)
        if (!row) throw new Error('Пользователь не найден')
        return row
    })

export const deleteUserFn = createServerFn({ method: 'POST' })
    .middleware([adminMiddleware])
    .inputValidator(userIdSchema)
    .handler(async ({ data, context }): Promise<{ ok: true }> =>
    {
        if (context.user.id === data.id)
        {
            throw new Error('Нельзя удалить самого себя')
        }
        const [deleted] = await db
            .delete(users)
            .where(eq(users.id, data.id))
            .returning({ id: users.id })
        if (!deleted) throw new Error('Пользователь не найден')
        return { ok: true }
    })

function isValidUrl(v: string): boolean
{
    try
    {
        new URL(v)
        return true
    }
    catch
    {
        return false
    }
}

function mapUniqueViolation(
    err: unknown,
    email: string,
    login: string | null,
): Error
{
    if (!isUniqueViolation(err))
        return err instanceof Error ? err : new Error(String(err))
    const constraint = (err as { constraint?: string }).constraint ?? ''
    if (constraint.includes('email'))
    {
        return new Error(`Email ${email} уже занят`)
    }
    if (constraint.includes('login') && login)
    {
        return new Error(`Логин ${login} уже занят`)
    }
    return new Error('Email или логин уже заняты')
}

function isUniqueViolation(err: unknown): boolean
{
    return (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === '23505'
    )
}
