import { useState } from 'react';
import { Dialog } from '@pterodactyl/sdk';
import { describeApiError } from '../core/api/request';
import { useT } from '../i18n';
import { Icon } from '../icons';
import type { ServerNoticeSource } from './noticeSource';
import { NoticeDismissButton } from '../ui/noticeLayer';
import { announcementDismissKey, dismissNotice, isNoticeDismissed, useNoticeVersion } from '../ui/noticeDismiss';
import { Skeleton } from '../ui/Skeleton';
import { announcementIcon, announcementType, type AnnouncementType } from './announcementIcons';
import { splitByPlacement, useAnnouncements, type Announcement } from './announcementFeed';
import { safeLink } from './links';
import { cn } from '../ui/cn';

type Variation = 'split' | 'border' | 'solid' | 'outline';

function variationOf(value: string): Variation {
    return value === 'border' || value === 'solid' || value === 'outline' ? value : 'split';
}

function linkOf(announcement: Announcement) {
    const label = announcement.button_label?.trim() ?? '';
    const link = safeLink(announcement.button_link);

    return link !== null && label !== '' ? { ...link, label } : null;
}

function dismissKeyOf(announcement: Announcement): string {
    return announcementDismissKey(announcement.id, announcement.title, announcement.text);
}

const TYPE_ICON: Record<string, string> = {
    info: 'bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text',
    success: 'bg-light-success/15 text-light-success dark:bg-dark-success/15 dark:text-dark-success',
    warning: 'bg-light-warning/15 text-light-warning dark:bg-dark-warning/15 dark:text-dark-warning',
    error: 'bg-light-error/15 text-light-error dark:bg-dark-error/15 dark:text-dark-error',
};

/**
 * The whole announcement card carries the colour of its type (background, border and title), not
 * only the icon tile. `info` uses the primary crimson, success/warning/error their state colours.
 */
const TYPE_CARD: Record<AnnouncementType, string> = {
    info: 'border-light-primary/30 bg-light-primary/10 dark:border-dark-primary/30 dark:bg-dark-primary/10',
    success: 'border-light-success/30 bg-light-success/10 dark:border-dark-success/30 dark:bg-dark-success/10',
    warning: 'border-light-warning/30 bg-light-warning/10 dark:border-dark-warning/30 dark:bg-dark-warning/10',
    error: 'border-light-error/30 bg-light-error/10 dark:border-dark-error/30 dark:bg-dark-error/10',
};

const TYPE_TITLE: Record<AnnouncementType, string> = {
    info: 'text-light-primary dark:text-dark-primary-text',
    success: 'text-light-success dark:text-dark-success',
    warning: 'text-light-warning dark:text-dark-warning',
    error: 'text-light-error dark:text-dark-primary-text',
};

const TYPE_SOLID: Record<AnnouncementType, string> = {
    info: 'bg-light-primary/20 dark:bg-dark-primary/20',
    success: 'bg-light-success/20 dark:bg-dark-success/20',
    warning: 'bg-light-warning/20 dark:bg-dark-warning/20',
    error: 'bg-light-error/20 dark:bg-dark-error/20',
};

function variationClass(type: AnnouncementType, variation: Variation): string {
    switch (variation) {
        case 'border':
            return 'border-s-4';
        case 'solid':
            return TYPE_SOLID[type];
        case 'outline':
            return 'bg-transparent';
        default:
            return '';
    }
}

