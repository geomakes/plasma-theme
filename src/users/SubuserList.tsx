import { useState } from 'react';
import { View, type SubuserListModel, type SubuserSummary, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { initialsOf, permissionGroupsOf } from './permissions';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const OUTLINE_BUTTON =
    'inline-flex h-8 items-center gap-xs rounded-sm border border-light-outline px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high';

const ICON_BUTTON =
    'inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-outline text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-error disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:text-dark-on-surface-variant dark:hover:text-dark-error';

const CARD =
    'flex flex-wrap items-center justify-between gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';

const CHIP =
    'inline-flex items-center rounded-sm bg-light-surface-container-high px-sm py-1 font-label text-label-sm text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface';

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

export interface GroupLabels {
    readonly label: (group: string) => string;
}

function useGroupLabels(): GroupLabels {
    const { t } = useT('users');

    const label = (group: string): string => {
        const key = GROUP_LABEL_KEYS[group];
        if (key !== undefined) return t(key);

        return group.charAt(0).toUpperCase() + group.slice(1);
    };

    return { label };
}

/** The subusers list and page header while the page model loads: real heading, skeleton rows. */
export function SubusersLoading() {
    const { t } = useT('users');

    return (
        <>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-md dark:border-dark-outline'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <Skeleton className='h-5 w-80' />
            </header>
            <SkeletonGroup label={t('loading')} className='flex flex-col gap-md'>
                {[0, 1].map((index) => (
                    <div key={index} className={cn(CARD, 'pointer-events-none')}>
                        <div className='flex items-center gap-md'>
                            <Skeleton className='h-11 w-11 rounded-full' />
                            <div className='flex flex-col gap-xs'>
                                <Skeleton className='h-5 w-40' />
                                <Skeleton className='h-4 w-56' />
                            </div>
                        </div>
                        <Skeleton className='h-8 w-56 rounded-sm' />
                    </div>
                ))}
            </SkeletonGroup>
        </>
    );
}

function Avatar({ subuser }: { readonly subuser: SubuserSummary }) {
    const [failed, setFailed] = useState(false);
    const showImage = subuser.image !== '' && !failed;

    return (
        <div className='flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-light-primary/35 bg-light-primary/20 font-label text-title-md text-light-primary dark:border-dark-primary/40 dark:bg-dark-primary/20 dark:text-dark-primary-text'>
            {showImage ? (
                <img
                    src={subuser.image}
                    alt=''
                    className='h-full w-full object-cover'
                    onError={() => setFailed(true)}
                />
            ) : (
                <span aria-hidden='true'>{initialsOf(subuser.email)}</span>
            )}
        </div>
    );
}

function PermissionChips({ subuser }: { readonly subuser: SubuserSummary }) {
    const { t } = useT('users');
    const { label } = useGroupLabels();
    const groups = permissionGroupsOf(subuser.permissions);
    const shown = groups.slice(0, 3);
    const rest = groups.slice(3);

    return (
        <div className='flex flex-wrap items-center gap-xs'>
            {shown.map((group) => (
                <span key={group} className={CHIP}>
                    {label(group)}
                </span>
            ))}
            {rest.length > 0 && (
                <span
                    className={CHIP}
                    title={rest.map((group) => label(group)).join(', ')}
                    aria-label={t('more_groups_aria', { groups: rest.map((group) => label(group)).join(', ') })}
                >
                    {t('more_groups', { count: rest.length })}
                </span>
            )}
        </div>
    );
}

function SubuserCard({
    model,
    subuser,
    onEdit,
    onRemove,
}: {
    readonly model: SubuserListModel;
    readonly subuser: SubuserSummary;
    readonly onEdit: () => void;
    readonly onRemove: () => void;
}) {
    const { t } = useT('users');
    const permissionCount =
        subuser.permissionCount === 1
            ? t('permission_count_one')
            : t('permission_count_many', { count: subuser.permissionCount });

    return (
        <article className={CARD}>
            <div className='flex min-w-0 items-center gap-md'>
                <Avatar subuser={subuser} />
                <div className='min-w-0'>
                    <div className='flex flex-wrap items-center gap-sm'>
                        <h2 className='break-all font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                            {subuser.email}
                        </h2>
                        <span
                            className={cn(
                                'rounded-full px-sm py-0.5 font-label text-label-sm',
                                subuser.twoFactor
                                    ? 'bg-light-success/15 text-light-success dark:bg-dark-success/15 dark:text-dark-success'
                                    : 'bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'
                            )}
                        >
                            {subuser.twoFactor ? t('two_factor_on') : t('two_factor_off')}
                        </span>
                        {subuser.self && (
                            <span className='rounded-full border border-light-primary/35 bg-light-primary/15 px-sm py-0.5 font-label text-label-sm text-light-primary dark:border-dark-primary/40 dark:bg-dark-primary/20 dark:text-dark-primary-text'>
                                {t('self_badge')}
                            </span>
                        )}
                    </div>
                    <p className='mt-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {permissionCount}
                    </p>
                </div>
            </div>

            <div className='flex flex-wrap items-center gap-xs'>
                <PermissionChips subuser={subuser} />
                {!subuser.self && model.canUpdate && (
                    <button
                        type='button'
                        onClick={onEdit}
                        aria-label={t('permissions_aria', { email: subuser.email })}
                        className={cn(OUTLINE_BUTTON, 'ml-sm')}
                    >
                        {t('permissions_button')}
                    </button>
                )}
                {!subuser.self && model.canDelete && (
                    <button
                        type='button'
                        onClick={onRemove}
                        aria-label={t('remove_aria', { email: subuser.email })}
                        title={t('remove_aria', { email: subuser.email })}
                        className={ICON_BUTTON}
                    >
                        <Icon name='delete' className='text-body-md' />
                    </button>
                )}
            </div>
        </article>
    );
}

/**
 * `server.subusers`: the Stitch subusers page. Cards show the real email, avatar, 2FA state,
 * permission count and the groups granted; the add/edit form is the engine's `server.subuserForm`
 * view (in a dialog), and revoking access asks for confirmation first. The viewer's own row has no
 * actions, as the model marks it `self`.
 */
export default function SubuserList({ model, className }: ViewProps<'server.subusers'>) {
    const { t } = useT('users');
    const [formTarget, setFormTarget] = useState<SubuserSummary | 'create' | null>(null);
    const [removing, setRemoving] = useState<SubuserSummary | null>(null);
    const [removePending, setRemovePending] = useState(false);

    const confirmRemove = async () => {
        if (removing === null || removePending) return;
        setRemovePending(true);
        try {
            const removed = await model.remove(removing.uuid);
            if (removed) setRemoving(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setRemovePending(false);
        }
    };

    return (
        <div className={cn('flex flex-col gap-lg', className)}>
            <header className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <div className='flex flex-col gap-xs'>
                    <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('title')}
                    </h1>
                    <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('subtitle')}
                    </p>
                </div>
                {model.canCreate && (
                    <button type='button' onClick={() => setFormTarget('create')} className={PRIMARY_BUTTON}>
                        <Icon name='person_add' className='text-title-md' />
                        {t('add_user')}
                    </button>
                )}
            </header>

            {model.subusers.length === 0 ? (
                <section className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
                    <Icon
                        name='group_add'
                        className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    />
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('empty_title')}
                    </h2>
                    <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('empty_description')}
                    </p>
                    {model.canCreate && (
                        <button
                            type='button'
                            onClick={() => setFormTarget('create')}
                            className={cn(PRIMARY_BUTTON, 'mt-sm')}
                        >
                            <Icon name='person_add' className='text-title-md' />
                            {t('add_user')}
                        </button>
                    )}
                </section>
            ) : (
                <section aria-label={t('list_label')} className='flex flex-col gap-md'>
                    {model.subusers.map((subuser) => (
                        <SubuserCard
                            key={subuser.uuid}
                            model={model}
                            subuser={subuser}
                            onEdit={() => setFormTarget(subuser)}
                            onRemove={() => setRemoving(subuser)}
                        />
                    ))}
                    {model.canCreate && (
                        <div className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 p-xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
                            <Icon
                                name='group_add'
                                className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            />
                            <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                                {t('hint_title')}
                            </h2>
                            <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                {t('hint_description')}
                            </p>
                        </div>
                    )}
                </section>
            )}

            {formTarget !== null && (
                <View
                    name='server.subuserForm'
                    {...(formTarget === 'create' ? {} : { subuser: formTarget })}
                    onClose={() => setFormTarget(null)}
                />
            )}

            {removing !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!removePending) setRemoving(null);
                    }}
                    title={t('remove_title', { email: removing.email })}
                    description={t('remove_description', { email: removing.email })}
                    confirmLabel={removePending ? t('removing') : t('remove_confirm')}
                    cancelLabel={t('cancel')}
                    tone='danger'
                    pending={removePending}
                    onConfirm={() => void confirmRemove()}
                />
            )}
        </div>
    );
}
