import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import type { OidcProvider } from '@/shared/db/schema/oidc-providers.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { Field } from '@/shared/ui/field.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Modal } from '@/shared/ui/modal.tsx'
import { Select } from '@/shared/ui/select.tsx'
import {
    createOidcProviderFn,
    deleteOidcProviderFn,
    listOidcProvidersFn,
    OidcProviderQueryKeys,
    updateOidcProviderFn,
} from '@/entities/oidc-provider'

export const Route = createFileRoute('/_authed/admin/oidc-providers')({
    head: () => ({
        meta: [{ title: 'SSO-провайдеры · Админка' }],
    }),
    component: OidcProvidersPage,
})

type AuthMethod = 'auto' | 'client_secret_basic' | 'client_secret_post' | 'none'

type FormValues =
{
    providerId: string
    providerName: string
    issuerUrl: string
    clientId: string
    clientSecret: string
    scopes: string
    authMethod: AuthMethod
    isEnabled: boolean
}

const emptyValues: FormValues =
{
    providerId: '',
    providerName: '',
    issuerUrl: '',
    clientId: '',
    clientSecret: '',
    scopes: 'openid profile email',
    authMethod: 'auto',
    isEnabled: true,
}

function toFormValues(p: OidcProvider): FormValues
{
    return {
        providerId: p.providerId,
        providerName: p.providerName,
        issuerUrl: p.issuerUrl,
        clientId: p.clientId,
        // Секрет не пре-заполняем (в API он есть, но в форме оставляем пустым:
        // пустая строка = «не менять секрет» на сервере).
        clientSecret: '',
        scopes: p.scopes,
        authMethod: p.authMethod,
        isEnabled: p.isEnabled,
    }
}

type Editing = { mode: 'new' } | { mode: 'edit'; id: string } | null

