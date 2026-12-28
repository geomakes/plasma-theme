import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog } from '@pterodactyl/sdk';
import { Slot, type SubuserPermission, type SubuserPermissionGroup, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { editableGroupKeys, selectionState, setPermissionsSelected } from './permissions';
import { useAutoFocus } from '../ui/focus';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const FIELD_INPUT =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const FIELD_LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const FIELD_HELP = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
const FIELD_ERROR = 'font-body text-body-sm text-light-error dark:text-dark-error';

const CHECKBOX =
    'mt-0.5 size-4 shrink-0 cursor-pointer rounded-sm border-light-outline accent-light-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:accent-dark-primary';

const GROUP_LABEL_KEYS: Readonly<Record<string, string>> = {
    control: 'group_control',
    user: 'group_users',
    backup: 'group_backups',
    file: 'group_files',
    allocation: 'group_network',
    startup: 'group_startup',
    database: 'group_databases',
    schedule: 'group_schedules',
    settings: 'group_settings',
    activity: 'group_activity',
    websocket: 'group_console',
};

function SelectAllCheckbox({
    state,
    label,
    disabled,
    onChange,
}: {
    /** true when every key is selected, false when none is selected, null when only some are. */
    readonly state: boolean | null;
    readonly label: string;
    readonly disabled: boolean;
    readonly onChange: (checked: boolean) => void;
}) {
    const ref = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (ref.current !== null) ref.current.indeterminate = state === null;
    }, [state]);

    return (
        <input
            ref={ref}
            type='checkbox'
            checked={state === true}
            disabled={disabled}
            aria-label={label}
            title={label}
            onChange={(event) => onChange(event.currentTarget.checked)}
            className={CHECKBOX}
        />
    );
}

function Notice({ children }: { readonly children: ReactNode }) {
    return (
        <p className='rounded-sm border border-light-warning/30 bg-light-warning/10 px-md py-sm font-body text-body-sm text-light-on-surface dark:border-dark-warning/30 dark:bg-dark-warning/10 dark:text-dark-on-surface'>
            {children}
        </p>
    );
}

function PermissionRow({
    permission,
    checked,
    disabled,
    onToggle,
}: {
    readonly permission: SubuserPermission;
    readonly checked: boolean;
    readonly disabled: boolean;
    readonly onToggle: (checked: boolean) => void;
}) {
    return (
        <li>
            <label
                className={cn(
                    'flex items-start gap-sm rounded-sm p-xs transition-colors duration-state-change ease-state-change',
                    disabled
                        ? 'cursor-not-allowed opacity-60'
                        : 'cursor-pointer hover:bg-light-surface-container-high/50 dark:hover:bg-dark-surface-container-high/50'
                )}
            >
                <input
                    type='checkbox'
                    checked={checked}
                    disabled={disabled}
                    onChange={(event) => onToggle(event.currentTarget.checked)}
                    className={CHECKBOX}
                />
                <span className='min-w-0'>
                    <span className='block font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                        {permission.label}
                    </span>
                    {permission.description !== '' && (
                        <span className='mt-xs block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {permission.description}
                        </span>
                    )}
                </span>
            </label>
        </li>
    );
}

function PermissionGroup({
    group,
    label,
    selected,
    canEdit,
    busy,
    onSelect,
}: {
    readonly group: SubuserPermissionGroup;
    readonly label: string;
    readonly selected: readonly string[];
    readonly canEdit: boolean;
    readonly busy: boolean;
    readonly onSelect: (keys: readonly string[], checked: boolean) => void;
}) {
    const { t } = useT('users');
    const editable = editableGroupKeys(group);
    const state = selectionState(selected, editable);
    const disabled = !canEdit || busy;

    return (
        <fieldset className='flex min-w-0 flex-col gap-sm rounded-lg border border-light-outline bg-light-surface-container/60 p-md dark:border-dark-outline dark:bg-dark-surface-container/60'>
            <legend className='sr-only'>{label}</legend>
            <div className='flex items-start justify-between gap-sm'>
                <div className='min-w-0'>
                    <h3 className='font-label text-label-lg uppercase tracking-wider text-light-on-surface dark:text-dark-on-surface'>
                        {label}
                    </h3>
                    {group.description !== '' && (
                        <p className='mt-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {group.description}
                        </p>
                    )}
                </div>
                {canEdit && editable.length > 0 && (
                    <SelectAllCheckbox
                        state={state}
                        label={t('select_group', { group: label })}
                        disabled={disabled}
                        onChange={(checked) => onSelect(editable, checked)}
                    />
                )}
            </div>
            <ul className='flex flex-col gap-xs'>
                {group.permissions.map((permission) => (
                    <PermissionRow
                        key={permission.key}
                        permission={permission}
                        checked={selected.includes(permission.key)}
                        disabled={disabled || !permission.editable}
                        onToggle={(checked) => onSelect([permission.key], checked)}
                    />
                ))}
            </ul>
        </fieldset>
    );
}

