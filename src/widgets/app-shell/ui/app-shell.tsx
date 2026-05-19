import { Link, useRouter } from '@tanstack/react-router'
import {
    Home,
    KeyRound,
    LogOut,
    Menu,
    Pencil,
    Users,
    X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { Toaster } from 'sonner'

import { formatNameCompact } from '@/shared/lib/format-name.ts'
import { cn } from '@/shared/lib/utils.ts'
import { logoutFn } from '@/shared/auth/server-fns.ts'
import type { PublicUser } from '@/shared/auth/public-user.ts'
import { OptimisticToggle } from '@/shared/ui/optimistic-toggle.tsx'
import { ThemeToggle } from '@/shared/ui/theme-toggle.tsx'
import { useTheme } from '@/shared/lib/theme-context.ts'
import { Button } from '@/shared/ui/button.tsx'

const ROLE_LABELS: Record<PublicUser['role'], string> =
{
    admin: 'Админ',
    user: 'Пользователь',
}

const NAVBAR_H = 'h-14'
const SIDEBAR_W_CLASS = 'w-64'
const SIDEBAR_OFFSET_CLASS = 'lg:ml-64'

export function AppShell({
    user,
    children,
    onEditProfile,
}: {
    user: PublicUser
    children: ReactNode
    onEditProfile?: () => void
})
{
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const { resolved: resolvedTheme } = useTheme()

    useEffect(() =>
    {
        if (sidebarOpen)
        {
            const prev = document.body.style.overflow
            document.body.style.overflow = 'hidden'
            return () =>
            {
                document.body.style.overflow = prev
            }
        }
    }, [sidebarOpen])

    return (
        <div className="min-h-dvh">
            <TopNavbar
                user={user}
                onMenuClick={() => setSidebarOpen(true)}
                onEditProfile={onEditProfile}
            />
            <Sidebar
                role={user.role}
                open={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />
            <main className={cn('p-4 sm:p-6', SIDEBAR_OFFSET_CLASS)}>
                {children}
            </main>
            <Toaster
                theme={resolvedTheme}
                position="bottom-right"
                richColors
                closeButton
            />
        </div>
    )
}

function TopNavbar({
    user,
    onMenuClick,
    onEditProfile,
}: {
    user: PublicUser
    onMenuClick: () => void
    onEditProfile?: () => void
})
{
    const router = useRouter()

    async function onLogout()
    {
        await logoutFn()
        await router.invalidate()
    }

    return (
        <header
            className={cn(
                'sticky top-0 z-40 bg-(--header-bg) backdrop-blur border-b border-border',
                'flex items-center gap-2 px-3 sm:px-4',
                NAVBAR_H,
            )}
        >
            <Button
                variant="ghost"
                size="sm"
                onClick={onMenuClick}
                aria-label="Меню"
                className="lg:hidden -ml-2"
            >
                <Menu className="size-4" />
            </Button>

            <Link
                to="/"
                className="flex gap-2 items-center display-title text-base sm:text-lg no-underline"
            >
                <img src="/logo192.png" alt="App" className="size-8" />
                App
            </Link>

            <div className="ml-auto flex items-center gap-4 min-w-0">
                <UserChip user={user} onEditProfile={onEditProfile} />
                <div>
                    <OptimisticToggle />
                    <ThemeToggle />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onLogout}
                        aria-label="Выйти"
                        title="Выйти"
                    >
                        <LogOut className="size-4" />
                    </Button>
                </div>
            </div>
        </header>
    )
}

function UserChip({
    user,
    onEditProfile,
}: {
    user: PublicUser
    onEditProfile?: () => void
})
{
    const initials = getInitials(user)
    return (
        <div className="flex items-center gap-2 min-w-0 -mx-1.5 px-1.5">
            <div className="relative group/avatar shrink-0">
                <div
                    aria-hidden
                    className="size-8 rounded-full flex items-center justify-center text-xs font-medium text-white overflow-hidden bg-primary"
                >
                    {user.avatarUrl ? (
                        <img
                            src={user.avatarUrl}
                            alt=""
                            className="size-full object-cover"
                        />
                    ) : (
                        initials
                    )}
                </div>
                {onEditProfile && (
                    <button
                        type="button"
                        onClick={onEditProfile}
                        title="Редактировать профиль"
                        aria-label="Редактировать профиль"
                        className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer"
                    >
                        <Pencil className="size-3 text-white" />
                    </button>
                )}
            </div>
            <div className="hidden sm:block min-w-0 py-1">
                <div
                    className="text-sm font-medium truncate max-w-40"
                    title={user.fullName ?? user.email}
                >
                    {user.fullName
                        ? formatNameCompact(user.fullName)
                        : user.email}
                </div>
                <div className="text-xs text-muted-foreground -mt-0.5">
                    {ROLE_LABELS[user.role]}
                </div>
            </div>
        </div>
    )
}

function Sidebar({
    role,
    open,
    onClose,
}: {
    role: PublicUser['role']
    open: boolean
    onClose: () => void
})
{
    useEffect(() =>
    {
        function onKey(event: KeyboardEvent)
        {
            if (event.key === 'Escape') onClose()
        }
        if (open)
        {
            window.addEventListener('keydown', onKey)
            return () => window.removeEventListener('keydown', onKey)
        }
    }, [open, onClose])

    return (
        <>
            {open ? (
                <div
                    onClick={onClose}
                    className="lg:hidden fixed inset-0 z-30 bg-black/40 backdrop-blur-sm animate-in fade-in-0 duration-150"
                />
            ) : null}

            <aside
                className={cn(
                    'fixed left-0 top-14 z-40 h-[calc(100dvh-3.5rem)]',
                    SIDEBAR_W_CLASS,
                    'bg-sidebar/95 backdrop-blur border-r border-border',
                    'overflow-y-auto scroll-thin',
                    'transition-transform duration-200',
                    open
                        ? 'translate-x-0'
                        : '-translate-x-full lg:translate-x-0',
                )}
                aria-label="Боковая навигация"
            >
                <div className="lg:hidden flex justify-end p-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                        aria-label="Закрыть меню"
                    >
                        <X className="size-4" />
                    </Button>
                </div>
                <nav className="p-3 flex flex-col gap-1">
                    <NavLink to="/" icon={Home} exact onNavigate={onClose}>
                        Главная
                    </NavLink>

                    {role === 'admin' ? (
                        <>
                            <SectionLabel>Админка</SectionLabel>
                            <NavLink
                                to="/admin/users"
                                icon={Users}
                                onNavigate={onClose}
                            >
                                Пользователи
                            </NavLink>
                            <NavLink
                                to="/admin/oidc-providers"
                                icon={KeyRound}
                                onNavigate={onClose}
                            >
                                SSO-провайдеры
                            </NavLink>
                        </>
                    ) : null}
                </nav>
            </aside>
        </>
    )
}

function SectionLabel({ children }: { children: ReactNode })
{
    return <div className="island-kicker px-3 pt-4 pb-1">{children}</div>
}

function NavLink({
    to,
    icon: Icon,
    children,
    exact,
    onNavigate,
}: {
    to: '/' | '/admin/users' | '/admin/oidc-providers'
    icon: ComponentType<{ className?: string }>
    children: ReactNode
    exact?: boolean
    onNavigate: () => void
})
{
    return (
        <Link
            to={to}
            activeOptions={exact ? { exact: true } : undefined}
            activeProps={{
                className:
                    'bg-primary/15 text-primary font-medium hover:bg-primary/15 no-underline',
            }}
            onClick={onNavigate}
            className="flex items-center gap-3 px-3 py-2 rounded-md text-sm text-foreground hover:bg-surface transition-colors no-underline"
        >
            <Icon className="size-4 shrink-0" />
            <span className="truncate flex-1">{children}</span>
        </Link>
    )
}

function getInitials(user: PublicUser): string
{
    const source = user.fullName ?? user.email
    return source
        .split(/[\s@.]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((s) => s[0]?.toUpperCase() ?? '')
        .join('')
}
