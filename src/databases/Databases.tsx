import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog, toast } from '@pterodactyl/sdk';
import { type ServerDatabaseItem, type ServerDatabasesModel, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog, confirmationMatches } from '../ui/ConfirmDialog';
import { CopyButton } from '../ui/CopyButton';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { copyText } from '../ui/clipboard';
import { useAutoFocus } from '../ui/focus';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const ICON_BUTTON =
    'inline-flex h-9 w-9 items-center justify-center rounded-sm border border-light-outline bg-light-surface-container-high text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant dark:hover:text-dark-primary-text';

const CARD =
    'flex flex-wrap items-center justify-between gap-lg rounded-lg border border-light-outline bg-light-surface-container p-lg transition-colors duration-state-change ease-state-change hover:border-light-primary/40 dark:border-dark-outline dark:bg-dark-surface-container dark:hover:border-dark-primary/40';

const FIELD_INPUT =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-md font-mono text-mono-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const FIELD_LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const FIELD_HELP = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
const FIELD_ERROR = 'font-body text-body-sm text-light-error dark:text-dark-error';

const DIALOG_BODY = 'flex flex-col gap-md';
const DIALOG_ACTIONS = 'flex flex-wrap items-center justify-end gap-sm';

/** Deleting a database is confirmed by its full name or by its server-less short name. */
function databaseNameConfirms(typed: string, required: string, shortName: string): boolean {
    return confirmationMatches(typed, required) || (shortName !== '' && typed === shortName);
}

/** The databases list and page header while the page model loads: real heading, skeleton rows. */
export function DatabasesLoading() {
    const { t } = useT('databases');

    return (
        <>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-md dark:border-dark-outline'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <Skeleton className='h-5 w-72' />
            </header>
            <SkeletonGroup label={t('loading')} className='flex flex-col gap-md'>
                {[0, 1, 2].map((index) => (
                    <div key={index} className={cn(CARD, 'pointer-events-none')}>
                        <div className='flex items-center gap-md'>
                            <Skeleton className='h-11 w-11 rounded' />
                            <div className='flex flex-col gap-xs'>
                                <Skeleton className='h-5 w-48' />
                                <Skeleton className='h-4 w-80 max-w-full' />
                            </div>
                        </div>
                        <Skeleton className='h-9 w-64 rounded-sm' />
                    </div>
                ))}
            </SkeletonGroup>
        </>
    );
}

function FieldError({ id, children }: { readonly id: string; readonly children: ReactNode }) {
    return (
        <p id={id} className={FIELD_ERROR}>
            {children}
        </p>
    );
}

