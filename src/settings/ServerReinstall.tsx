import { useId, useState } from 'react';
import { toast } from '@pterodactyl/sdk';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { apiErrorMessage } from '../files/apiError';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { cn } from '../ui/cn';

/** Typed token for the irreversible reinstall; the same literal in every locale. */
const REINSTALL_TOKEN = 'REINSTALL';

const WARNINGS = [
    'reinstall_warning_stop',
    'reinstall_warning_files',
    'reinstall_warning_data',
    'reinstall_warning_irreversible',
] as const;

const DANGER_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-error px-md font-label text-label-md text-white transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-error';

/**
 * `server.reinstall`: the Stitch danger card. It lists the consequences, shows why a reinstall is
 * unavailable when core says so, and asks for a typed confirmation (`REINSTALL`) on the shared
 * typed-confirm dialog before calling `model.reinstall()`. A failed start keeps the dialog open
 * with its message; the panel reports the request itself as a toast.
 */
export default function ServerReinstall({ model, className }: ViewProps<'server.reinstall'>) {
    const { t } = useT('settings');
    const headingId = useId();
    const [confirming, setConfirming] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!model.allowed) return null;

    const close = () => {
        if (pending) return;
        setConfirming(false);
        setError(null);
    };

    const run = async () => {
        if (pending) return;
        setPending(true);
        setError(null);

        try {
            const started = await model.reinstall();
            setPending(false);
            if (started) {
                setConfirming(false);
                toast.success(t('reinstall_started'));
            } else {
                setError(t('reinstall_failed'));
            }
        } catch (cause) {
            setPending(false);
            setError(apiErrorMessage(cause, t('reinstall_failed'), t('reinstall_failed')));
        }
    };

    return (
        <section aria-labelledby={headingId} className={cn('flex max-w-3xl flex-col gap-md', className)}>
            <div>
                <h2 id={headingId} className='font-headline text-title-md text-light-error dark:text-dark-primary-text'>
                    {t('danger_title')}
                </h2>
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('danger_subtitle')}
                </p>
            </div>

            <div className='flex flex-col gap-md rounded-lg border border-light-error/40 bg-light-surface-container p-lg dark:border-dark-error/40 dark:bg-dark-surface-container'>
                <div className='flex items-center gap-sm text-light-error dark:text-dark-primary-text'>
                    <Icon name='sync_problem' className='text-title-md' />
                    <h3 className='font-headline text-title-md'>{t('reinstall_title')}</h3>
                </div>

                <ul className='m-0 flex list-disc flex-col gap-xs pl-lg font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {WARNINGS.map((key) => (
                        <li key={key}>{t(key)}</li>
                    ))}
                </ul>

                {model.unavailable !== null && (
                    <p className='m-0 rounded-sm border border-light-warning/30 bg-light-warning/10 p-md font-body text-body-sm text-light-on-surface dark:border-dark-warning/30 dark:bg-dark-warning/10 dark:text-dark-on-surface'>
                        <strong className='font-label'>{t('reinstall_unavailable')}</strong> {model.unavailable}
                    </p>
                )}

                <div className='flex flex-wrap items-center justify-between gap-md border-t border-light-outline pt-md dark:border-dark-outline'>
                    <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('reinstall_starts')}
                    </span>
                    <button
                        type='button'
                        disabled={model.unavailable !== null}
                        onClick={() => {
                            setError(null);
                            setConfirming(true);
                        }}
                        className={DANGER_BUTTON}
                    >
                        <Icon name='refresh' className='text-body-md' />
                        <span>{t('reinstall_button')}</span>
                    </button>
                </div>
            </div>

            <ConfirmDialog
                open={confirming}
                onClose={close}
                title={t('reinstall_confirm_title')}
                description={t('reinstall_confirm_description')}
                confirmLabel={t('reinstall_button')}
                cancelLabel={t('cancel')}
                tone='danger'
                pending={pending}
                onConfirm={() => void run()}
                requiredText={REINSTALL_TOKEN}
                requiredTextLabel={t('reinstall_token_label')}
                requiredTextPrompt={
                    <>
                        {t('reinstall_typed_prompt_prefix')}{' '}
                        <span className='plasma-code-chip font-mono'>{REINSTALL_TOKEN}</span>{' '}
                        {t('reinstall_typed_prompt_suffix')}
                    </>
                }
                copyButton={{
                    ariaLabel: t('reinstall_copy_aria'),
                    copiedMessage: t('reinstall_copied'),
                    failedMessage: t('reinstall_copy_failed'),
                }}
            >
                {error !== null && (
                    <p role='alert' className='font-body text-body-sm text-light-error dark:text-dark-primary-text'>
                        {error}
                    </p>
                )}
            </ConfirmDialog>
        </section>
    );
}