/** One announcement as a Stitch card whose treatment follows its variation and type tokens. */
export function AnnouncementCard({
    announcement,
    onDismiss,
    dismissLabel,
}: {
    readonly announcement: Announcement;
    /** Present on floating announcements: draws the X that removes it from the layer. */
    readonly onDismiss?: () => void;
    readonly dismissLabel?: string;
}) {
    const title = announcement.title?.trim() ?? '';
    const text = announcement.text?.trim() ?? '';
    if (title === '' && text === '') return null;
    const Glyph = announcementIcon(announcement.icon, announcement.type);
    const type = announcementType(announcement.type);
    const action = linkOf(announcement);

    return (
        <article
            className={cn(
                'flex items-start gap-md rounded-sm border p-md',
                TYPE_CARD[type],
                variationClass(type, variationOf(announcement.variation))
            )}
            data-plasma-variation={variationOf(announcement.variation)}
            data-plasma-type={type}
            data-plasma-notice='announcement'
        >
            <span
                className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded', TYPE_ICON[type])}
                aria-hidden='true'
            >
                <Glyph className='size-4' />
            </span>
            <div className='min-w-0 flex-1'>
                {title !== '' && <h2 className={cn('font-headline text-title-md', TYPE_TITLE[type])}>{title}</h2>}
                {text !== '' && (
                    <p className='mt-0.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {text}
                    </p>
                )}
            </div>
            {action !== null && (
                <a
                    className='inline-flex h-8 shrink-0 items-center gap-xs rounded-sm border border-light-outline px-md font-label text-label-md text-light-on-surface transition-colors hover:border-light-primary/50 dark:border-dark-outline dark:text-dark-on-surface dark:hover:border-dark-primary/50'
                    href={action.href}
                    {...(action.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                    {action.label}
                    {action.external && <Icon name='open_in_new' className='text-body-sm' />}
                </a>
            )}
            {onDismiss !== undefined && <NoticeDismissButton onDismiss={onDismiss} label={dismissLabel ?? ''} />}
        </article>
    );
}

/**
 * Frame section `top`: the administrator's topbar announcements as one floating strip over the
 * page content, with a dialog for the remaining ones. Every announcement can be dismissed (the X
 * remembers the dismissal per browser; editing the announcement shows it again).
 */
export function AnnouncementStrip({ source }: { readonly source: ServerNoticeSource }) {
    const { t } = useT('server_dashboard');
    const query = useAnnouncements(source.uuid);
    const [open, setOpen] = useState(false);
    useNoticeVersion();
    if (!query.isSuccess) return null;
    const { strip } = splitByPlacement(query.data);
    const visible = strip.filter((announcement) => !isNoticeDismissed(dismissKeyOf(announcement)));
    const first = visible[0];
    if (first === undefined) return null;
    const rest = visible.slice(1);
    const title = first.title?.trim() ?? '';
    const text = first.text?.trim() ?? '';
    const action = linkOf(first);
    const Glyph = announcementIcon(first.icon, first.type);
    const type = announcementType(first.type);
    const moreLabel =
        rest.length === 1
            ? t('announcements_more_one', { count: rest.length })
            : t('announcements_more_many', { count: rest.length });

    return (
        <>
            <div
                className={cn('flex w-full items-center gap-sm rounded-sm border px-md py-sm', TYPE_CARD[type])}
                data-plasma-type={type}
                data-plasma-notice='announcement-strip'
            >
                <span
                    className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-sm', TYPE_ICON[type])}
                    aria-hidden='true'
                >
                    <Glyph className='size-4' />
                </span>
                <p className='min-w-0 flex-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {title !== '' && <strong className={cn('font-semibold', TYPE_TITLE[type])}>{title}</strong>}
                    {title !== '' && text !== '' ? ' ' : null}
                    {text !== '' && <span>{text}</span>}
                </p>
                {action !== null && (
                    <a
                        className='shrink-0 font-label text-label-md text-light-primary hover:underline dark:text-dark-primary-text'
                        href={action.href}
                        {...(action.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    >
                        {action.label}
                    </a>
                )}
                {rest.length > 0 && (
                    <button
                        type='button'
                        className='shrink-0 rounded-sm border border-light-outline px-sm py-xs font-label text-label-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high dark:border-dark-outline dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high'
                        onClick={() => setOpen(true)}
                    >
                        {moreLabel}
                    </button>
                )}
                <NoticeDismissButton
                    onDismiss={() => dismissNotice(dismissKeyOf(first))}
                    label={t('announcement_dismiss')}
                />
            </div>
            {rest.length > 0 && (
                <Dialog open={open} onClose={() => setOpen(false)} title={t('announcements_title')}>
                    <div className='flex flex-col gap-md'>
                        {visible.map((announcement) => (
                            <AnnouncementCard key={announcement.id} announcement={announcement} />
                        ))}
                    </div>
                </Dialog>
            )}
        </>
    );
}

/**
 * Every above-content announcement as a card in the page flow: the console and the server
 * dashboard render this block after their stats row; the other server pages get it as a frame
 * section. Cards can be dismissed individually.
 */
export function AnnouncementCards({ source }: { readonly source: ServerNoticeSource }) {
    const { t } = useT('server_dashboard');
    const query = useAnnouncements(source.uuid);
    useNoticeVersion();
    const errorKey = `plasma:announcements-error:${source.uuid}`;

    if (query.isPending) {
        return (
            <div className='flex w-full flex-col gap-md' aria-hidden='true' data-plasma-notice='announcements-loading'>
                <div
                    className='flex items-start gap-md rounded-sm border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container'
                    aria-hidden='true'
                >
                    <Skeleton className='size-8 shrink-0 rounded' />
                    <span className='flex min-w-0 flex-1 flex-col gap-2'>
                        <Skeleton className='h-4 w-40 max-w-full rounded-sm' />
                        <Skeleton className='h-3 w-80 max-w-full rounded-sm' />
                    </span>
                </div>
            </div>
        );
    }

    if (query.isError) {
        if (isNoticeDismissed(errorKey)) return null;

        return (
            <div
                role='alert'
                data-plasma-notice='announcements-error'
                className='flex w-full flex-wrap items-center justify-between gap-md rounded-sm border border-light-error/40 bg-light-error/10 p-md dark:border-dark-error/40 dark:bg-dark-error/10'
            >
                <div className='min-w-0'>
                    <p className='font-label text-label-md text-light-error dark:text-dark-error'>
                        {t('announcements_error_title')}
                    </p>
                    <p className='mt-0.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {describeApiError(query.error)}
                    </p>
                </div>
                <div className='flex items-center gap-xs'>
                    <button
                        type='button'
                        className='inline-flex h-8 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container px-md font-label text-label-md text-light-on-surface transition-colors hover:bg-light-surface-container-high disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high'
                        disabled={query.isFetching}
                        onClick={() => void query.refetch()}
                    >
                        <Icon name='refresh' className='text-body-md' />
                        {t('announcements_retry')}
                    </button>
                    <NoticeDismissButton
                        onDismiss={() => dismissNotice(errorKey, 'session')}
                        label={t('announcement_dismiss')}
                    />
                </div>
            </div>
        );
    }

    const { cards } = splitByPlacement(query.data);
    const visible = cards.filter((announcement) => !isNoticeDismissed(dismissKeyOf(announcement)));
    if (visible.length === 0) return null;

    return (
        <div className='flex w-full flex-col gap-md'>
            {visible.map((announcement) => (
                <AnnouncementCard
                    key={announcement.id}
                    announcement={announcement}
                    onDismiss={() => dismissNotice(dismissKeyOf(announcement))}
                    dismissLabel={t('announcement_dismiss')}
                />
            ))}
        </div>
    );
}
