import {
    useInfiniteQuery,
    useMutation,
    useQueryClient,
} from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/shared/ui/button.tsx'
import { Field } from '@/shared/ui/field.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Modal } from '@/shared/ui/modal.tsx'
import { Select } from '@/shared/ui/select.tsx'
import { LoadMoreFooter } from '@/shared/ui/load-more-footer.tsx'
import { DEFAULT_PAGE_SIZE } from '@/shared/lib/pagination.ts'
import {
    UserQueryKeys,
    changeUserPasswordFn,
    createUserFn,
    deleteUserFn,
    listUsersPageFn,
    updateUserFn,
} from '@/entities/user'
import type { AdminUser } from '@/entities/user'

export const Route = createFileRoute('/_authed/admin/users')({
    head: () => ({ meta: [{ title: 'Пользователи · Админка' }] }),
    component: UsersPage,
})

type Role = 'admin' | 'user'

type FormValues =
{
    email: string
    login: string
    fullName: string
    avatarUrl: string
    role: Role
    isBlocked: boolean
}

const emptyValues: FormValues =
{
    email: '',
    login: '',
    fullName: '',
    avatarUrl: '',
    role: 'user',
    isBlocked: false,
}

function toFormValues(u: AdminUser): FormValues
{
    return {
        email: u.email,
        login: u.login ?? '',
        fullName: u.fullName ?? '',
        avatarUrl: u.avatarUrl ?? '',
        role: u.role,
        isBlocked: u.isBlocked,
    }
}

function fromForm(v: FormValues)
{
    return {
        email: v.email.trim().toLowerCase(),
        login: v.login.trim() ? v.login.trim().toLowerCase() : null,
        fullName: v.fullName.trim() || null,
        avatarUrl: v.avatarUrl.trim() || null,
        role: v.role,
        isBlocked: v.isBlocked,
    }
}