function CreateDatabaseDialog({
    model,
    onClose,
}: {
    readonly model: ServerDatabasesModel;
    readonly onClose: () => void;
}) {
    const { t } = useT('databases');
    const nameId = useId();
    const nameErrorId = `${nameId}-error`;
    const connectionsId = useId();
    const connectionsErrorId = `${connectionsId}-error`;
    const formId = useId();
    useAutoFocus(nameId);
    const [name, setName] = useState('');
    const [connections, setConnections] = useState('%');
    const [nameError, setNameError] = useState<string | undefined>(undefined);
    const [connectionsError, setConnectionsError] = useState<string | undefined>(undefined);
    const [submitting, setSubmitting] = useState(false);

    const validate = (nextName: string, nextConnections: string): boolean => {
        const nameMessage = model.validate.name(nextName) === undefined ? undefined : t('name_invalid');
        const connectionsMessage =
            model.validate.connectionsFrom(nextConnections) === undefined ? undefined : t('connections_invalid');
        setNameError(nameMessage);
        setConnectionsError(connectionsMessage);

        return nameMessage === undefined && connectionsMessage === undefined;
    };

    const close = () => {
        if (!submitting) onClose();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting) return;

        const nextName = name.trim();
        const nextConnections = connections.trim();
        if (!validate(nextName, nextConnections)) return;

        setSubmitting(true);
        try {
            await model.actions.create({ name: nextName, connectionsFrom: nextConnections });
            onClose();
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog
            open
            onClose={close}
            title={t('create_title')}
            preventExternalClose={submitting}
            hideCloseIcon={submitting}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className={DIALOG_BODY} noValidate>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={nameId} className={FIELD_LABEL}>
                        {t('name_label')}
                    </label>
                    <input
                        id={nameId}
                        type='text'
                        value={name}
                        autoComplete='off'
                        spellCheck={false}
                        disabled={submitting}
                        placeholder={t('name_placeholder')}
                        aria-invalid={nameError === undefined ? undefined : true}
                        aria-describedby={nameError === undefined ? undefined : nameErrorId}
                        onChange={(event) => {
                            setName(event.currentTarget.value);
                            if (nameError !== undefined) setNameError(undefined);
                        }}
                        className={FIELD_INPUT}
                    />
                    {nameError !== undefined ? (
                        <FieldError id={nameErrorId}>{nameError}</FieldError>
                    ) : (
                        <p className={FIELD_HELP}>{t('name_description')}</p>
                    )}
                </div>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={connectionsId} className={FIELD_LABEL}>
                        {t('connections_label')}
                    </label>
                    <input
                        id={connectionsId}
                        type='text'
                        value={connections}
                        autoComplete='off'
                        spellCheck={false}
                        disabled={submitting}
                        placeholder={t('connections_placeholder')}
                        aria-invalid={connectionsError === undefined ? undefined : true}
                        aria-describedby={connectionsError === undefined ? undefined : connectionsErrorId}
                        onChange={(event) => {
                            setConnections(event.currentTarget.value);
                            if (connectionsError !== undefined) setConnectionsError(undefined);
                        }}
                        className={FIELD_INPUT}
                    />
                    {connectionsError !== undefined ? (
                        <FieldError id={connectionsErrorId}>{connectionsError}</FieldError>
                    ) : (
                        <p className={FIELD_HELP}>{t('connections_description')}</p>
                    )}
                </div>
            </form>
            <Dialog.Footer>
                <div className={DIALOG_ACTIONS}>
                    <button type='button' onClick={close} disabled={submitting} className={QUIET_BUTTON}>
                        {t('cancel')}
                    </button>
                    <button
                        type='submit'
                        form={formId}
                        disabled={submitting}
                        className={PRIMARY_BUTTON}
                        aria-busy={submitting}
                    >
                        <Icon name='add' className='text-title-md' />
                        {submitting ? t('creating') : t('create_submit')}
                    </button>
                </div>
            </Dialog.Footer>
        </Dialog>
    );
}

function CredentialRow({ label, children }: { readonly label: string; readonly children: ReactNode }) {
    return (
        <div className='flex flex-col gap-xs'>
            <span className={FIELD_LABEL}>{label}</span>
            {children}
        </div>
    );
}

const CODE_VALUE =
    'min-w-0 flex-1 break-all rounded-sm border border-light-outline bg-light-surface px-md py-sm font-mono text-mono-sm text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface';

