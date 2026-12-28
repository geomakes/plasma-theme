import { useId, useState, type FormEvent } from 'react';
import { Dialog } from '@pterodactyl/sdk';
import type { ScheduleFormValues } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { CronGuideEntries } from './CronGuide';
import { useAutoFocus } from '../ui/focus';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const FIELD_INPUT =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const CRON_INPUT =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-sm text-center font-mono text-mono-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const FIELD_LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const FIELD_HELP = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
const SWITCH_ROW =
    'flex items-center justify-between gap-md rounded-sm border border-light-outline/70 bg-light-surface-container-high/40 p-sm dark:border-dark-outline/70 dark:bg-dark-surface-container-high/40';

const CHECKBOX =
    'size-4 shrink-0 cursor-pointer accent-light-primary disabled:cursor-not-allowed disabled:opacity-50 dark:accent-dark-primary';

export interface ScheduleDialogProps {
    /** The values the form starts from: the list defaults or the schedule's current values. */
    readonly values: ScheduleFormValues;
    /** True when the form edits an existing schedule. */
    readonly editing: boolean;
    readonly onClose: () => void;
    /** Resolves whether the schedule was saved; a failure has already been reported. */
    readonly onSubmit: (values: ScheduleFormValues) => Promise<boolean>;
}

const CRON_FIELDS = [
    { field: 'minute', label: 'cron_minute', hint: '0–59' },
    { field: 'hour', label: 'cron_hour', hint: '0–23' },
    { field: 'dayOfMonth', label: 'cron_day_month', hint: '1–31' },
    { field: 'month', label: 'cron_month', hint: '1–12' },
    { field: 'dayOfWeek', label: 'cron_day_week', hint: '0–7' },
] as const;

function ToggleRow({
    id,
    label,
    description,
    checked,
    disabled,
    onChange,
}: {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly checked: boolean;
    readonly disabled: boolean;
    readonly onChange: (checked: boolean) => void;
}) {
    const descriptionId = useId();

    return (
        <label htmlFor={id} aria-label={label} className={cn(SWITCH_ROW, 'cursor-pointer')}>
            <span className='flex flex-col gap-xs'>
                <span className={FIELD_LABEL}>{label}</span>
                <span id={descriptionId} className={FIELD_HELP}>
                    {description}
                </span>
            </span>
            <input
                id={id}
                type='checkbox'
                role='switch'
                checked={checked}
                disabled={disabled}
                aria-describedby={descriptionId}
                onChange={(event) => onChange(event.currentTarget.checked)}
                className={CHECKBOX}
            />
        </label>
    );
}

/**
 * The create/edit schedule dialog: name, the five cron fields (with the guide one toggle away),
 * "only when online" and enabled. Both the list (create) and the detail header (edit) use it; the
 * model validates the save and reports rejections itself.
 */