function UsersPage()
{
    const qc = useQueryClient()
    const [search, setSearch] = useState('')
    const [editing, setEditing] = useState<
        { mode: 'new' } | { mode: 'edit'; user: AdminUser } | null
    >(null)
    const [deleting, setDeleting] = useState<AdminUser | null>(null)
    const [resettingPassword, setResettingPassword] = useState<AdminUser | null>(
        null,
    )

    const usersQuery = useInfiniteQuery({
        queryKey: [...UserQueryKeys.PAGE, search],
        initialPageParam: 0,
        queryFn: ({ pageParam }) =>
            listUsersPageFn({
                data: {
                    offset: pageParam,
                    limit: DEFAULT_PAGE_SIZE,
                    search: search || undefined,
                },
            }),
        getNextPageParam: (last) =>
        {
            const next = last.offset + last.rows.length
            return next < last.total ? next : undefined
        },
    })

    const rows = useMemo(
        () => usersQuery.data?.pages.flatMap((p) => p.rows) ?? [],
        [usersQuery.data],
    )

    const invalidate = () =>
        void qc.invalidateQueries({ queryKey: UserQueryKeys.ALL })

    const createMutation = useMutation({
        mutationFn: (params: { values: FormValues; password: string }) =>
            createUserFn({
                data: { ...fromForm(params.values), password: params.password },
            }),
        onSuccess: () =>
        {
            invalidate()
            setEditing(null)
        },
    })

    const updateMutation = useMutation({
        mutationFn: (params: { id: string; values: FormValues }) =>
            updateUserFn({
                data: { id: params.id, ...fromForm(params.values) },
            }),
        onSuccess: () =>
        {
            invalidate()
            setEditing(null)
        },
    })

    const deleteMutation = useMutation({
        mutationFn: (id: string) => deleteUserFn({ data: { id } }),
        onSuccess: () =>
        {
            invalidate()
            setDeleting(null)
        },
    })

    const passwordMutation = useMutation({
        mutationFn: (params: { id: string; password: string }) =>
            changeUserPasswordFn({ data: params }),
        onSuccess: () => setResettingPassword(null),
    })

    return (
        <div className="flex flex-col gap-4 max-w-3xl mx-auto w-full">
            <header className="flex items-center justify-between gap-2 flex-wrap">
                <h1 className="display-title text-2xl">Пользователи</h1>
                <Button size="sm" onClick={() => setEditing({ mode: 'new' })}>
                    <Plus className="size-4" />
                    Добавить
                </Button>
            </header>

            <Input
                placeholder="Поиск по имени, email, логину…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />

            <div className="flex flex-col gap-2">
                {rows.map((u) => (
                    <div
                        key={u.id}
                        className="island-shell rounded-2xl p-4 flex items-center gap-3"
                    >
                        <div className="flex-1 min-w-0">
                            <div className="font-medium truncate">
                                {u.fullName ?? u.email}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">
                                {u.email}
                                {u.login ? ` · @${u.login}` : ''} · {u.role}
                                {u.isBlocked ? ' · заблокирован' : ''}
                            </div>
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                                setEditing({ mode: 'edit', user: u })
                            }
                            title="Редактировать"
                        >
                            <Pencil className="size-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setResettingPassword(u)}
                        >
                            Пароль
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleting(u)}
                            title="Удалить"
                        >
                            <Trash2 className="size-4 text-destructive" />
                        </Button>
                    </div>
                ))}
            </div>

            {rows.length === 0 && !usersQuery.isLoading ? (
                <div className="text-sm text-muted-foreground">
                    Пользователей не найдено
                </div>
            ) : null}

            <LoadMoreFooter
                loaded={rows.length}
                total={usersQuery.data?.pages[0]?.total ?? 0}
                isFetching={usersQuery.isFetchingNextPage}
                hasMore={!!usersQuery.hasNextPage}
                onLoadMore={() => void usersQuery.fetchNextPage()}
            />

            {editing ? (
                <UserFormModal
                    title={
                        editing.mode === 'new'
                            ? 'Новый пользователь'
                            : 'Редактирование'
                    }
                    initial={
                        editing.mode === 'new'
                            ? emptyValues
                            : toFormValues(editing.user)
                    }
                    isCreate={editing.mode === 'new'}
                    pending={createMutation.isPending || updateMutation.isPending}
                    error={createMutation.error ?? updateMutation.error}
                    onCancel={() => setEditing(null)}
                    onSubmit={(values, password) =>
                    {
                        if (editing.mode === 'new')
                        {
                            createMutation.mutate({ values, password })
                        }
                        else
                        {
                            updateMutation.mutate({
                                id: editing.user.id,
                                values,
                            })
                        }
                    }}
                />
            ) : null}

            {resettingPassword ? (
                <PasswordModal
                    user={resettingPassword}
                    pending={passwordMutation.isPending}
                    error={passwordMutation.error}
                    onCancel={() => setResettingPassword(null)}
                    onSubmit={(password) =>
                        passwordMutation.mutate({
                            id: resettingPassword.id,
                            password,
                        })
                    }
                />
            ) : null}

            {deleting ? (
                <Modal open onClose={() => setDeleting(null)}>
                    <h2 className="font-medium text-lg">
                        Удалить пользователя «
                        {deleting.fullName ?? deleting.email}»?
                    </h2>
                    <p className="text-sm text-muted-foreground mt-2">
                        Действие необратимо. Все сессии будут сброшены.
                    </p>
                    <div className="flex justify-end gap-2 mt-4">
                        <Button
                            variant="ghost"
                            onClick={() => setDeleting(null)}
                        >
                            Отмена
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(deleting.id)}
                        >
                            {deleteMutation.isPending ? 'Удаляем…' : 'Удалить'}
                        </Button>
                    </div>
                </Modal>
            ) : null}
        </div>
    )
}

