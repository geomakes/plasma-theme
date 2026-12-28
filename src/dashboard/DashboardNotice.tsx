import { useT } from '../i18n';
import { Icon } from '../icons';
import { NoticeDismissButton, NoticeLayer } from '../ui/noticeLayer';
import { dismissNotice, isNoticeDismissed, useNoticeVersion } from '../ui/noticeDismiss';

export interface DashboardNoticeProps {
    readonly title: string;
    readonly message: string;
    readonly onRetry: () => void;
    readonly retrying?: boolean;
}

function noticeKey(title: string, message: string): string {
    let hash = 5381;
    const source = `${title}|${message}`;
    for (let index = 0; index < source.length; index += 1) {
        hash = ((hash << 5) + hash + source.charCodeAt(index)) >>> 0;
    }

    return `plasma:dashboard-notice:${hash.toString(36)}`;
}

/**
 * A non-blocking warning for supplementary data (folders, artwork) with its own retry. It floats
 * over the dashboard in the shared notice layer and can be dismissed for this browser session.
 */
export function DashboardNotice({ title, message, onRetry, retrying = false }: DashboardNoticeProps) {
    const { t } = useT('dashboard');
    const key = noticeKey(title, message);
    useNoticeVersion();

    if (isNoticeDismissed(key)) return null;

    return (
        <NoticeLayer>
            <div
                role='alert'
                data-plasma-notice='dashboard'
                className='pointer-events-auto flex w-full max-w-[720px] flex-wrap items-center justify-between gap-md rounded-sm border border-light-warning/30 bg-light-warning/10 px-lg py-md shadow-lg dark:border-dark-warning/30 dark:bg-dark-warning/10'
            >
                <div className='flex min-w-0 flex-1 items-center gap-md'>
                    <Icon name='warning' className='shrink-0 text-title-md text-light-warning dark:text-dark-warning' />
                    <p className='min-w-0 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface'>
                        <span className='font-label text-label-md text-light-warning dark:text-dark-warning'>
                            {title}
                        </span>{' '}
                        <span>{message}</span>
                    </p>
                </div>
                <div className='flex shrink-0 items-center gap-xs'>
                    <button
                        type='button'
                        onClick={onRetry}
                        disabled={retrying}
                        className='inline-flex items-center gap-xs font-label text-label-sm text-light-warning hover:underline disabled:opacity-60 dark:text-dark-warning'
                    >
                        <Icon name='refresh' className='text-label-lg' />
                        {t('retry')}
                    </button>
                    <NoticeDismissButton onDismiss={() => dismissNotice(key, 'session')} label={t('notice_dismiss')} />
                </div>
            </div>
        </NoticeLayer>
    );
}
