import { useState } from 'react';
import type { SshKeyItem, ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { AccountCard } from './AccountCard';
import { CopyTextButton, EmptyBox } from './Feedback';
import { formatDateTime } from './format';
import { cardMutedClass, iconButtonClass, metaRowClass, rowClass } from './styles';

function SshKeyRow({
    sshKey,
    locale,
    deleting,
    onDelete,
}: {
    readonly sshKey: SshKeyItem;
    readonly locale: string;
    readonly deleting: boolean;
    readonly onDelete: (sshKey: SshKeyItem) => void;
}) {
    const { t } = useT('account');
    const fingerprint = `SHA256:${sshKey.fingerprint}`;

    return (
        <li className={rowClass} data-plasma-ssh-key={sshKey.fingerprint}>
            <div className='flex items-start justify-between gap-md'>
                <div className='flex min-w-0 flex-col gap-xs'>
                    <p className='break-words font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                        {sshKey.name}
                    </p>
                    <div className='flex min-w-0 items-start gap-xs'>
                        <code className='min-w-0 break-all font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            <span className='sr-only'>{t('ssh_fingerprint_label')}: </span>
                            {fingerprint}
                        </code>
                        <CopyTextButton text={fingerprint} label={t('ssh_fingerprint_copy')} />
                    </div>
                </div>
                <button
                    type='button'
                    className={iconButtonClass}
                    aria-label={t('ssh_delete_aria', { name: sshKey.name })}
                    title={t('ssh_delete_aria', { name: sshKey.name })}
                    disabled={deleting}
                    onClick={() => onDelete(sshKey)}
                >
                    <Icon name='delete' className='text-title-md' />
                </button>
            </div>
            <div className={metaRowClass}>
                <span>{t('ssh_added', { date: formatDateTime(sshKey.createdAt, locale) })}</span>
            </div>
        </li>
    );
}

/**
 * `account.sshKeys.list`: the Stitch "SSH keys" card with the live count, the dashed empty box,
 * skeleton rows while loading and one row per key (name, SHA256 fingerprint with copy, added
 * date). Deleting asks for confirmation first and then calls `model.remove(fingerprint)`.
 */
export default function SshKeyListCard({ model, className }: ViewProps<'account.sshKeys.list'>) {
    const { t, locale } = useT('account');
    const [deleting, setDeleting] = useState<SshKeyItem | null>(null);
    const [pending, setPending] = useState(false);

    const count = model.keys.length;
    const countLabel = count === 1 ? t('ssh_count_one', { count }) : t('ssh_count_many', { count });

    const confirmDelete = () => {
        if (deleting === null || pending) return;
        const fingerprint = deleting.fingerprint;
        setPending(true);
        void model.remove(fingerprint).finally(() => {
            setPending(false);
            setDeleting(null);
        });
    };

    return (
        <AccountCard
            icon='encrypted'
            title={t('ssh_list_title')}
            className={className}
            action={
                model.loading ? undefined : (
                    <span className={cardMutedClass} aria-live='polite' data-plasma-ssh-count=''>
                        {countLabel}
                    </span>
                )
            }
        >
            {model.loading ? (
                <SkeletonGroup label={t('ssh_loading')} className='flex flex-col gap-sm'>
                    {[0, 1].map((index) => (
                        <div key={index} className={rowClass}>
                            <Skeleton className='h-4 w-32' />
                            <Skeleton className='h-3 w-64' />
                        </div>
                    ))}
                </SkeletonGroup>
            ) : model.keys.length === 0 ? (
                <EmptyBox icon='terminal'>{t('ssh_empty')}</EmptyBox>
            ) : (
                <ul role='list' className='flex flex-col gap-sm' data-plasma-ssh-keys=''>
                    {model.keys.map((sshKey) => (
                        <SshKeyRow
                            key={sshKey.fingerprint}
                            sshKey={sshKey}
                            locale={locale}
                            deleting={pending}
                            onDelete={setDeleting}
                        />
                    ))}
                </ul>
            )}
            <ConfirmDialog
                open={deleting !== null}
                onClose={() => {
                    if (!pending) setDeleting(null);
                }}
                title={t('ssh_delete_title')}
                description={deleting === null ? '' : t('ssh_delete_description', { name: deleting.name })}
                confirmLabel={t('ssh_delete_confirm')}
                cancelLabel={t('cancel')}
                tone='danger'
                pending={pending}
                onConfirm={confirmDelete}
            />
        </AccountCard>
    );
}
