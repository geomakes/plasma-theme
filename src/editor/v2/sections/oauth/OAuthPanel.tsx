import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    CircleAlert,
    KeyRound,
    LoaderCircle,
    Pencil,
    Plus,
    RotateCcw,
    Trash2,
} from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Dialog, toast } from '@pterodactyl/sdk';
import { describeApiError } from '../../../../core/api/request';
import { ConfirmDialog } from '../../../../ui/ConfirmDialog';
import { CopyButton } from '../../../../ui/CopyButton';
import {
    createOAuthProvider,
    deleteOAuthProvider,
    fetchOAuthProviders,
    oauthCallbackUrl,
    reorderOAuthProviders,
    updateOAuthProvider,
    type OAuthProviderData,
    type OAuthProviderType,
} from '../../../editorApi';
import { CAPTCHA_PROVIDER_OPTIONS, PROVIDER_COPY, fieldElementId, type EditorOption } from '../../../editorModel';
import type { SettingsTabProps } from '../../../editorState';
import { EditorCard, SelectSetting, TextSetting, ToggleSetting, cx } from '../../kit';
import { publishSavedChange } from '../../../../core/liveSettings';

/*
 * OAuth & Auth — the Stitch panel of Integrations, OAuth & SEO: the provider list (add, edit,
 * reorder and remove against the extension's /oauth routes), public registration and captcha.
 * Providers save immediately; registration and captcha are draft settings saved with Save changes.
 * The captcha fields stay visible (so search and keyboard order are stable); a saved secret is
 * never pre-filled or echoed: the Panel only ever sends the mask.
 */

export type OAuthPanelProps = Pick<
    SettingsTabProps,
    'provider' | 'secrets' | 'secretConfigured' | 'onProvider' | 'onSecret'
>;

const OAUTH_QUERY_KEY = ['plasma-editor', 'oauth'] as const;

const PROVIDER_TYPE_OPTIONS: readonly EditorOption[] = [
    { value: 'discord', label: 'Discord' },
    { value: 'google', label: 'Google' },
];

const INPUT_CLASS =
    'h-9 w-full rounded-sm border border-light-outline bg-light-surface px-sm font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:border-dark-primary dark:focus:ring-dark-primary';
const PRIMARY_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-sm text-light-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary';
const PRIMARY_SMALL_BUTTON =
    'inline-flex h-8 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-sm text-light-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary';
const SECONDARY_BUTTON =
    'inline-flex h-7 shrink-0 items-center justify-center gap-xs rounded-sm border border-light-outline bg-light-surface px-sm font-label text-label-sm text-light-on-surface transition-colors hover:border-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-primary';
const FOOTER_SECONDARY_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-sm text-light-on-surface transition-colors hover:border-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-primary';
const ICON_BUTTON =
    'flex size-7 shrink-0 items-center justify-center rounded-sm border border-light-outline bg-light-surface text-light-on-surface-variant transition-colors hover:border-light-primary hover:text-light-on-surface disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:border-dark-primary dark:hover:text-dark-on-surface';
const DANGER_BUTTON =
    'inline-flex h-7 shrink-0 items-center justify-center gap-xs rounded-sm border border-light-outline bg-light-surface px-sm font-label text-label-sm text-light-on-surface-variant transition-colors hover:border-light-error hover:text-light-error disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:border-dark-error dark:hover:text-dark-error';
const ACTIVE_PILL =
    'shrink-0 rounded-full bg-light-success/15 px-sm py-0.5 font-label text-label-sm text-light-success dark:bg-dark-success/15 dark:text-dark-success';
const OFF_PILL =
    'shrink-0 rounded-full bg-light-surface-container-high px-sm py-0.5 font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';

type OAuthDialogState =
    | { readonly mode: 'new'; readonly providerType: OAuthProviderType }
    | { readonly mode: 'edit'; readonly provider: OAuthProviderData };

function providerTypeOf(provider: OAuthProviderData): OAuthProviderType {
    return provider.provider_type === 'google' ? 'google' : 'discord';
}

function nextProviderType(providers: readonly OAuthProviderData[]): OAuthProviderType | null {
    const used = new Set(providers.map(providerTypeOf));
    if (!used.has('discord')) return 'discord';
    if (!used.has('google')) return 'google';

    return null;
}

function markInk(colour: string): string {
    return colour.toLowerCase() === '#ffffff' ? '#1f1f1f' : '#ffffff';
}