function CredentialsDialog({
    model,
    database,
    onClose,
    onRotate,
}: {
    readonly model: ServerDatabasesModel;
    readonly database: ServerDatabaseItem;
    readonly onClose: () => void;
    readonly onRotate: () => void;
}) {
    const { t } = useT('databases');
    const [revealed, setRevealed] = useState(false);
    const password = model.permissions.viewPassword ? database.password : null;
    // The panel URL-encodes the password, so the parameter is masked, not the password's own text.
    const jdbcVisible =
        password !== null && !revealed ? database.jdbc.replace(/([?&]password=)[^&]*/, '$1••••••••') : database.jdbc;

    const copyProps = (fieldKey: string) => {
        const field = t(fieldKey);

        return {
            label: field,
            ariaLabel: t('copy_aria', { field }),
            copiedMessage: t('copied_field', { field }),
            failedMessage: t('copy_failed', { field }),
        };
    };

    return (
        <Dialog open onClose={onClose} title={t('credentials_for', { name: database.name })}>
            <div className='flex max-h-[70vh] flex-col gap-md overflow-y-auto pr-xs'>
                <CredentialRow label={t('endpoint_label')}>
                    <div className='flex items-center gap-sm'>
                        <code className={CODE_VALUE}>{database.endpoint}</code>
                        <CopyButton text={database.endpoint} {...copyProps('field_endpoint')} />
                    </div>
                </CredentialRow>
                <CredentialRow label={t('username_label')}>
                    <div className='flex items-center gap-sm'>
                        <code className={CODE_VALUE}>{database.username}</code>
                        <CopyButton text={database.username} {...copyProps('field_username')} />
                    </div>
                </CredentialRow>
                <CredentialRow label={t('password_label')}>
                    {password === null ? (
                        <p className={FIELD_HELP}>
                            {model.permissions.viewPassword ? t('password_not_set') : t('password_unavailable')}
                        </p>
                    ) : (
                        <div className='flex items-center gap-sm'>
                            <code className={CODE_VALUE}>{revealed ? password : '••••••••••••'}</code>
                            <button
                                type='button'
                                onClick={() => setRevealed((shown) => !shown)}
                                aria-label={revealed ? t('hide_password') : t('show_password')}
                                title={revealed ? t('hide_password') : t('show_password')}
                                aria-pressed={revealed}
                                className={ICON_BUTTON}
                            >
                                <Icon name={revealed ? 'visibility_off' : 'visibility'} className='text-body-md' />
                            </button>
                            <CopyButton text={password} {...copyProps('field_password')} />
                        </div>
                    )}
                </CredentialRow>
                <CredentialRow label={t('connections_field_label')}>
                    <code className={CODE_VALUE}>
                        {database.connectionsFrom === '' ? '%' : database.connectionsFrom}
                    </code>
                </CredentialRow>
                <CredentialRow label={t('jdbc_label')}>
                    <div className='flex items-start gap-sm'>
                        <code className={cn(CODE_VALUE, 'whitespace-pre-wrap')}>{jdbcVisible}</code>
                        <CopyButton text={database.jdbc} {...copyProps('field_jdbc')} />
                    </div>
                </CredentialRow>
            </div>
            <Dialog.Footer>
                <div className={DIALOG_ACTIONS}>
                    {model.permissions.update && (
                        <button type='button' onClick={onRotate} className={QUIET_BUTTON}>
                            <Icon name='autorenew' className='text-body-md' />
                            {t('rotate_confirm')}
                        </button>
                    )}
                    <button type='button' onClick={onClose} className={PRIMARY_BUTTON}>
                        {t('close')}
                    </button>
                </div>
            </Dialog.Footer>
        </Dialog>
    );
}

