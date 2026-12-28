import { useEffect, useId, useState, type FormEvent } from 'react';
import { toast } from '@pterodactyl/sdk';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { apiErrorMessage } from '../files/apiError';
import { useT } from '../i18n';
import { cn } from '../ui/cn';

const CARD =
    'flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';
const LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const FIELD =
    'w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-md text-light-on-surface transition-colors duration-state-change ease-state-change placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';
const INVALID =
    'border-light-error dark:border-dark-error focus:border-light-error dark:focus:border-dark-error focus:ring-light-error dark:focus:ring-dark-error';
const ERROR = 'font-body text-body-sm text-light-error dark:text-dark-primary-text';
const PRIMARY =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

/**
 * `server.rename`: the Stitch "Server details" card. Name and description start from the saved
 * values; the name is required, and core saves through `model.save` (a failure is already reported
 * by the panel, so the card shows a localized note and keeps the typed values).
 */
export default function ServerRename({ model, className }: ViewProps<'server.rename'>) {
    const { t } = useT('settings');
    const nameId = useId();
    const descriptionId = useId();
    const errorId = `${nameId}-error`;
    const [name, setName] = useState(model.values.name);
    const [description, setDescription] = useState(model.values.description);
    const [nameError, setNameError] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    // Follow the saved values when the server query refreshes (after a save, or a rename elsewhere).
    useEffect(() => {
        setName(model.values.name);
        setDescription(model.values.description);
    }, [model.values.name, model.values.description]);

    if (!model.allowed) return null;

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (saving) return;

        const trimmed = name.trim();
        if (trimmed === '' || model.validateName(trimmed) !== undefined) {
            setNameError(t('name_required'));
            return;
        }

        setSaving(true);
        setNameError(null);
        setFailure(null);

        try {
            const saved = await model.save({ name: trimmed, description });

            if (saved) toast.success(t('details_saved'));
            else setFailure(t('details_save_failed'));
        } catch (cause) {
            setFailure(apiErrorMessage(cause, t('details_save_failed'), t('details_save_failed')));
        } finally {
            setSaving(false);
        }
    };

    return (
        <section aria-labelledby={`${nameId}-heading`} className={cn(CARD, className)}>
            <h2
                id={`${nameId}-heading`}
                className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
            >
                {t('details_title')}
            </h2>

            <form onSubmit={(event) => void submit(event)} className='flex flex-col gap-md' noValidate>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={nameId} className={LABEL}>
                        {t('name_label')}
                    </label>
                    <input
                        id={nameId}
                        type='text'
                        value={name}
                        autoComplete='off'
                        disabled={saving}
                        aria-invalid={nameError !== null}
                        aria-describedby={nameError !== null ? errorId : undefined}
                        onChange={(event) => {
                            setName(event.currentTarget.value);
                            setNameError(null);
                            setFailure(null);
                        }}
                        className={cn(FIELD, 'h-10', nameError !== null && INVALID)}
                    />
                    {nameError !== null && (
                        <p id={errorId} role='alert' className={ERROR}>
                            {nameError}
                        </p>
                    )}
                </div>

                <div className='flex flex-col gap-xs'>
                    <label htmlFor={descriptionId} className={LABEL}>
                        {t('description_label')}
                    </label>
                    <textarea
                        id={descriptionId}
                        rows={3}
                        value={description}
                        disabled={saving}
                        placeholder={t('description_placeholder')}
                        onChange={(event) => {
                            setDescription(event.currentTarget.value);
                            setFailure(null);
                        }}
                        className={cn(FIELD, 'resize-y p-md')}
                    />
                </div>

                {failure !== null && (
                    <p role='alert' className={ERROR}>
                        {failure}
                    </p>
                )}

                <div className='flex justify-end'>
                    <button type='submit' disabled={saving} aria-busy={saving || undefined} className={PRIMARY}>
                        {saving ? <span>{t('saving')}</span> : <span>{t('save')}</span>}
                    </button>
                </div>
            </form>
        </section>
    );
}
