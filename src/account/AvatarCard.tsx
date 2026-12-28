import { useRef, useState, type ChangeEvent } from 'react';
import { Avatar, type ViewProps } from '@pterodactyl/sdk';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AccountCard } from './AccountCard';
import { AccountSpinner } from './Feedback';
import { dangerButtonClass, primaryButtonClass } from './styles';

/**
 * `account.avatar`: the Stitch "Profile photo" card. The engine model owns the picked file, its
 * preview URL, save and remove; this card draws the 64px preview, uploads/saves the picked file,
 * and asks for confirmation before removing the saved picture.
 */
export default function AvatarCard({ model, className }: ViewProps<'account.avatar'>) {
    const { t } = useT('account');
    const inputRef = useRef<HTMLInputElement>(null);
    const [confirmingRemove, setConfirmingRemove] = useState(false);

    const hasSaved = model.avatar !== null && model.avatar !== '';
    const hasPicked = model.selected !== null;
    const canRemove = hasSaved && !hasPicked && !model.submitting;

    const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0] ?? null;
        model.select(file);
        // Allows picking the same file again after removing the selection.
        event.currentTarget.value = '';
    };

    const onPrimary = () => {
        if (hasPicked) {
            if (model.canSubmit) model.submit();
        } else {
            inputRef.current?.click();
        }
    };

    const onConfirmRemove = () => {
        setConfirmingRemove(false);
        model.remove();
    };

    return (
        <AccountCard
            icon='photo_camera'
            title={t('avatar_title')}
            description={t('avatar_description')}
            className={className}
        >
            <div className='flex flex-wrap items-center gap-lg'>
                <div className='flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-light-outline bg-light-secondary/20 dark:border-dark-outline dark:bg-dark-secondary/20'>
                    <Avatar name={model.uuid} image={model.preview} className='h-full w-full' />
                </div>
                <div className='flex flex-wrap items-center gap-sm'>
                    <input
                        ref={inputRef}
                        type='file'
                        accept={model.accept}
                        className='sr-only'
                        aria-label={t('avatar_file')}
                        tabIndex={-1}
                        onChange={onFileChange}
                    />
                    <button
                        type='button'
                        className={primaryButtonClass}
                        disabled={hasPicked ? !model.canSubmit || model.submitting : model.submitting}
                        aria-busy={model.submitting || undefined}
                        onClick={onPrimary}
                    >
                        {model.submitting ? <AccountSpinner /> : <Icon name='upload' className='text-title-md' />}
                        <span>{hasPicked ? t('avatar_save') : t('avatar_upload')}</span>
                    </button>
                    <button
                        type='button'
                        className={dangerButtonClass}
                        disabled={!canRemove}
                        onClick={() => setConfirmingRemove(true)}
                    >
                        <Icon name='delete' className='text-title-md' />
                        <span>{t('avatar_remove')}</span>
                    </button>
                </div>
            </div>
            <ConfirmDialog
                open={confirmingRemove}
                onClose={() => setConfirmingRemove(false)}
                title={t('avatar_remove_title')}
                description={t('avatar_remove_description')}
                confirmLabel={t('avatar_remove_confirm')}
                cancelLabel={t('cancel')}
                tone='danger'
                pending={model.submitting}
                onConfirm={onConfirmRemove}
            />
        </AccountCard>
    );
}
