import { useState } from 'react';
import type { ApiKeyItem, ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { AccountCard } from './AccountCard';
import { EmptyBox } from './Feedback';
import { formatDateTime } from './format';
import { cardMutedClass, iconButtonClass, metaRowClass, rowClass } from './styles';

function KeyRow({
    apiKey,
    locale,
    deleting,
    onDelete,
}: {
    readonly apiKey: ApiKeyItem;
    readonly locale: string;
    readonly deleting: boolean;
    readonly onDelete: (apiKey: ApiKeyItem) => void;
}) {
    const { t } = useT('account');
    const allowedIps = apiKey.allowedIps.length === 0 ? t('api_any_ip') : apiKey.allowedIps.join(', ');

    return (
        <li className={rowClass} data-plasma-api-key={apiKey.identifier}>
            <div className='flex items-start justify-between gap-md'>
                <div className='flex min-w-0 flex-col gap-xs'>
                    <p className='break-words font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                        {apiKey.description}
                    </p>
                    <code className='break-all font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {apiKey.identifier}
                    </code>
                </div>
                <button
                    type='button'
                    className={iconButtonClass}
                    aria-label={t('api_delete_aria', { name: apiKey.description })}
                    title={t('api_delete_aria', { name: apiKey.description })}
                    disabled={deleting}
                    onClick={() => onDelete(apiKey)}
                >
                    <Icon name='delete' className='text-title-md' />
                </button>
            </div>
            <div className={metaRowClass}>
                <span>{t('api_key_ips', { ips: allowedIps })}</span>
                <span>
                    {apiKey.lastUsedAt === null
                        ? t('api_never_used')
                        : t('api_last_used', { date: formatDateTime(apiKey.lastUsedAt, locale) })}
                </span>
                <span>{t('api_created', { date: formatDateTime(apiKey.createdAt, locale) })}</span>
            </div>
        </li>
    );
}

/**
 * `account.apiKeys.list`: the Stitch "API keys" card with the live count, the dashed empty box,
 * skeleton rows while loading and one row per key (description, identifier, allowed IPs, last
 * used, created). Deleting asks for confirmation first and then calls `model.remove(identifier)`.
 */
export default function ApiKeyListCard({ model, className }: ViewProps<'account.apiKeys.list'>) {
    const { t, locale } = useT('account');
    const [deleting, setDeleting] = useState<ApiKeyItem | null>(null);

    const count = model.keys.length;
    const countLabel = count === 1 ? t('api_count_one', { count }) : t('api_count_many', { count });

    const confirmDelete = () => {
        if (deleting === null) return;
        const identifier = deleting.identifier;
        void model.remove(identifier).finally(() => setDeleting(null));
    };

    return (
        <AccountCard
            icon='key'
            title={t('api_list_title')}
            className={className}
            action={
                model.loading ? undefined : (
                    <span className={cardMutedClass} aria-live='polite' data-plasma-api-count=''>
                        {countLabel}
                    </span>
                )
            }
        >
            {model.loading ? (
                <SkeletonGroup label={t('api_loading')} className='flex flex-col gap-sm'>
                    {[0, 1].map((index) => (
                        <div key={index} className={rowClass}>
                            <Skeleton className='h-4 w-40' />
                            <Skeleton className='h-3 w-56' />
                            <Skeleton className='h-3 w-32' />
                        </div>
                    ))}
                </SkeletonGroup>
            ) : model.keys.length === 0 ? (
                <EmptyBox icon='key_off'>{t('api_empty')}</EmptyBox>
            ) : (
                <ul role='list' className='flex flex-col gap-sm' data-plasma-api-keys=''>
                    {model.keys.map((apiKey) => (
                        <KeyRow
                            key={apiKey.identifier}
                            apiKey={apiKey}
                            locale={locale}
                            deleting={model.deleting}
                            onDelete={setDeleting}
                        />
                    ))}
                </ul>
            )}
            <ConfirmDialog
                open={deleting !== null}
                onClose={() => {
                    if (!model.deleting) setDeleting(null);
                }}
                title={t('api_delete_title')}
                description={deleting === null ? '' : t('api_delete_description', { name: deleting.description })}
                confirmLabel={t('api_delete_confirm')}
                cancelLabel={t('cancel')}
                tone='danger'
                pending={model.deleting}
                onConfirm={confirmDelete}
            />
        </AccountCard>
    );
}