function OidcProvidersPage()
{
    const qc = useQueryClient()
    const providersQuery = useQuery({
        queryKey: OidcProviderQueryKeys.LIST,
        queryFn: () => listOidcProvidersFn(),
    })
    const [editing, setEditing] = useState<Editing>(null)
    const [deleting, setDeleting] = useState<OidcProvider | null>(null)

    const invalidate = () =>
    {
        // ALL покрывает и LIST (админка), и ENABLED (публичная /login).
        void qc.invalidateQueries({ queryKey: OidcProviderQueryKeys.ALL })
    }
    const closeAndInvalidate = () =>
    {
        invalidate()
        setEditing(null)
    }

    const createMutation = useMutation({
        mutationFn: (values: FormValues) =>
            createOidcProviderFn({ data: values }),
        onSuccess: closeAndInvalidate,
    })
    const updateMutation = useMutation({
        mutationFn: (params: { id: string; values: FormValues }) =>
            updateOidcProviderFn({
                data: {
                    id: params.id,
                    providerName: params.values.providerName,
                    issuerUrl: params.values.issuerUrl,
                    clientId: params.values.clientId,
                    // Пустую строку шлём как «не менять».
                    clientSecret:
                        params.values.clientSecret.length > 0
                            ? params.values.clientSecret
                            : undefined,
                    scopes: params.values.scopes,
                    authMethod: params.values.authMethod,
                    isEnabled: params.values.isEnabled,
                },
            }),
        onSuccess: closeAndInvalidate,
    })
    const deleteMutation = useMutation({
        mutationFn: (id: string) => deleteOidcProviderFn({ data: { id } }),
        onSuccess: () =>
        {
            invalidate()
            setDeleting(null)
        },
    })
    const toggleMutation = useMutation({
        mutationFn: (params: { id: string; isEnabled: boolean }) =>
            updateOidcProviderFn({
                data: { id: params.id, isEnabled: params.isEnabled },
            }),
        onSuccess: invalidate,
    })

    const rows = providersQuery.data ?? []

    return (
        <div className="flex flex-col gap-4 max-w-3xl mx-auto w-full">
            <header className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                    <h1 className="display-title text-2xl">SSO-провайдеры</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Управление OIDC-провайдерами для /login. Активные
                        отображаются как кнопки на странице входа.
                    </p>
                </div>
                {editing?.mode !== 'new' ? (
                    <Button
                        size="sm"
                        onClick={() => setEditing({ mode: 'new' })}
                    >
                        <Plus className="size-4" />
                        Добавить
                    </Button>
                ) : null}
            </header>

            {editing?.mode === 'new' ? (
                <OidcProviderForm
                    title="Новый провайдер"
                    initial={emptyValues}
                    isCreate
                    submitLabel="Создать"
                    pending={createMutation.isPending}
                    error={createMutation.error}
                    onCancel={() => setEditing(null)}
                    onSubmit={(v) => createMutation.mutate(v)}
                />
            ) : null}

            {providersQuery.isLoading ? (
                <div className="text-sm text-muted-foreground">Загрузка…</div>
            ) : null}

            {rows.length === 0 && !providersQuery.isLoading ? (
                <div className="island-shell rounded-2xl p-6 text-sm text-muted-foreground">
                    Ни одного OIDC-провайдера не настроено. Создайте первый, и
                    на странице входа появится соответствующая кнопка.
                </div>
            ) : null}

            <div className="flex flex-col gap-2">
                {rows.map((p) =>
                {
                    const isEditing =
                        editing?.mode === 'edit' && editing.id === p.id
                    if (isEditing)
                    {
                        return (
                            <OidcProviderForm
                                key={p.id}
                                title={`Правка: ${p.providerName}`}
                                initial={toFormValues(p)}
                                isCreate={false}
                                submitLabel="Сохранить"
                                pending={updateMutation.isPending}
                                error={updateMutation.error}
                                onCancel={() => setEditing(null)}
                                onSubmit={(v) =>
                                    updateMutation.mutate({
                                        id: p.id,
                                        values: v,
                                    })
                                }
                            />
                        )
                    }
                    return (
                        <div
                            key={p.id}
                            className={cn(
                                'island-shell rounded-2xl p-4 flex items-center gap-3 flex-wrap',
                                !p.isEnabled && 'opacity-60',
                            )}
                        >
                            <div className="flex-1 min-w-0">
                                <div className="font-medium truncate">
                                    {p.providerName}{' '}
                                    <span className="text-xs text-muted-foreground font-normal">
                                        ({p.providerId})
                                    </span>
                                </div>
                                <div className="text-xs text-muted-foreground truncate">
                                    {p.issuerUrl}
                                </div>
                            </div>
                            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={p.isEnabled}
                                    onChange={(e) =>
                                        toggleMutation.mutate({
                                            id: p.id,
                                            isEnabled: e.target.checked,
                                        })
                                    }
                                />
                                Включён
                            </label>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                    setEditing({ mode: 'edit', id: p.id })
                                }
                            >
                                <Pencil className="size-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleting(p)}
                            >
                                <Trash2 className="size-4 text-destructive" />
                            </Button>
                        </div>
                    )
                })}
            </div>

            {deleting ? (
                <Modal open onClose={() => setDeleting(null)}>
                    <h2 className="font-medium text-lg">
                        Удалить провайдер «{deleting.providerName}»?
                    </h2>
                    <p className="text-sm text-muted-foreground mt-2">
                        Пользователи, привязанные к этому провайдеру, потеряют
                        способ войти через него и смогут логиниться только по
                        паролю (если он у них настроен).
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

function OidcProviderForm({
    title,
    initial,
    isCreate,
    submitLabel,
    pending,
    error,
    onCancel,
    onSubmit,
}: {
    title: string
    initial: FormValues
    isCreate: boolean
    submitLabel: string
    pending: boolean
    error: unknown
    onCancel: () => void
    onSubmit: (values: FormValues) => void
})
{
    const [values, setValues] = useState<FormValues>(initial)

    return (
        <form
            onSubmit={(e) =>
            {
                e.preventDefault()
                onSubmit(values)
            }}
            className="island-shell rounded-2xl p-4 flex flex-col gap-3"
        >
            <h2 className="font-medium">{title}</h2>

            <Field
                label="Имя для кнопки"
                hint="Что увидит пользователь на /login"
            >
                <Input
                    value={values.providerName}
                    onChange={(e) =>
                        setValues((v) => ({
                            ...v,
                            providerName: e.target.value,
                        }))
                    }
                    placeholder="Keycloak РТА"
                    required
                />
            </Field>

            <Field
                label="Slug (provider_id)"
                hint="Используется в URL callback'а - менять после регистрации в IdP нельзя"
            >
                <Input
                    value={values.providerId}
                    onChange={(e) =>
                        setValues((v) => ({ ...v, providerId: e.target.value }))
                    }
                    placeholder="keycloak"
                    pattern="[a-z0-9_-]+"
                    required
                    disabled={!isCreate}
                />
            </Field>

            <Field
                label="Issuer URL"
                hint="Корень провайдера для discovery; например https://kc.example.com/realms/ota"
            >
                <Input
                    type="url"
                    value={values.issuerUrl}
                    onChange={(e) =>
                        setValues((v) => ({ ...v, issuerUrl: e.target.value }))
                    }
                    placeholder="https://kc.example.com/realms/ota"
                    required
                />
            </Field>

            <Field label="Client ID">
                <Input
                    value={values.clientId}
                    onChange={(e) =>
                        setValues((v) => ({ ...v, clientId: e.target.value }))
                    }
                    required
                />
            </Field>

            <Field
                label={
                    isCreate
                        ? 'Client Secret'
                        : 'Client Secret (оставьте пустым, чтобы не менять)'
                }
            >
                <Input
                    type="password"
                    autoComplete="new-password"
                    value={values.clientSecret}
                    onChange={(e) =>
                        setValues((v) => ({
                            ...v,
                            clientSecret: e.target.value,
                        }))
                    }
                    required={isCreate}
                />
            </Field>

            <Field
                label="Scopes"
                hint="Через пробел. Минимум `openid`; для email/имени - `openid profile email`"
            >
                <Input
                    value={values.scopes}
                    onChange={(e) =>
                        setValues((v) => ({ ...v, scopes: e.target.value }))
                    }
                    required
                />
            </Field>

            <Field
                label="Метод аутентификации клиента"
                hint="auto - по metadata. Если IdP возвращает invalid_client: для public-клиентов (Keycloak: Client authentication = OFF) ставь `none`, для confidential - попробуй `client_secret_basic` или `client_secret_post`."
            >
                <Select
                    value={values.authMethod}
                    onChange={(e) =>
                        setValues((v) => ({
                            ...v,
                            authMethod: e.target.value as AuthMethod,
                        }))
                    }
                >
                    <option value="auto">auto (по metadata)</option>
                    <option value="client_secret_basic">
                        client_secret_basic (HTTP Basic)
                    </option>
                    <option value="client_secret_post">
                        client_secret_post (form body)
                    </option>
                    <option value="none">none (public-клиент)</option>
                </Select>
            </Field>

            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                <input
                    type="checkbox"
                    checked={values.isEnabled}
                    onChange={(e) =>
                        setValues((v) => ({
                            ...v,
                            isEnabled: e.target.checked,
                        }))
                    }
                />
                Активен (показывается на /login)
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
                    {pending ? 'Сохранение…' : submitLabel}
                </Button>
            </div>
        </form>
    )
}