/** A write-only secret: shows whether one is stored, never its value. */
function SecretInput({
    fieldKey,
    label,
    help,
    value,
    onChange,
    configured,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly configured: boolean;
}) {
    const id = fieldElementId(fieldKey);
    const controlId = `${id}-control`;

    return (
        <div id={id} className='flex flex-col gap-xs'>
            <div className='flex items-center justify-between gap-sm'>
                <label
                    htmlFor={controlId}
                    className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
                >
                    {label}
                </label>
                <span
                    className={cx(
                        'shrink-0 rounded-full px-sm py-0.5 font-label text-label-sm',
                        configured
                            ? 'bg-light-success/15 text-light-success dark:bg-dark-success/15 dark:text-dark-success'
                            : 'bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'
                    )}
                >
                    {configured ? 'Configured' : 'Not set'}
                </span>
            </div>
            <input
                id={controlId}
                type='password'
                className={INPUT_CLASS}
                value={value}
                onChange={(event) => onChange(event.currentTarget.value)}
                placeholder={
                    configured
                        ? 'Configured. Leave blank to keep the current value.'
                        : 'Not set. Enter a value to store it.'
                }
                maxLength={255}
                autoComplete='new-password'
                spellCheck={false}
            />
            {help !== undefined && (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {help}
                </p>
            )}
            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                Stored encrypted. The saved secret is never shown again.
            </p>
        </div>
    );
}

function CallbackUrl({
    label,
    url,
    copyLabel,
    help,
}: {
    readonly label?: string | undefined;
    readonly url: string;
    readonly copyLabel: string;
    readonly help?: string | undefined;
}) {
    return (
        <div className='flex min-w-0 flex-col gap-xs'>
            {label !== undefined && (
                <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                    {label}
                </span>
            )}
            <div className='flex min-w-0 items-start gap-xs'>
                <code className='flex min-h-9 min-w-0 flex-1 items-center break-all rounded-sm border border-light-outline bg-light-surface-container px-sm py-xs font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface-variant'>
                    {url}
                </code>
                <CopyButton text={url} label={copyLabel} />
            </div>
            {help !== undefined && (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {help}
                </p>
            )}
        </div>
    );
}

function ProviderCard({
    entry,
    index,
    count,
    reordering,
    onMove,
    onEdit,
    onRemove,
}: {
    readonly entry: OAuthProviderData;
    readonly index: number;
    readonly count: number;
    readonly reordering: boolean;
    readonly onMove: (index: number, delta: -1 | 1) => void;
    readonly onEdit: (provider: OAuthProviderData) => void;
    readonly onRemove: (provider: OAuthProviderData) => void;
}) {
    return (
        <li className='flex min-w-0 flex-col gap-sm rounded-sm border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface'>
            <div className='flex items-start justify-between gap-sm'>
                <div className='flex min-w-0 items-center gap-sm'>
                    <span
                        className='flex size-8 shrink-0 items-center justify-center rounded-sm font-label text-label-sm'
                        style={{ backgroundColor: entry.button_colour, color: markInk(entry.button_colour) }}
                        aria-hidden='true'
                    >
                        {entry.name.slice(0, 1)}
                    </span>
                    <div className='flex min-w-0 flex-col'>
                        <h3 className='truncate font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                            {entry.name}
                        </h3>
                        <p className='truncate font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            Client ID: {entry.client_id}
                        </p>
                    </div>
                </div>
                <span className={entry.enabled ? ACTIVE_PILL : OFF_PILL}>{entry.enabled ? 'Active' : 'Disabled'}</span>
            </div>

            <CallbackUrl
                url={entry.redirect_uri}
                copyLabel={`${entry.name} callback URL`}
                help={`Register this exact callback URL in the ${entry.name} developer dashboard.`}
            />

            <div className='flex flex-wrap items-center justify-between gap-sm border-t border-light-outline pt-sm dark:border-dark-outline'>
                <span
                    className={cx(
                        'font-label text-label-sm',
                        entry.has_client_secret
                            ? 'text-light-success dark:text-dark-success'
                            : 'text-light-warning dark:text-dark-warning'
                    )}
                >
                    {entry.has_client_secret ? 'Secret saved' : 'Secret missing'}
                </span>
                <div className='flex flex-wrap items-center gap-xs'>
                    <button
                        type='button'
                        aria-label={`Move ${entry.name} up`}
                        title={`Move ${entry.name} up`}
                        disabled={index === 0 || reordering}
                        onClick={() => onMove(index, -1)}
                        className={ICON_BUTTON}
                    >
                        <ArrowUp className='size-3.5' aria-hidden />
                    </button>
                    <button
                        type='button'
                        aria-label={`Move ${entry.name} down`}
                        title={`Move ${entry.name} down`}
                        disabled={index === count - 1 || reordering}
                        onClick={() => onMove(index, 1)}
                        className={ICON_BUTTON}
                    >
                        <ArrowDown className='size-3.5' aria-hidden />
                    </button>
                    <button
                        type='button'
                        aria-label={`Edit ${entry.name}`}
                        onClick={() => onEdit(entry)}
                        className={SECONDARY_BUTTON}
                    >
                        <Pencil className='size-3.5' aria-hidden />
                        Edit
                    </button>
                    <button
                        type='button'
                        aria-label={`Remove ${entry.name}`}
                        onClick={() => onRemove(entry)}
                        className={DANGER_BUTTON}
                    >
                        <Trash2 className='size-3.5' aria-hidden />
                        Remove
                    </button>
                </div>
            </div>
        </li>
    );
}

