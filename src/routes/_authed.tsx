import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { parseAsBoolean, useQueryState } from 'nuqs'

import { meFn } from '@/shared/auth/server-fns.ts'
import { ProfileEditModal } from '@/features/profile-edit'
import { AppShell } from '@/widgets/app-shell'

export const Route = createFileRoute('/_authed')({
    beforeLoad: async () =>
    {
        const user = await meFn()
        if (!user) throw redirect({ to: '/login' })
        return { user }
    },
    head: () => ({
        meta: [{ name: 'robots', content: 'noindex, nofollow' }],
    }),
    component: AuthedLayout,
})

function AuthedLayout()
{
    const { user } = Route.useRouteContext()
    const [welcome, setWelcome] = useQueryState(
        'welcome',
        parseAsBoolean.withOptions({ history: 'replace' }),
    )

    const [showProfile, setShowProfile] = useState(!!welcome)
    const [isWelcome, setIsWelcome] = useState(!!welcome)

    // Убираем ?welcome из URL тихо - это только UI-сигнал
    useEffect(() =>
    {
        if (welcome) void setWelcome(null)
    }, [welcome, setWelcome])

    function openEditProfile()
    {
        setShowProfile(true)
    }

    function closeEditProfile()
    {
        setShowProfile(false)
        setIsWelcome(false)
    }

    return (
        <AppShell user={user} onEditProfile={openEditProfile}>
            <Outlet />
            <ProfileEditModal
                user={user}
                open={showProfile}
                onClose={closeEditProfile}
                isWelcome={isWelcome}
            />
        </AppShell>
    )
}
