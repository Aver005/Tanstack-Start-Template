import {
    deleteCookie,
    getCookie,
    getRequestHeader,
    getRequestIP,
    setCookie,
} from '@tanstack/react-start/server'

const SESSION_COOKIE = 'ota_session'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30 // 30 дней

function isProd()
{
    return process.env.NODE_ENV === 'production'
}

export function setSessionCookie(token: string): void
{
    setCookie(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: isProd(),
        sameSite: 'lax',
        path: '/',
        maxAge: SESSION_MAX_AGE_SECONDS,
    })
}

export function clearSessionCookie(): void
{
    deleteCookie(SESSION_COOKIE, {
        httpOnly: true,
        secure: isProd(),
        sameSite: 'lax',
        path: '/',
    })
}

export function readSessionToken(): string | null
{
    return getCookie(SESSION_COOKIE) ?? null
}

export function readClientIp(): string | null
{
    try
    {
        return getRequestIP() ?? null
    }
    catch
    {
        return null
    }
}

export function readUserAgent(): string | null
{
    return getRequestHeader('user-agent') ?? null
}
