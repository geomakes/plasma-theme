import { useId } from 'react';
import { Dialog, QrCode } from '@pterodactyl/sdk';
import { type AccountTwoFactorModel, type TwoFactorSetupModel, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { AccountAlert } from './AccountAlert';
import { AccountCard } from './AccountCard';
import { AccountField } from './AccountField';
import { AccountSpinner, CopyTextButton, RetryButton } from './Feedback';
import {
    cardDescriptionClass,
    dangerButtonClass,
    pillBase,
    pillNeutralClass,
    pillSuccessClass,
    primaryButtonClass,
    quietButtonClass,
} from './styles';
import { cn } from '../ui/cn';

function StatusPill({ enabled }: { readonly enabled: boolean }) {
    const { t } = useT('account');

    return (
        <span
            className={cn(pillBase, enabled ? pillSuccessClass : pillNeutralClass)}
            data-plasma-two-factor-status={enabled ? 'enabled' : 'disabled'}
        >
            {enabled ? t('two_factor_enabled') : t('two_factor_disabled')}
        </span>
    );
}

function SecretCode({ secret }: { readonly secret: string | null }) {
    const { t } = useT('account');

    if (secret === null) {
        return <p className={cn(cardDescriptionClass, 'text-center')}>{t('two_factor_secret_loading')}</p>;
    }

    const grouped = secret.match(/.{1,4}/g)?.join(' ') ?? secret;

    return (
        <div className='flex min-w-0 flex-wrap items-center justify-center gap-sm'>
            <p className='break-all text-center font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'>
                {grouped}
            </p>
            <CopyTextButton text={secret} label={t('two_factor_secret_copy')} />
        </div>
    );
}

function SetupPanel({ setup }: { readonly setup: TwoFactorSetupModel }) {
    const { t } = useT('account');

    if (setup.error !== null) {
        return (
            <AccountAlert
                tone='danger'
                role='alert'
                title={t('two_factor_qr_failed')}
                action={<RetryButton onRetry={setup.retry} />}
            >
                {setup.error}
            </AccountAlert>
        );
    }

    if (setup.qrCode === null) {
        return (
            <div
                role='status'
                aria-label={t('two_factor_qr_loading')}
                className='mx-auto flex h-56 w-56 items-center justify-center rounded-sm border border-light-outline bg-light-surface text-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-primary'
            >
                <AccountSpinner className='plasma-account-spinner-lg' />
            </div>
        );
    }

    return (
        <>
            <div
                role='img'
                aria-label={t('two_factor_qr_label')}
                className='mx-auto flex h-56 w-56 items-center justify-center rounded-sm border border-light-outline bg-white p-2 dark:border-dark-outline'
            >
                <QrCode value={setup.qrCode} className='h-full w-full' />
            </div>
            <div className='flex flex-col gap-xs'>
                <p className={cn(cardDescriptionClass, 'text-center')}>{t('two_factor_secret_label')}</p>
                <SecretCode secret={setup.secret} />
            </div>
        </>
    );
}

function EnableTwoFactorDialog({ model }: { readonly model: AccountTwoFactorModel }) {
    const { t } = useT('account');
    const formId = useId();
    const { setup } = model;

    return (
        <Dialog
            open={model.dialog === 'enable'}
            onClose={model.closeDialog}
            preventExternalClose={setup.submitting}
            hideCloseIcon={setup.submitting}
            title={t('two_factor_enable_title')}
            description={t('two_factor_enable_description')}
        >
            <form
                id={formId}
                noValidate
                className='flex flex-col gap-lg pt-md'
                onSubmit={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setup.submit();
                }}
            >
                <SetupPanel setup={setup} />
                <p className={cardDescriptionClass}>{t('two_factor_instructions')}</p>
                <AccountField
                    field={setup.fields.code}
                    label={t('two_factor_code_label')}
                    placeholder={t('two_factor_code_placeholder')}
                    mono
                    autoFocus
                />
                <AccountField
                    field={setup.fields.password}
                    label={t('two_factor_password_label')}
                    placeholder={t('password_placeholder')}
                />
            </form>
            <Dialog.Footer>
                <button
                    type='button'
                    className={quietButtonClass}
                    onClick={model.closeDialog}
                    disabled={setup.submitting}
                >
                    {t('cancel')}
                </button>
                <button
                    type='submit'
                    form={formId}
                    className={primaryButtonClass}
                    disabled={!setup.canSubmit || setup.submitting}
                    aria-busy={setup.submitting || undefined}
                >
                    {setup.submitting && <AccountSpinner />}
                    <span>{t('two_factor_enable_submit')}</span>
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

function DisableTwoFactorDialog({ model }: { readonly model: AccountTwoFactorModel }) {
    const { t } = useT('account');
    const formId = useId();
    const { disable } = model;

    return (
        <Dialog
            open={model.dialog === 'disable'}
            onClose={model.closeDialog}
            preventExternalClose={disable.submitting}
            hideCloseIcon={disable.submitting}
            title={t('two_factor_disable_title')}
            description={t('two_factor_disable_description')}
        >
            <form
                id={formId}
                noValidate
                className='flex flex-col gap-lg pt-md'
                onSubmit={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    disable.submit();
                }}
            >
                <AccountField
                    field={disable.fields.password}
                    label={t('two_factor_disable_password')}
                    placeholder={t('password_placeholder')}
                    autoFocus
                />
            </form>
            <Dialog.Footer>
                <button
                    type='button'
                    className={quietButtonClass}
                    onClick={model.closeDialog}
                    disabled={disable.submitting}
                >
                    {t('cancel')}
                </button>
                <button
                    type='submit'
                    form={formId}
                    className={dangerButtonClass}
                    disabled={!disable.canSubmit || disable.submitting}
                    aria-busy={disable.submitting || undefined}
                >
                    {disable.submitting && <AccountSpinner />}
                    <span>{t('two_factor_disable_submit')}</span>
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

function RecoveryTokensDialog({ model }: { readonly model: AccountTwoFactorModel }) {
    const { t } = useT('account');
    const tokens = model.recoveryTokens;
    const grouped: [string, string][] = [];

    for (let index = 0; index < tokens.length; index += 2) {
        grouped.push([tokens[index] ?? '', tokens[index + 1] ?? '']);
    }

    return (
        <Dialog
            open={tokens.length > 0}
            onClose={model.dismissRecoveryTokens}
            preventExternalClose
            hideCloseIcon
            title={t('two_factor_recovery_title')}
            description={t('two_factor_recovery_description')}
        >
            <div className='flex flex-col gap-md pt-md'>
                <div className='flex items-start justify-between gap-sm rounded-sm border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface'>
                    <pre className='flex-1 overflow-x-auto font-mono text-mono-sm leading-6 text-light-on-surface dark:text-dark-on-surface'>
                        {grouped.map(([first, second]) => (
                            <span key={`${first}-${second}`} className='block'>
                                {first}
                                {second !== '' ? `  ${second}` : ''}
                            </span>
                        ))}
                    </pre>
                    <CopyTextButton text={tokens.join('\n')} label={t('two_factor_recovery_copy')} />
                </div>
                <AccountAlert tone='danger' icon='warning'>
                    {t('two_factor_recovery_warning')}
                </AccountAlert>
            </div>
            <Dialog.Footer>
                <button type='button' className={primaryButtonClass} onClick={model.dismissRecoveryTokens}>
                    {t('two_factor_recovery_done')}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

/**
 * `account.twoFactor`: the Stitch "Two-step verification" card (Security section of the overview).
 * The engine model owns the enabled state, the open dialog, the setup secret/QR, both forms and the
 * one-time recovery tokens; the card draws the status pill, the enable/disable actions and the
 * three dialogs (QR + secret + code/password, disable password, recovery codes).
 */
export default function TwoFactorCard({ model, className }: ViewProps<'account.twoFactor'>) {
    const { t } = useT('account');

    return (
        <AccountCard
            icon='phonelink_lock'
            title={t('two_factor_title')}
            tone={model.enabled ? 'success' : 'primary'}
            action={<StatusPill enabled={model.enabled} />}
            className={className}
        >
            <p className={cardDescriptionClass}>{t('two_factor_body')}</p>
            <div className='flex justify-start'>
                {model.enabled ? (
                    <button type='button' className={dangerButtonClass} onClick={() => model.openDialog('disable')}>
                        <span>{t('two_factor_disable')}</span>
                    </button>
                ) : (
                    <button type='button' className={primaryButtonClass} onClick={() => model.openDialog('enable')}>
                        <Icon name='phonelink_lock' className='text-title-md' />
                        <span>{t('two_factor_enable')}</span>
                    </button>
                )}
            </div>
            <EnableTwoFactorDialog model={model} />
            <DisableTwoFactorDialog model={model} />
            <RecoveryTokensDialog model={model} />
        </AccountCard>
    );
}