function DatabaseCard({
    model,
    database,
    onCredentials,
    onRotate,
    onDelete,
}: {
    readonly model: ServerDatabasesModel;
    readonly database: ServerDatabaseItem;
    readonly onCredentials: () => void;
    readonly onRotate: () => void;
    readonly onDelete: () => void;
}) {
    const { t } = useT('databases');
    const rotating = model.rotating.includes(database.id);
    const [copying, setCopying] = useState(false);

    const copyHost = async () => {
        setCopying(true);
        const copied = await copyText(database.endpoint);
        setCopying(false);
        if (copied) toast.success(t('host_copied'));
        else toast.error(t('copy_failed', { field: t('field_host') }));
    };

    const connections = database.connectionsFrom === '' ? '%' : database.connectionsFrom;

    return (
        <article className={CARD}>
            <div className='flex min-w-0 items-center gap-md'>
                <div
                    className='flex h-11 w-11 shrink-0 items-center justify-center rounded border border-light-primary/30 bg-light-primary/15 text-light-primary dark:border-dark-primary/30 dark:bg-dark-primary/15 dark:text-dark-primary-text'
                    aria-hidden='true'
                >
                    <Icon name='database' className='text-headline-md' />
                </div>
                <div className='min-w-0'>
                    <div className='flex flex-wrap items-center gap-sm'>
                        <h2 className='break-all font-mono text-title-md text-light-on-surface dark:text-dark-on-surface'>
                            {database.name}
                        </h2>
                        <CopyButton
                            text={database.name}
                            label={database.name}
                            ariaLabel={t('copy_name_aria')}
                            copiedMessage={t('copy_name_copied')}
                            failedMessage={t('copy_name_failed')}
                        />
                        {database.jdbc.startsWith('jdbc:mysql:') && (
                            <span className='rounded-full bg-light-success/15 px-sm py-0.5 font-label text-label-sm text-light-success dark:bg-dark-success/15 dark:text-dark-success'>
                                {t('engine_mysql')}
                            </span>
                        )}
                    </div>
                    <p className='mt-xs break-words font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('meta', {
                            endpoint: database.endpoint,
                            username: database.username,
                            connections,
                        })}
                    </p>
                </div>
            </div>

            <div className='flex flex-wrap items-center gap-sm'>
                <button type='button' onClick={() => void copyHost()} disabled={copying} className={QUIET_BUTTON}>
                    <Icon name='content_copy' className='text-body-md' />
                    {t('copy_host')}
                </button>
                <button type='button' onClick={onCredentials} className={QUIET_BUTTON}>
                    <Icon name='visibility' className='text-body-md' />
                    {t('credentials')}
                </button>
                {model.permissions.update && (
                    <button
                        type='button'
                        onClick={onRotate}
                        disabled={rotating}
                        aria-label={t('rotate_aria', { name: database.name })}
                        title={t('rotate_aria', { name: database.name })}
                        aria-busy={rotating}
                        className={cn(ICON_BUTTON, 'hover:text-light-warning dark:hover:text-dark-warning')}
                    >
                        <Icon name='autorenew' className={cn('text-body-md', rotating && 'animate-spin')} />
                    </button>
                )}
                {model.permissions.delete && (
                    <button
                        type='button'
                        onClick={onDelete}
                        aria-label={t('delete_aria', { name: database.name })}
                        title={t('delete_aria', { name: database.name })}
                        className={cn(ICON_BUTTON, 'hover:text-light-error dark:hover:text-dark-error')}
                    >
                        <Icon name='delete' className='text-body-md' />
                    </button>
                )}
            </div>
        </article>
    );
}

/**
 * `server.databases`: the Stitch databases page. The database cards carry the real name, endpoint,
 * user and connection host, and the header counts the server's quota. Creating, revealing the
 * password, rotating it and deleting are the model's actions; every action is gated by its
 * permission and the destructive ones ask first (deleting accepts the full or short database name).
 */