function FormSkeleton() {
    const { t } = useT('users');

    return (
        <SkeletonGroup label={t('loading_catalogue')} className='flex flex-col gap-md'>
            <Skeleton className='h-5 w-40' />
            <Skeleton className='h-4 w-72 max-w-full' />
            {[0, 1, 2].map((index) => (
                <div
                    key={index}
                    className='flex flex-col gap-sm rounded-lg border border-light-outline p-md dark:border-dark-outline'
                >
                    <Skeleton className='h-5 w-28' />
                    <Skeleton className='h-4 w-64 max-w-full' />
                    <Skeleton className='h-8 w-full' />
                    <Skeleton className='h-8 w-full' />
                </div>
            ))}
        </SkeletonGroup>
    );
}

/**
 * `server.subuserForm`: the permission form for inviting a subuser or editing an existing one. In a
 * dialog when the list passes `onClose`, inline on the create page. The engine model owns the
 * permission catalogue and the save; the `server.users.permissions.before` slot receives the
 * selected permissions and a setter through `model.permissionSlot`, as the SDK contract requires.
 */
export default function SubuserForm({ model, onClose, className }: ViewProps<'server.subuserForm'>) {
    const { t } = useT('users');
    const emailId = useId();
    const emailErrorId = `${emailId}-error`;
    const formId = useId();
    useAutoFocus(emailId);
    const [email, setEmail] = useState(model.values.email);
    const [selected, setSelected] = useState<readonly string[]>([...model.values.permissions]);
    const [emailError, setEmailError] = useState<string | undefined>(undefined);
    const [submitting, setSubmitting] = useState(false);

    const busy = submitting || model.saving;
    const editing = model.mode === 'edit' && model.subuser !== null;
    const close = () => {
        if (!busy) onClose?.();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy || !model.canEdit) return;

        let nextEmail = model.values.email;
        if (!editing) {
            nextEmail = email.trim();
            const invalid = model.validateEmail(nextEmail) !== undefined;
            setEmailError(invalid ? t('email_invalid') : undefined);
            if (invalid) return;
        }

        setSubmitting(true);
        try {
            const saved = await model.save({ email: nextEmail, permissions: [...selected] });
            if (saved) onClose?.();
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setSubmitting(false);
        }
    };

    const groupLabel = (name: string): string => {
        const key = GROUP_LABEL_KEYS[name];
        if (key !== undefined) return t(key);

        return name.charAt(0).toUpperCase() + name.slice(1);
    };

    const dialogTitle =
        editing && model.subuser !== null
            ? t('form_edit_title', { email: model.subuser.email })
            : t('form_create_title');
    const submitLabel = editing ? t('save_submit') : t('invite_submit');

    const footer = (
        <div className='flex flex-wrap items-center justify-end gap-sm'>
            <button type='button' onClick={close} disabled={busy} className={QUIET_BUTTON}>
                {model.canEdit ? t('cancel') : t('close')}
            </button>
            {model.canEdit && (
                <button type='submit' form={formId} disabled={busy} aria-busy={busy} className={PRIMARY_BUTTON}>
                    <Icon name={editing ? 'save' : 'person_add'} className='text-title-md' />
                    {busy ? t('saving') : submitLabel}
                </button>
            )}
        </div>
    );

    if (model.loading) {
        const loadingBody = <FormSkeleton />;

        return onClose === undefined ? (
            <div className={cn('flex flex-col gap-lg', className)}>{loadingBody}</div>
        ) : (
            <Dialog open onClose={close} title={dialogTitle}>
                {loadingBody}
            </Dialog>
        );
    }

    if (model.failed) {
        const failedBody = (
            <div role='alert' className='flex flex-col gap-xs'>
                <p className='font-label text-label-md text-light-error dark:text-dark-error'>
                    {t('catalogue_failed')}
                </p>
            </div>
        );

        return onClose === undefined ? (
            <div className={cn('flex flex-col gap-lg', className)}>{failedBody}</div>
        ) : (
            <Dialog open onClose={close} title={dialogTitle}>
                {failedBody}
            </Dialog>
        );
    }

    const slotData = model.permissionSlot(selected, submitting, (permissions) => setSelected([...permissions]));
    const allState = selectionState(selected, model.editable);

    const fields = (
        <>
            {model.restricted && <Notice>{t('restricted_notice')}</Notice>}
            {!model.canEdit && <Notice>{t('readonly_notice')}</Notice>}

            {!editing && (
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={emailId} className={FIELD_LABEL}>
                        {t('email_label')}
                    </label>
                    <input
                        id={emailId}
                        type='email'
                        value={email}
                        autoComplete='email'
                        disabled={busy || !model.canEdit}
                        placeholder={t('email_placeholder')}
                        aria-invalid={emailError === undefined ? undefined : true}
                        aria-describedby={emailError === undefined ? undefined : emailErrorId}
                        onChange={(event) => {
                            setEmail(event.currentTarget.value);
                            if (emailError !== undefined) setEmailError(undefined);
                        }}
                        onBlur={() => {
                            if (!model.canEdit) return;
                            setEmailError(
                                model.validateEmail(email.trim()) === undefined ? undefined : t('email_invalid')
                            );
                        }}
                        className={FIELD_INPUT}
                    />
                    {emailError !== undefined ? (
                        <p id={emailErrorId} className={FIELD_ERROR}>
                            {emailError}
                        </p>
                    ) : (
                        <p className={FIELD_HELP}>{t('email_description')}</p>
                    )}
                </div>
            )}

            <Slot name='server.users.permissions.before' data={slotData} />

            <section className='flex flex-col gap-sm'>
                <div className='flex flex-col gap-xs'>
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('permissions_title')}
                    </h2>
                    <p className={FIELD_HELP}>{t('permissions_description')}</p>
                </div>

                <div className='flex flex-col gap-xs rounded-lg border border-light-outline bg-light-surface-container-high/50 p-md dark:border-dark-outline dark:bg-dark-surface-container-high/50'>
                    <label className='flex cursor-pointer items-start gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                        <SelectAllCheckbox
                            state={allState}
                            label={t('select_all')}
                            disabled={!model.canEdit || busy || model.editable.length === 0}
                            onChange={(checked) =>
                                slotData.setPermissions(setPermissionsSelected(selected, model.editable, checked))
                            }
                        />
                        <span>{t('all_permissions')}</span>
                    </label>
                    <p className={FIELD_HELP}>{t('all_permissions_warning')}</p>
                </div>

                {model.groups.map((group) => (
                    <PermissionGroup
                        key={group.name}
                        group={group}
                        label={groupLabel(group.name)}
                        selected={selected}
                        canEdit={model.canEdit}
                        busy={busy}
                        onSelect={(keys, checked) =>
                            slotData.setPermissions(setPermissionsSelected(selected, keys, checked))
                        }
                    />
                ))}
            </section>
        </>
    );

    if (onClose !== undefined) {
        return (
            <Dialog open onClose={close} title={dialogTitle} preventExternalClose={busy} hideCloseIcon={busy}>
                <form id={formId} onSubmit={(event) => void submit(event)} className='flex flex-col gap-md' noValidate>
                    {fields}
                </form>
                <Dialog.Footer>{footer}</Dialog.Footer>
            </Dialog>
        );
    }

    return (
        <form
            id={formId}
            onSubmit={(event) => void submit(event)}
            className={cn('flex flex-col gap-lg', className)}
            noValidate
        >
            {fields}
            <div className='flex justify-end'>{footer}</div>
        </form>
    );
}