export default function OAuthPanel({ provider, secrets, secretConfigured, onProvider, onSecret }: OAuthPanelProps) {
    const queryClient = useQueryClient();
    const list = useQuery({
        queryKey: OAUTH_QUERY_KEY,
        queryFn: ({ signal }) => fetchOAuthProviders(signal),
    });
    const providers = list.data ?? [];
    const [dialog, setDialog] = useState<OAuthDialogState | null>(null);
    const [removing, setRemoving] = useState<OAuthProviderData | null>(null);

    const refresh = () => {
        publishSavedChange({ content: true });

        return queryClient.invalidateQueries({ queryKey: OAUTH_QUERY_KEY });
    };

    const remove = useMutation({
        mutationFn: (id: number) => deleteOAuthProvider(id),
        onSuccess: () => {
            toast.success('OAuth provider removed.');
            setRemoving(null);
            void refresh();
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const reorder = useMutation({
        mutationFn: (next: readonly { readonly id: number; readonly order: number }[]) => reorderOAuthProviders(next),
        onSuccess: (data) => {
            queryClient.setQueryData(OAUTH_QUERY_KEY, data);
            toast.success('Provider order saved.');
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const move = (index: number, delta: -1 | 1) => {
        const target = index + delta;
        const current = providers[index];
        const other = providers[target];
        if (current === undefined || other === undefined) return;
        const next = [...providers];
        next[index] = other;
        next[target] = current;
        reorder.mutate(next.map((entry, order) => ({ id: entry.id, order })));
    };

    const addType = nextProviderType(providers);
    const addDisabled = addType === null || list.isPending;

    return (
        <div className='flex flex-col gap-lg'>
            <EditorCard
                title='OAuth Providers'
                hint='Discord and Google sign-in. Providers and their order save immediately.'
                action={
                    <button
                        type='button'
                        onClick={() => {
                            if (addType !== null) setDialog({ mode: 'new', providerType: addType });
                        }}
                        disabled={addDisabled}
                        title={addType === null ? 'Discord and Google are both configured.' : undefined}
                        className={PRIMARY_SMALL_BUTTON}
                    >
                        <Plus className='size-4' aria-hidden />
                        Add Provider
                    </button>
                }
            >
                {list.isPending ? (
                    <div
                        role='status'
                        aria-busy='true'
                        aria-label='Loading OAuth providers'
                        className='flex flex-col gap-sm'
                    >
                        {[0, 1].map((index) => (
                            <div
                                key={index}
                                className='flex items-center gap-sm rounded-sm border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface'
                            >
                                <span className='block size-8 shrink-0 animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                                <div className='flex min-w-0 flex-1 flex-col gap-xs'>
                                    <span className='block h-3.5 w-32 animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                                    <span className='block h-3 w-48 max-w-full animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                                    <span className='block h-3 w-64 max-w-full animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : list.isError ? (
                    <div
                        role='alert'
                        className='flex flex-col gap-sm rounded-sm border border-light-error/40 bg-light-error/10 p-md dark:border-dark-error/40 dark:bg-dark-error/10'
                    >
                        <div className='flex items-center gap-sm'>
                            <CircleAlert
                                className='size-4 shrink-0 text-light-error dark:text-dark-error'
                                aria-hidden
                            />
                            <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                Could not load OAuth providers.
                            </span>
                        </div>
                        <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {describeApiError(list.error)}
                        </p>
                        <button
                            type='button'
                            onClick={() => void list.refetch()}
                            disabled={list.isFetching}
                            className={cx(SECONDARY_BUTTON, 'h-8 self-start')}
                        >
                            {list.isFetching ? (
                                <LoaderCircle className='size-4 animate-spin' aria-hidden />
                            ) : (
                                <RotateCcw className='size-3.5' aria-hidden />
                            )}
                            Try again
                        </button>
                    </div>
                ) : providers.length === 0 ? (
                    <div className='flex flex-col items-center justify-center gap-sm rounded-sm border border-dashed border-light-outline bg-light-surface p-lg text-center dark:border-dark-outline dark:bg-dark-surface'>
                        <span className='flex size-10 items-center justify-center rounded-sm bg-light-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary'>
                            <KeyRound className='size-5' aria-hidden />
                        </span>
                        <p className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                            No OAuth providers yet
                        </p>
                        <p className='max-w-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            Add Discord or Google so people can sign in with an existing account.
                        </p>
                        {addType !== null && (
                            <button
                                type='button'
                                onClick={() => setDialog({ mode: 'new', providerType: addType })}
                                className={cx(PRIMARY_SMALL_BUTTON, 'mt-xs')}
                            >
                                <Plus className='size-4' aria-hidden />
                                Add Provider
                            </button>
                        )}
                    </div>
                ) : (
                    <ul className='flex flex-col gap-sm' aria-label='OAuth providers'>
                        {providers.map((entry, index) => (
                            <ProviderCard
                                key={entry.id}
                                entry={entry}
                                index={index}
                                count={providers.length}
                                reordering={reorder.isPending}
                                onMove={move}
                                onEdit={(selected) => setDialog({ mode: 'edit', provider: selected })}
                                onRemove={(selected) => setRemoving(selected)}
                            />
                        ))}
                    </ul>
                )}
            </EditorCard>

            <ToggleSetting
                fieldKey='registration_enabled'
                label='Enable User Registration'
                help='Allow new users to create accounts on /auth/login. Saved with Save changes.'
                checked={provider.registration_enabled === true}
                onChange={(value) => onProvider('registration_enabled', value)}
            />

            <EditorCard
                title='Captcha Protection'
                hint='A challenge on sign-in and registration. Enforced once the site key and secret are both set; saved with Save changes.'
            >
                <SelectSetting
                    fieldKey='captcha_provider'
                    label={PROVIDER_COPY.captcha_provider.label}
                    help={PROVIDER_COPY.captcha_provider.help}
                    value={String(provider.captcha_provider ?? 'none')}
                    onChange={(value) => onProvider('captcha_provider', value)}
                    options={CAPTCHA_PROVIDER_OPTIONS}
                />
                <TextSetting
                    fieldKey='captcha_site_key'
                    label={PROVIDER_COPY.captcha_site_key.label}
                    help={PROVIDER_COPY.captcha_site_key.help}
                    value={String(provider.captcha_site_key ?? '')}
                    onChange={(value) => onProvider('captcha_site_key', value)}
                    maxLength={255}
                />
                <SecretInput
                    fieldKey='captcha_secret_key'
                    label={PROVIDER_COPY.captcha_secret_key.label}
                    help={PROVIDER_COPY.captcha_secret_key.help}
                    value={secrets.captcha_secret_key}
                    onChange={(value) => onSecret('captcha_secret_key', value)}
                    configured={secretConfigured.captcha_secret_key}
                />
            </EditorCard>

            {dialog !== null && (
                <OAuthProviderDialog
                    key={dialog.mode === 'new' ? `new-${dialog.providerType}` : `edit-${dialog.provider.id}`}
                    state={dialog}
                    onClose={() => setDialog(null)}
                    onSaved={() => void refresh()}
                />
            )}

            <ConfirmDialog
                open={removing !== null}
                onClose={() => {
                    if (!remove.isPending) setRemoving(null);
                }}
                title={removing === null ? 'Remove OAuth provider?' : `Remove ${removing.name}?`}
                description='People will no longer be able to sign in with this provider. Linked accounts stay on each user until they unlink them.'
                confirmLabel='Remove provider'
                tone='danger'
                pending={remove.isPending}
                onConfirm={() => {
                    if (removing !== null) remove.mutate(removing.id);
                }}
            />
        </div>
    );
}

interface OAuthProviderDialogProps {
    readonly state: OAuthDialogState;
    readonly onClose: () => void;
    readonly onSaved: () => void;
}

function SelectInput({
    fieldKey,
    label,
    help,
    value,
    onChange,
    options,
    disabled = false,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly options: readonly EditorOption[];
    readonly disabled?: boolean;
}) {
    const id = fieldElementId(fieldKey);

    return (
        <div id={id} className='flex flex-col gap-xs'>
            <label
                htmlFor={`${id}-control`}
                className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
            >
                {label}
            </label>
            <div className='relative'>
                <select
                    id={`${id}-control`}
                    className={cx(INPUT_CLASS, 'appearance-none pr-8 disabled:cursor-not-allowed disabled:opacity-60')}
                    value={value}
                    onChange={(event) => onChange(event.currentTarget.value)}
                    disabled={disabled}
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                <ChevronDown
                    className='pointer-events-none absolute top-1/2 right-sm size-4 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    aria-hidden
                />
            </div>
            {help !== undefined && (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {help}
                </p>
            )}
        </div>
    );
}

function OAuthProviderDialog({ state, onClose, onSaved }: OAuthProviderDialogProps) {
    const isNew = state.mode === 'new';
    const existing = state.mode === 'edit' ? state.provider : null;
    const [providerType, setProviderType] = useState<OAuthProviderType>(
        state.mode === 'new' ? state.providerType : providerTypeOf(state.provider)
    );
    const [clientId, setClientId] = useState(existing?.client_id ?? '');
    const [clientSecret, setClientSecret] = useState('');
    const [enabled, setEnabled] = useState(existing?.enabled ?? true);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const formId = useId();

    const callbackUrl = existing === null ? oauthCallbackUrl(providerType) : existing.redirect_uri;
    const providerName = providerType === 'google' ? 'Google' : 'Discord';
    const title = isNew ? 'Add OAuth provider' : `Edit ${existing?.name ?? 'provider'}`;

    const close = () => {
        if (!saving) onClose();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const id = clientId.trim();
        const secret = clientSecret.trim();
        setError('');

        if (id === '') {
            setError('Enter the client ID from the provider.');
            return;
        }
        if (isNew && secret === '') {
            setError('Enter the client secret from the provider.');
            return;
        }

        setSaving(true);
        try {
            if (existing === null) {
                await createOAuthProvider({
                    provider_type: providerType,
                    client_id: id,
                    client_secret: secret,
                    enabled,
                });
                toast.success(`${providerName} provider added.`);
            } else {
                await updateOAuthProvider(existing.id, {
                    provider_type: providerTypeOf(existing),
                    client_id: id,
                    enabled,
                    ...(secret === '' ? {} : { client_secret: secret }),
                });
                toast.success(`${existing.name} provider updated.`);
            }
            onSaved();
            onClose();
        } catch (cause) {
            const message = describeApiError(cause);
            setError(message);
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            open
            onClose={close}
            title={title}
            description='Use the client ID and secret from the provider developer dashboard.'
            preventExternalClose={saving}
            hideCloseIcon={saving}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className='flex flex-col gap-md'>
                <SelectInput
                    fieldKey='oauth_provider_type'
                    label='Provider'
                    help={
                        isNew
                            ? 'Discord and Google each need one provider.'
                            : 'The provider type cannot change after it is added.'
                    }
                    value={providerType}
                    onChange={(value) => setProviderType(value === 'google' ? 'google' : 'discord')}
                    options={PROVIDER_TYPE_OPTIONS}
                    disabled={!isNew}
                />
                <TextSetting
                    fieldKey='oauth_client_id'
                    label='Client ID'
                    value={clientId}
                    onChange={setClientId}
                    maxLength={2048}
                />
                <SecretInput
                    fieldKey='oauth_client_secret'
                    label='Client secret'
                    help={
                        isNew
                            ? 'Required. The client secret from the provider.'
                            : 'Leave blank to keep the stored secret. A new value replaces it.'
                    }
                    value={clientSecret}
                    onChange={setClientSecret}
                    configured={existing?.has_client_secret ?? false}
                />
                <CallbackUrl
                    label='Callback URL'
                    url={callbackUrl}
                    copyLabel='callback URL'
                    help={`Add this exact URL to the OAuth redirect or callback URL field in the ${providerName} developer dashboard.`}
                />
                <ToggleSetting
                    fieldKey='oauth_provider_enabled'
                    label='Show on the sign-in page'
                    help='Show this provider on the sign-in and register pages.'
                    checked={enabled}
                    onChange={setEnabled}
                />
                {error !== '' && (
                    <p
                        role='alert'
                        className='rounded-sm border border-light-error/40 bg-light-error/10 px-sm py-xs font-body text-body-sm text-light-error dark:border-dark-error/40 dark:bg-dark-error/10 dark:text-dark-error'
                    >
                        {error}
                    </p>
                )}
            </form>
            <Dialog.Footer>
                <button type='button' onClick={close} disabled={saving} className={FOOTER_SECONDARY_BUTTON}>
                    Cancel
                </button>
                <button type='submit' form={formId} disabled={saving} className={PRIMARY_BUTTON}>
                    {saving && <LoaderCircle className='size-4 animate-spin' aria-hidden />}
                    {isNew ? 'Add provider' : 'Save provider'}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}