export default function Databases({ model, className }: ViewProps<'server.databases'>) {
    const { t } = useT('databases');
    const [createOpen, setCreateOpen] = useState(false);
    const [credentials, setCredentials] = useState<ServerDatabaseItem | null>(null);
    const [deleting, setDeleting] = useState<ServerDatabaseItem | null>(null);
    const [rotating, setRotating] = useState<ServerDatabaseItem | null>(null);
    const [deletePending, setDeletePending] = useState(false);
    const [rotatePending, setRotatePending] = useState(false);

    if (model.loading) {
        return (
            <div className={cn('flex flex-col gap-lg', className)}>
                <DatabasesLoading />
            </div>
        );
    }

    const count = model.databases.length;

    const confirmDelete = async () => {
        if (deleting === null || deletePending) return;
        setDeletePending(true);
        try {
            await model.actions.remove(deleting.id);
            setDeleting(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setDeletePending(false);
        }
    };

    const confirmRotate = async () => {
        if (rotating === null || rotatePending) return;
        setRotatePending(true);
        try {
            await model.actions.rotatePassword(rotating.id);
            setRotating(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setRotatePending(false);
        }
    };

    return (
        <div className={cn('flex flex-col gap-lg', className)}>
            <header className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <div className='flex flex-col gap-xs'>
                    <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('title')}
                    </h1>
                    {model.limit > 0 ? (
                        <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {t('usage_prefix')}{' '}
                            <span className='font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface'>
                                {t('usage_count', { used: count, limit: model.limit })}
                            </span>{' '}
                            {t('usage_suffix')}
                        </p>
                    ) : (
                        <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {t('usage_unavailable')}
                        </p>
                    )}
                </div>
                {model.canCreate && (
                    <button type='button' onClick={() => setCreateOpen(true)} className={PRIMARY_BUTTON}>
                        <Icon name='add' className='text-title-md' />
                        {t('new')}
                    </button>
                )}
            </header>

            {count === 0 ? (
                <section className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
                    <Icon
                        name='database'
                        className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    />
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('empty_title')}
                    </h2>
                    <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t(model.limit === 0 ? 'empty_limit_zero' : 'empty_description')}
                    </p>
                    {model.canCreate && (
                        <button
                            type='button'
                            onClick={() => setCreateOpen(true)}
                            className={cn(PRIMARY_BUTTON, 'mt-sm')}
                        >
                            <Icon name='add' className='text-title-md' />
                            {t('new')}
                        </button>
                    )}
                </section>
            ) : (
                <section aria-label={t('list_label')} className='flex flex-col gap-md'>
                    {model.databases.map((database) => (
                        <DatabaseCard
                            key={database.id}
                            model={model}
                            database={database}
                            onCredentials={() => setCredentials(database)}
                            onRotate={() => {
                                setCredentials(null);
                                setRotating(database);
                            }}
                            onDelete={() => setDeleting(database)}
                        />
                    ))}
                </section>
            )}

            {createOpen && <CreateDatabaseDialog model={model} onClose={() => setCreateOpen(false)} />}

            {credentials !== null && (
                <CredentialsDialog
                    model={model}
                    database={credentials}
                    onClose={() => setCredentials(null)}
                    onRotate={() => {
                        setRotating(credentials);
                        setCredentials(null);
                    }}
                />
            )}

            {deleting !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!deletePending) setDeleting(null);
                    }}
                    title={t('delete_title', { name: deleting.name })}
                    description={t('delete_description', { name: deleting.name })}
                    confirmLabel={deletePending ? t('deleting') : t('delete_confirm')}
                    cancelLabel={t('cancel')}
                    tone='danger'
                    pending={deletePending}
                    onConfirm={() => void confirmDelete()}
                    requiredText={deleting.name}
                    matchesRequiredText={(typed, required) => databaseNameConfirms(typed, required, deleting.shortName)}
                    requiredTextPrompt={t('delete_prompt', {
                        name: deleting.name,
                        shortName: deleting.shortName === '' ? deleting.name : deleting.shortName,
                    })}
                    requiredTextLabel={t('delete_required_label')}
                    copyButton={{
                        ariaLabel: t('copy_name_aria'),
                        copiedMessage: t('copy_name_copied'),
                        failedMessage: t('copy_name_failed'),
                    }}
                />
            )}

            {rotating !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!rotatePending) setRotating(null);
                    }}
                    title={t('rotate_title', { name: rotating.name })}
                    description={t('rotate_description')}
                    confirmLabel={rotatePending ? t('rotating') : t('rotate_confirm')}
                    cancelLabel={t('cancel')}
                    tone='warning'
                    pending={rotatePending || model.rotating.includes(rotating.id)}
                    onConfirm={() => void confirmRotate()}
                />
            )}
        </div>
    );
}
