import { and, eq } from 'drizzle-orm'

import { db } from '@/shared/db/index.ts'
import { users } from '@/shared/db/schema/users.ts'
import type { User } from '@/shared/db/schema/users.ts'

/**
 * Связывание или авто-регистрация пользователя по OIDC-claim'ам.
 *
 * Алгоритм:
 *  1. Ищем по `(oidcProviderId, oidcSubject)` - это «точная» привязка.
 *     Если нашли - возвращаем, никаких изменений.
 *  2. Если не нашли - ищем по email.
 *     - Найден → дописываем `oidcProviderId`/`oidcSubject`, если они пустые;
 *       если уже стояли и не совпадают - отказ (попытка захвата чужого аккаунта).
 *     - Не найден → создаём нового пользователя: роль `user`, без пароля
 *       (`passwordHash = null`).
 *  3. Заблокированных не пускаем.
 *
 * Возвращаем `User` либо бросаем `Error` с понятным русским сообщением.
 */
export async function linkOrCreateUserByOidcClaims(input: {
    providerId: string
    subject: string
    email: string
    fullName: string | null
}): Promise<{ user: User; isNew: boolean }>
{
    const email = input.email.trim().toLowerCase()

    // 1. Точная привязка
    const [byOidc] = await db
        .select()
        .from(users)
        .where(
            and(
                eq(users.oidcProviderId, input.providerId),
                eq(users.oidcSubject, input.subject),
            ),
        )
        .limit(1)
    if (byOidc)
    {
        if (byOidc.isBlocked) throw new Error('Аккаунт заблокирован')
        if (!byOidc.fullName && input.fullName)
        {
            const [updated] = await db
                .update(users)
                .set({ fullName: input.fullName })
                .where(eq(users.id, byOidc.id))
                .returning()
            return { user: updated ?? byOidc, isNew: false }
        }
        return { user: byOidc, isNew: false }
    }

    // 2. По email
    const [byEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1)

    if (byEmail)
    {
        if (byEmail.isBlocked) throw new Error('Аккаунт заблокирован')

        const sameSubject = byEmail.oidcSubject === input.subject
        const sameProvider = byEmail.oidcProviderId === input.providerId
        const noLink =
            byEmail.oidcSubject === null && byEmail.oidcProviderId === null

        if (noLink)
        {
            const patch: {
                oidcProviderId: string
                oidcSubject: string
                fullName?: string
            } =
            {
                oidcProviderId: input.providerId,
                oidcSubject: input.subject,
            }
            if (!byEmail.fullName && input.fullName)
                patch.fullName = input.fullName
            const [linked] = await db
                .update(users)
                .set(patch)
                .where(eq(users.id, byEmail.id))
                .returning()
            if (!linked) throw new Error('Не удалось привязать SSO к аккаунту')
            return { user: linked, isNew: false }
        }

        if (!sameSubject || !sameProvider)
        {
            throw new Error(
                'Этот email уже привязан к другому SSO-аккаунту. Обратитесь к админу.',
            )
        }
        return { user: byEmail, isNew: false }
    }

    // 3. Авто-регистрация: обычный пользователь без пароля
    const [created] = await db
        .insert(users)
        .values({
            email,
            role: 'user',
            fullName: input.fullName,
            oidcProviderId: input.providerId,
            oidcSubject: input.subject,
        })
        .returning()
    if (!created) throw new Error('Не удалось создать пользователя по SSO')
    return { user: created, isNew: true }
}
