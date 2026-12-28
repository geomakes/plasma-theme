import { useState } from 'react';
import { CalendarDays, CreditCard, ExternalLink, Mail, ReceiptText } from 'lucide-react';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import { Button, Dialog } from '@pterodactyl/sdk';
import { readBilling, useProviderConfig } from '../core/config';
import { describeApiError, responseStatus } from '../core/api/request';
import { externalHttpLink } from '../overview/links';
import { TonePill } from '../overview/StatusPill';
import { Skeleton } from '../ui/Skeleton';
import { useBilling } from './billingApi';
import { billingProgress, billingStatusTone, formatBillingDate, formatBillingValue } from './billingProgress';

export interface BillingCardProps {
    /** The server whose plan is shown; undefined renders nothing (the component is server-only). */
    readonly server: Server | undefined;
}

/**
 * The sidebar billing summary for the server owner: plan, status and renewal progress, with a
 * dialog of the full summary. Hidden unless billing is enabled, configured with a URL, and the
 * viewer owns the server; a 403 also hides it, while other failures offer a retry.
 */
export function BillingCard({ server }: BillingCardProps) {
    const config = useProviderConfig();
    const options = readBilling(config);
    const uuid = server?.attributes.uuid ?? '';
    const enabled = options.enabled && server?.attributes.server_owner === true && uuid !== '';
    const query = useBilling(uuid, enabled);
    const [open, setOpen] = useState(false);

    if (!enabled || server === undefined) return null;
    const statusCode = responseStatus(query.error);
    if (query.isError && statusCode === 403) return null;

    if (query.isPending) {
        return (
            <section className='plasma-billing' aria-label='Billing' aria-busy='true'>
                <p className='plasma-billing-eyebrow'>Your plan</p>
                <Skeleton className='mt-2 h-4 w-32' />
                <Skeleton className='mt-3 h-1.5 w-full' />
                <span className='sr-only'>Loading billing details</span>
            </section>
        );
    }

    if (query.isError) {
        return (
            <section className='plasma-billing' aria-label='Billing'>
                <p className='plasma-billing-eyebrow'>Your plan</p>
                <p className='plasma-billing-unavailable'>Billing unavailable</p>
                <p className='plasma-billing-error'>{describeApiError(query.error)}</p>
                <Button size='xsmall' isSecondary isLoading={query.isFetching} onClick={() => void query.refetch()}>
                    Try again
                </Button>
            </section>
        );
    }

    const data = query.data;
    if (data === undefined || data.enabled === false || data.configured === false) return null;

    const planName = formatBillingValue(data.productName ?? data.planName, 'Billing service');
    const planUrl = externalHttpLink(data.viewUrl);
    const statusText = formatBillingValue(data.status, 'Unknown');
    const tone = billingStatusTone(data.status);
    const progress = billingProgress(data);

    return (
        <section className='plasma-billing' aria-label='Billing'>
            <div className='plasma-billing-head'>
                <p className='plasma-billing-eyebrow'>Your plan</p>
                <TonePill label={statusText} tone={tone} />
            </div>
            <div className='plasma-billing-plan-row'>
                {planUrl !== null ? (
                    <a className='plasma-billing-plan' href={planUrl} target='_blank' rel='noopener noreferrer'>
                        {planName}
                        <ExternalLink className='size-3.5' aria-hidden />
                    </a>
                ) : (
                    <span className='plasma-billing-plan'>{planName}</span>
                )}
                <Button size='xsmall' isSecondary onClick={() => setOpen(true)} aria-label='Show billing details'>
                    Details
                </Button>
            </div>
            {progress !== null && (
                <div className='plasma-billing-progress' data-plasma-overdue={progress.overdue ? 'true' : undefined}>
                    <div
                        className='plasma-billing-track'
                        role='progressbar'
                        aria-label='Billing period elapsed'
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(progress.progress)}
                    >
                        <span className='plasma-billing-fill' style={{ width: `${progress.progress}%` }} />
                    </div>
                    <div className='plasma-billing-meta'>
                        <span>Renews {progress.renewalLabel}</span>
                        <span>{progress.daysLabel}</span>
                    </div>
                </div>
            )}

            <Dialog open={open} onClose={() => setOpen(false)} title='Billing'>
                <div className='plasma-billing-dialog-head'>
                    <p className='plasma-billing-dialog-plan'>{planName}</p>
                    <div className='plasma-billing-dialog-meta'>
                        <span>{formatBillingValue(data.planName, 'No plan details')}</span>
                        <TonePill label={statusText} tone={tone} />
                    </div>
                </div>
                <dl className='plasma-billing-rows'>
                    <div className='plasma-billing-row'>
                        <dt>
                            <CreditCard className='size-4' aria-hidden />
                            Amount
                        </dt>
                        <dd>{formatBillingValue(data.amount)}</dd>
                    </div>
                    <div className='plasma-billing-row'>
                        <dt>
                            <CalendarDays className='size-4' aria-hidden />
                            Billing cycle
                        </dt>
                        <dd>{formatBillingValue(data.billingCycle)}</dd>
                    </div>
                    <div className='plasma-billing-row'>
                        <dt>
                            <CalendarDays className='size-4' aria-hidden />
                            Renews
                        </dt>
                        <dd>{formatBillingDate(data.renewsAt ?? data.nextDueDate)}</dd>
                    </div>
                    <div className='plasma-billing-row'>
                        <dt>
                            <ReceiptText className='size-4' aria-hidden />
                            Billing email
                        </dt>
                        <dd>{formatBillingValue(data.billingEmail)}</dd>
                    </div>
                </dl>
                <Dialog.Footer>
                    <span className='plasma-billing-service'>
                        <Mail className='size-3.5' aria-hidden />
                        Service ID: {formatBillingValue(data.serviceId, 'Not linked')}
                    </span>
                    {planUrl !== null && (
                        <a className='plasma-billing-view' href={planUrl} target='_blank' rel='noopener noreferrer'>
                            View billing
                            <ExternalLink className='size-3.5' aria-hidden />
                        </a>
                    )}
                </Dialog.Footer>
            </Dialog>
        </section>
    );
}