export default function ScheduleDialog({ values, editing, onClose, onSubmit }: ScheduleDialogProps) {
    const { t } = useT('schedules');
    const nameId = useId();
    const formId = useId();
    const guideId = useId();
    const onlineId = useId();
    const enabledId = useId();
    useAutoFocus(nameId);
    const [name, setName] = useState(values.name);
    const [minute, setMinute] = useState(values.minute);
    const [hour, setHour] = useState(values.hour);
    const [dayOfMonth, setDayOfMonth] = useState(values.dayOfMonth);
    const [month, setMonth] = useState(values.month);
    const [dayOfWeek, setDayOfWeek] = useState(values.dayOfWeek);
    const [enabled, setEnabled] = useState(values.enabled);
    const [onlyWhenOnline, setOnlyWhenOnline] = useState(values.onlyWhenOnline);
    const [guideOpen, setGuideOpen] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const cronValues: Readonly<Record<string, string>> = { minute, hour, dayOfMonth, month, dayOfWeek };
    const cronSetters: Readonly<Record<string, (value: string) => void>> = {
        minute: setMinute,
        hour: setHour,
        dayOfMonth: setDayOfMonth,
        month: setMonth,
        dayOfWeek: setDayOfWeek,
    };

    const close = () => {
        if (!submitting) onClose();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting) return;

        const nextName = name.trim();
        const nextCron = {
            minute: minute.trim(),
            hour: hour.trim(),
            dayOfMonth: dayOfMonth.trim(),
            month: month.trim(),
            dayOfWeek: dayOfWeek.trim(),
        };
        if (nextName === '') {
            setFormError(t('name_required'));

            return;
        }
        if (Object.values(nextCron).some((value) => value === '')) {
            setFormError(t('cron_required'));

            return;
        }
        setFormError(null);

        setSubmitting(true);
        try {
            const saved = await onSubmit({ name: nextName, ...nextCron, enabled, onlyWhenOnline });
            if (saved) onClose();
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog
            open
            onClose={close}
            title={editing ? t('edit_title') : t('create_title')}
            preventExternalClose={submitting}
            hideCloseIcon={submitting}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className='flex flex-col gap-md' noValidate>
                {formError !== null && (
                    <p
                        role='alert'
                        className='rounded-sm border border-light-error/30 bg-light-error/10 px-md py-sm font-body text-body-sm text-light-error dark:border-dark-error/30 dark:bg-dark-error/10 dark:text-dark-error'
                    >
                        {formError}
                    </p>
                )}

                <div className='flex flex-col gap-xs'>
                    <label htmlFor={nameId} className={FIELD_LABEL}>
                        {t('name_label')}
                    </label>
                    <input
                        id={nameId}
                        type='text'
                        value={name}
                        autoComplete='off'
                        disabled={submitting}
                        placeholder={t('name_placeholder')}
                        onChange={(event) => {
                            setName(event.currentTarget.value);
                            if (formError !== null) setFormError(null);
                        }}
                        className={FIELD_INPUT}
                    />
                </div>

                <fieldset className='flex min-w-0 flex-col gap-sm'>
                    <legend className={FIELD_LABEL}>{t('cron_fields_label')}</legend>
                    <div className='grid grid-cols-2 gap-md sm:grid-cols-5'>
                        {CRON_FIELDS.map(({ field, label, hint }) => (
                            <label key={field} className='flex min-w-0 flex-col gap-xs'>
                                <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                    {t(label)}
                                </span>
                                <input
                                    type='text'
                                    value={cronValues[field] ?? ''}
                                    autoComplete='off'
                                    spellCheck={false}
                                    aria-label={`${t(label)} (${hint})`}
                                    disabled={submitting}
                                    onChange={(event) => cronSetters[field]?.(event.currentTarget.value)}
                                    className={CRON_INPUT}
                                />
                            </label>
                        ))}
                    </div>
                    <p className={FIELD_HELP}>{t('cron_help')}</p>
                </fieldset>

                <div className='overflow-hidden rounded-sm border border-light-outline dark:border-dark-outline'>
                    <button
                        type='button'
                        aria-expanded={guideOpen}
                        aria-controls={guideId}
                        onClick={() => setGuideOpen((shown) => !shown)}
                        className='flex w-full items-center justify-between gap-sm px-md py-sm text-left transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high/40 dark:hover:bg-dark-surface-container-high/40'
                    >
                        <span className='flex items-center gap-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                            <Icon
                                name='help_outline'
                                className='text-title-md text-light-primary dark:text-dark-primary-text'
                            />
                            {guideOpen ? t('hide_guide') : t('show_guide')}
                        </span>
                        <Icon
                            name='expand_more'
                            className={cn(
                                'text-title-md text-light-on-surface-variant transition-transform duration-state-change ease-state-change dark:text-dark-on-surface-variant',
                                guideOpen && 'rotate-180'
                            )}
                        />
                    </button>
                    {guideOpen && (
                        <div
                            id={guideId}
                            className='border-t border-light-outline/60 px-md py-sm dark:border-dark-outline/60'
                        >
                            <CronGuideEntries className='mt-xs' />
                        </div>
                    )}
                </div>

                <ToggleRow
                    id={onlineId}
                    label={t('only_when_online')}
                    description={t('only_when_online_description')}
                    checked={onlyWhenOnline}
                    disabled={submitting}
                    onChange={setOnlyWhenOnline}
                />
                <ToggleRow
                    id={enabledId}
                    label={t('enabled_label')}
                    description={t('enabled_description')}
                    checked={enabled}
                    disabled={submitting}
                    onChange={setEnabled}
                />
            </form>
            <Dialog.Footer>
                <div className='flex flex-wrap items-center justify-end gap-sm'>
                    <button type='button' onClick={close} disabled={submitting} className={QUIET_BUTTON}>
                        {t('cancel')}
                    </button>
                    <button
                        type='submit'
                        form={formId}
                        disabled={submitting}
                        aria-busy={submitting}
                        className={PRIMARY_BUTTON}
                    >
                        <Icon name={editing ? 'save' : 'add'} className='text-title-md' />
                        {submitting ? t('saving') : editing ? t('save_submit') : t('create_submit')}
                    </button>
                </div>
            </Dialog.Footer>
        </Dialog>
    );
}
