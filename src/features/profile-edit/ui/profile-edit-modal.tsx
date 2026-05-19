import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import type { PublicUser } from '@/shared/auth/public-user.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { Modal } from '@/shared/ui/modal.tsx'
import { updateMyProfileFn } from '@/features/profile-edit/api/profile-fns.ts'

type ProfileForm =
{
    fullName: string
    login: string
    avatarUrl: string
}

const LOGIN_RE = /^[a-z0-9_-]{3,32}$/

function computeInitials(name: string, email: string): string
{
    const trimmed = name.trim()
    if (trimmed)
    {
        const parts = trimmed.split(/\s+/)
        if (parts.length >= 2)
            return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase()
        return trimmed.slice(0, 2).toUpperCase()
    }
    return email.slice(0, 2).toUpperCase()
}

function isValidUrl(v: string): boolean
{
    if (!v) return true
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

export function ProfileEditModal({
    user,
    open,
    onClose,
    isWelcome = false,
}: {
    user: PublicUser
    open: boolean
    onClose: () => void
    isWelcome?: boolean
})
{
    const router = useRouter()

    const [form, setForm] = useState<ProfileForm>(() => ({
        fullName: user.fullName ?? '',
        login: user.login ?? '',
        avatarUrl: user.avatarUrl ?? '',
    }))

    const [errors, setErrors] = useState<
        Partial<Record<keyof ProfileForm, string>>
    >({})

    function setField<TKey extends keyof ProfileForm>(
        key: TKey,
        value: ProfileForm[TKey],
    )
    {
        setForm((prev) => ({ ...prev, [key]: value }))
        if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }))
    }

    function validate(): boolean
    {
        const next: Partial<Record<keyof ProfileForm, string>> = {}
        const login = form.login.trim()
        if (login && !LOGIN_RE.test(login))
            next.login = 'Строчные a-z, цифры 0-9, _ и -, длина 3–32'
        const avatarUrl = form.avatarUrl.trim()
        if (avatarUrl && !isValidUrl(avatarUrl))
            next.avatarUrl = 'Некорректный URL'
        setErrors(next)
        return Object.keys(next).length === 0
    }

    const mutation = useMutation({
        mutationFn: (data: Parameters<typeof updateMyProfileFn>[0]['data']) =>
            updateMyProfileFn({ data }),
        onSuccess: () =>
        {
            toast.success('Профиль сохранён')
            void router.invalidate()
            onClose()
        },
        onError: (err) =>
        {
            toast.error(
                err instanceof Error ? err.message : 'Ошибка сохранения',
            )
        },
    })

    function handleSubmit(e: React.FormEvent)
    {
        e.preventDefault()
        if (!validate() || mutation.isPending) return
        mutation.mutate({
            fullName: form.fullName.trim() || null,
            login: form.login.trim() || null,
            avatarUrl: form.avatarUrl.trim() || null,
        })
    }

    const initials = computeInitials(form.fullName, user.email)
    const avatarPreview = form.avatarUrl.trim()

    return (
        <Modal open={open} onClose={onClose} size="md" className="gap-0 p-0">
            {/* ─── Шапка ─────────────────────────────────────────────────── */}
            {isWelcome ? (
                <div className="px-6 pt-8 pb-12 rounded-t-2xl bg-primary text-primary-foreground text-center">
                    <p className="text-2xl font-bold tracking-tight">
                        Добро пожаловать!
                    </p>
                    <p className="mt-1.5 text-sm opacity-80 max-w-xs mx-auto">
                        Расскажите о себе - коллеги смогут вас найти по имени
                    </p>
                </div>
            ) : (
                <div className="flex items-center justify-between px-5 pt-5 pb-2">
                    <h2 className="text-lg font-semibold">
                        Редактировать профиль
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Закрыть"
                        className="size-8 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-surface hover:text-foreground transition-colors"
                    >
                        <X className="size-4" />
                    </button>
                </div>
            )}

            {/* ─── Аватар ────────────────────────────────────────────────── */}
            <div
                className={cn(
                    'flex flex-col items-center gap-3 pb-4',
                    isWelcome ? '-mt-8 px-6' : 'pt-2 px-6',
                )}
            >
                <div
                    aria-hidden
                    className="size-20 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-md ring-4 ring-card overflow-hidden select-none bg-primary"
                >
                    {avatarPreview && isValidUrl(avatarPreview) ? (
                        <img
                            src={avatarPreview}
                            alt=""
                            className="size-full object-cover"
                        />
                    ) : (
                        initials
                    )}
                </div>
            </div>

            {/* ─── Форма ─────────────────────────────────────────────────── */}
            <form
                onSubmit={handleSubmit}
                className="flex flex-col gap-4 px-6 pb-6"
            >
                {/* Полное имя */}
                <div className="flex flex-col gap-1.5">
                    <label
                        htmlFor="pef-fullName"
                        className="text-sm font-medium"
                    >
                        Полное имя
                    </label>
                    <input
                        id="pef-fullName"
                        type="text"
                        value={form.fullName}
                        onChange={(e) => setField('fullName', e.target.value)}
                        maxLength={120}
                        placeholder="Иван Иванов"
                        className="h-10 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary transition-colors"
                    />
                </div>

                {/* Логин */}
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="pef-login" className="text-sm font-medium">
                        Логин{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                            необязательно
                        </span>
                    </label>
                    <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none pointer-events-none">
                            @
                        </span>
                        <input
                            id="pef-login"
                            type="text"
                            value={form.login}
                            onChange={(e) =>
                                setField('login', e.target.value.toLowerCase())
                            }
                            maxLength={32}
                            placeholder="ivan_ivanov"
                            className={cn(
                                'h-10 w-full rounded-md border bg-card pl-7 pr-3 text-sm outline-none focus:border-primary transition-colors',
                                errors.login
                                    ? 'border-destructive'
                                    : 'border-input',
                            )}
                        />
                    </div>
                    {errors.login && (
                        <p className="text-xs text-destructive">
                            {errors.login}
                        </p>
                    )}
                </div>

                {/* URL аватара */}
                <div className="flex flex-col gap-1.5">
                    <label
                        htmlFor="pef-avatar"
                        className="text-sm font-medium"
                    >
                        URL аватара{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                            необязательно
                        </span>
                    </label>
                    <input
                        id="pef-avatar"
                        type="url"
                        value={form.avatarUrl}
                        onChange={(e) =>
                            setField('avatarUrl', e.target.value.trim())
                        }
                        placeholder="https://example.com/avatar.png"
                        className={cn(
                            'h-10 rounded-md border bg-card px-3 text-sm outline-none focus:border-primary transition-colors',
                            errors.avatarUrl
                                ? 'border-destructive'
                                : 'border-input',
                        )}
                    />
                    {errors.avatarUrl && (
                        <p className="text-xs text-destructive">
                            {errors.avatarUrl}
                        </p>
                    )}
                </div>

                {/* ─── Кнопки ─────────────────────────────────────────────── */}
                <div
                    className={cn(
                        'flex gap-3 pt-1',
                        isWelcome ? 'flex-col' : 'justify-end',
                    )}
                >
                    <Button
                        type="submit"
                        disabled={mutation.isPending}
                        className={isWelcome ? 'w-full' : ''}
                    >
                        {mutation.isPending
                            ? 'Сохранение...'
                            : isWelcome
                              ? 'Сохранить и войти'
                              : 'Сохранить'}
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        className={cn(isWelcome && 'text-muted-foreground')}
                    >
                        {isWelcome ? 'Пропустить' : 'Отмена'}
                    </Button>
                </div>
            </form>
        </Modal>
    )
}
