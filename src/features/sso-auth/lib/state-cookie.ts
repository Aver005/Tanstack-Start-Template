import { createHmac, timingSafeEqual } from 'node:crypto'

import {
    deleteCookie,
    getCookie,
    setCookie,
} from '@tanstack/react-start/server'

/**
 * Короткоживущая HMAC-подписанная cookie с pre-callback OIDC-параметрами.
 *
 * Зачем: между `/api/auth/oidc/login/<id>` (старт) и
 * `/api/auth/oidc/callback/<id>` (возврат от IdP) нам нужно сохранить
 * `state`, `nonce`, `code_verifier` и `providerId`. Сессии у пользователя
 * ещё нет (он только логинится), поэтому стейт держим в cookie.
 *
 * Содержимое: JSON, base64url, через `.` + HMAC-SHA256.
 *
 * Cookie httpOnly + secure (в prod) + sameSite='lax' (нужно lax, чтобы
 * cookie долетел из cross-site redirect'а от IdP - strict бы её срезал).
 *
 * Cleartext payload не критичен: state/nonce - публичные значения, code_verifier
 * проверяется парно с code_challenge на стороне IdP, но утечка кода verifier
 * до завершения flow позволит атакующему завершить логин за пользователя.
 * Поэтому HMAC обязательна (отсекает подделку); шифрование на этом уровне
 * не добавляем - короткое TTL и httpOnly уже достаточны.
 */

const COOKIE_NAME = 'app_oidc_state'
const MAX_AGE_SECONDS = 60 * 10 // 10 минут - типичный OIDC flow укладывается

function isProd()
{
    return process.env.NODE_ENV === 'production'
}

function getSecret(): Buffer
{
    const raw = process.env.APP_AUTH_SECRET
    if (!raw || raw.length < 32)
    {
        // В dev падать неудобно - но писать должно громко.
        if (isProd())
        {
            throw new Error(
                'APP_AUTH_SECRET не задан или короче 32 символов. Задайте в .env (например `openssl rand -hex 32`).',
            )
        }
        console.warn(
            '[sso-auth] APP_AUTH_SECRET не задан - используется dev-fallback. В проде задайте секрет.',
        )
        return Buffer.from('dev-only-fallback-secret-do-not-use-in-prod')
    }
    return Buffer.from(raw)
}

function sign(body: string): string
{
    return createHmac('sha256', getSecret()).update(body).digest('base64url')
}

function safeEqualStr(a: string, b: string): boolean
{
    const aBuf = Buffer.from(a)
    const bBuf = Buffer.from(b)
    if (aBuf.length !== bBuf.length) return false
    return timingSafeEqual(aBuf, bBuf)
}

type OidcStatePayload =
{
    providerId: string
    state: string
    nonce: string
    codeVerifier: string
    /** Куда вернуть пользователя после успешного логина. */
    returnTo: string
    /** ms-epoch когда cookie была выписана. */
    issuedAt: number
}

export function setOidcStateCookie(payload: OidcStatePayload): void
{
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
    const mac = sign(body)
    setCookie(COOKIE_NAME, `${body}.${mac}`, {
        httpOnly: true,
        secure: isProd(),
        sameSite: 'lax',
        path: '/',
        maxAge: MAX_AGE_SECONDS,
    })
}

export function readOidcStateCookie(): OidcStatePayload | null
{
    const raw = getCookie(COOKIE_NAME)
    if (!raw) return null
    const dot = raw.lastIndexOf('.')
    if (dot < 0) return null
    const body = raw.slice(0, dot)
    const mac = raw.slice(dot + 1)
    const expected = sign(body)
    if (!safeEqualStr(mac, expected)) return null
    try
    {
        const json = Buffer.from(body, 'base64url').toString('utf8')
        const parsed = JSON.parse(json) as Partial<OidcStatePayload>
        if (
            typeof parsed.providerId !== 'string' ||
            typeof parsed.state !== 'string' ||
            typeof parsed.nonce !== 'string' ||
            typeof parsed.codeVerifier !== 'string' ||
            typeof parsed.returnTo !== 'string' ||
            typeof parsed.issuedAt !== 'number'
        )
        {
            return null
        }
        // TTL-проверка (cookie maxAge - это hint; на сервере подкрепляем).
        if (Date.now() - parsed.issuedAt > MAX_AGE_SECONDS * 1000) return null
        return parsed as OidcStatePayload
    }
    catch
    {
        return null
    }
}

export function clearOidcStateCookie(): void
{
    deleteCookie(COOKIE_NAME, {
        httpOnly: true,
        secure: isProd(),
        sameSite: 'lax',
        path: '/',
    })
}
