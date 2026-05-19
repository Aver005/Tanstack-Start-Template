import { hash, verify } from '@node-rs/argon2'

// @node-rs/argon2 defaults are already Argon2id with OWASP-recommended params
// (memoryCost=19456, timeCost=2, parallelism=1).

export function hashPassword(password: string): Promise<string>
{
    return hash(password)
}

export function verifyPassword(
    hashed: string,
    password: string,
): Promise<boolean>
{
    return verify(hashed, password)
}

/**
 * Замороженный хеш «фантомного» пароля. Используется в login-флоу, когда
 * пользователь не найден, чтобы verify отрабатывал столько же времени, сколько
 * для существующего юзера - иначе по таймингу можно перебирать email-ы.
 */
export const DUMMY_PASSWORD_HASH = await hash(
    '!__never_a_real_password__!__ota_space_dummy__!',
)
