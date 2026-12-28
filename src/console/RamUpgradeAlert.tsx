import { useId } from 'react';
import { readBilling, readRamUpgrade, useProviderConfig } from '../core/config';
import { useBilling } from '../billing/billingApi';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { safeLink } from '../overview/links';
import type { ServerNoticeSource } from '../overview/noticeSource';
import { NoticeDismissButton } from '../ui/noticeLayer';
import { dismissNotice, isNoticeDismissed, useNoticeVersion } from '../ui/noticeDismiss';
import { useRamUsage } from './ramUsage';

/**
 * Frame section `aboveContent`: warns when the memory of the currently mounted `server.stats`
 * view is at or above the configured share of its limit. The primary link is the billing
 * platform's upgrade page for the server's service; otherwise the configured fallback link.
 */
export default function RamUpgradeAlert({ source }: { readonly source: ServerNoticeSource }) {
    const { t } = useT('console');
    const config = useProviderConfig();
    const ram = readRamUpgrade(config);
    const billingOptions = readBilling(config);
    const usage = useRamUsage();
    const titleId = useId();
    const payload = source.server;
    const uuid = payload.attributes.uuid;
    const needsBilling = ram.enabled && billingOptions.enabled && payload.attributes.server_owner === true;
    const billing = useBilling(uuid, needsBilling);
    useNoticeVersion();
    const dismissKey = `plasma:ram-alert:${uuid}:${ram.threshold}`;

    if (!ram.enabled || usage === null || usage.limit <= 0) return null;
    if ((usage.value / usage.limit) * 100 < ram.threshold) return null;
    if (isNoticeDismissed(dismissKey)) return null;

    const serviceId = billing.data?.serviceId?.trim() ?? '';
    const upgradeUrl =
        billingOptions.enabled && billingOptions.url !== '' && serviceId !== ''
            ? safeLink(`${billingOptions.url}/services/${encodeURIComponent(serviceId)}/upgrade`)
            : null;
    const fallback = ram.link === null ? null : safeLink(ram.link);
    const link = upgradeUrl ?? fallback;
    const title = ram.title.trim();
    const text = ram.text.trim();

    return (
        <section
            className='flex w-full flex-wrap items-start gap-md rounded-sm border border-light-warning/40 bg-light-warning/10 p-md dark:border-dark-warning/40 dark:bg-dark-warning/10'
            role='status'
            aria-labelledby={titleId}
            data-plasma-notice='ram-alert'
        >
            <Icon name='warning' className='mt-0.5 shrink-0 text-title-md text-light-warning dark:text-dark-warning' />
            <div className='min-w-0 flex-1'>
                <h2
                    id={titleId}
                    className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                >
                    {title !== '' ? title : t('ram_upgrade_action')}
                </h2>
                {text !== '' && (
                    <p className='mt-0.5 max-w-[70ch] font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {text}
                    </p>
                )}
            </div>
            {link !== null && (
                <a
                    className='inline-flex h-8 shrink-0 items-center gap-xs rounded-sm border border-light-warning/50 px-md font-label text-label-md text-light-on-surface transition-colors hover:bg-light-warning/15 dark:border-dark-warning/50 dark:text-dark-on-surface'
                    href={link.href}
                    {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                    {t('ram_upgrade_action')}
                    {link.external && <Icon name='open_in_new' className='text-body-sm' />}
                </a>
            )}
            <NoticeDismissButton
                onDismiss={() => dismissNotice(dismissKey, 'session')}
                label={t('ram_upgrade_dismiss')}
            />
        </section>
    );
}
