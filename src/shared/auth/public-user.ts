import type { User } from '@/shared/db/schema/users.ts'

/** Поля пользователя, безопасные для отдачи на клиент (без password_hash). */
export type PublicUser = Omit<User, 'passwordHash'>

export function toPublicUser(user: User): PublicUser
{
    const { passwordHash: _ph, ...rest } = user
    return rest
}