function UserFormModal({
    title,
    initial,
    isCreate,
    pending,
    error,
    onCancel,
    onSubmit,
}: {
    title: string
    initial: FormValues
    isCreate: boolean
    pending: boolean
    error: unknown
    onCancel: () => void
    onSubmit: (values: FormValues, password: string) => void
})
{
    const [values, setValues] = useState<FormValues>(initial)
    const [password, setPassword] = useState('')

    return (
        <Modal open onClose={onCancel} size="md">
            <form
                onSubmit={(e) =>
                {
                    e.preventDefault()
                    onSubmit(values, password)
                }}
                className="flex flex-col gap-3"
            >
                <h2 className="font-medium text-lg">{title}</h2>

                <Field label="Email">
                    <Input
                        type="email"
                        value={values.email}
                        onChange={(e) =>
                            setValues((v) => ({ ...v, email: e.target.value }))
                        }
                        required
                    />
                </Field>

                <Field label="Логин (опционально)">
                    <Input
                        value={values.login}
                        onChange={(e) =>
                            setValues((v) => ({
                                ...v,
                                login: e.target.value.toLowerCase(),
                            }))
                        }
                        placeholder="a-z, 0-9, _, -, длина 3..32"
                    />
                </Field>

                <Field label="Полное имя">
                    <Input
                        value={values.fullName}
                        onChange={(e) =>
                            setValues((v) => ({
                                ...v,
                                fullName: e.target.value,
                            }))
                        }
                    />
                </Field>

                <Field label="URL аватара">
                    <Input
                        type="url"
                        value={values.avatarUrl}
                        onChange={(e) =>
                            setValues((v) => ({
                                ...v,
                                avatarUrl: e.target.value,
                            }))
                        }
                    />
                </Field>

                <Field label="Роль">
                    <Select
                        value={values.role}
                        onChange={(e) =>
                            setValues((v) => ({
                                ...v,
                                role: e.target.value as Role,
                            }))
                        }
                    >
                        <option value="user">Пользователь</option>
                        <option value="admin">Админ</option>
                    </Select>
                </Field>

                {isCreate ? (
                    <Field label="Пароль" hint="Минимум 8 символов">
                        <Input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="new-password"
                            required
                            minLength={8}
                        />
                    </Field>
                ) : null}

                <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={values.isBlocked}
                        onChange={(e) =>
                            setValues((v) => ({
                                ...v,
                                isBlocked: e.target.checked,
                            }))
                        }
                    />
                    Заблокирован
                </label>

                {error ? (
                    <div className="text-sm text-destructive">
                        {error instanceof Error ? error.message : 'Ошибка'}
                    </div>
                ) : null}

                <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        Отмена
                    </Button>
                    <Button type="submit" disabled={pending}>
                        {pending
                            ? 'Сохранение…'
                            : isCreate
                              ? 'Создать'
                              : 'Сохранить'}
                    </Button>
                </div>
            </form>
        </Modal>
    )
}

function PasswordModal({
    user,
    pending,
    error,
    onCancel,
    onSubmit,
}: {
    user: AdminUser
    pending: boolean
    error: unknown
    onCancel: () => void
    onSubmit: (password: string) => void
})
{
    const [password, setPassword] = useState('')
    return (
        <Modal open onClose={onCancel} size="sm">
            <form
                onSubmit={(e) =>
                {
                    e.preventDefault()
                    onSubmit(password)
                }}
                className="flex flex-col gap-3"
            >
                <h2 className="font-medium text-lg">
                    Новый пароль для {user.fullName ?? user.email}
                </h2>
                <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Минимум 8 символов"
                    required
                    minLength={8}
                />
                {error ? (
                    <div className="text-sm text-destructive">
                        {error instanceof Error ? error.message : 'Ошибка'}
                    </div>
                ) : null}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        Отмена
                    </Button>
                    <Button type="submit" disabled={pending}>
                        {pending ? 'Сохранение…' : 'Сохранить'}
                    </Button>
                </div>
            </form>
        </Modal>
    )
}
