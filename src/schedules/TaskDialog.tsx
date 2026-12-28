import { useId, useState, type FormEvent } from 'react';
import { Dialog } from '@pterodactyl/sdk';
import {
    type ScheduleTask,
    type ScheduleTaskAction,
    type ScheduleTaskForm,
    type ScheduleTaskValues,
} from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { powerSignalLabel, taskActionLabel } from './taskLabels';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const FIELD_INPUT =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const TEXTAREA =
    'w-full rounded-sm border border-light-outline bg-light-surface p-md font-mono text-mono-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const FIELD_LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const FIELD_HELP = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
const FIELD_ERROR = 'font-body text-body-sm text-light-error dark:text-dark-error';

function isTaskAction(value: string): value is ScheduleTaskAction {
    return value === 'command' || value === 'power' || value === 'backup';
}

function parseOffset(input: string): number | null {
    const trimmed = input.trim();
    if (trimmed === '') return null;

    const value = Number(trimmed);

    return Number.isFinite(value) ? value : null;
}

export interface TaskDialogProps {
    readonly form: ScheduleTaskForm;
    /** The task being edited; null when adding one. */
    readonly task: ScheduleTask | null;
    readonly onClose: () => void;
    /** Resolves whether the task was saved; a failure has already been reported. */
    readonly onSubmit: (values: ScheduleTaskValues) => Promise<boolean>;
}

/**
 * The task dialog: action, time offset, the payload of the chosen action (command, power signal
 * or ignored files) and whether to continue on failure. The model's `ScheduleTaskForm` supplies
 * the options, the initial values and the validators; the messages are the area's own.
 */
export default function TaskDialog({ form, task, onClose, onSubmit }: TaskDialogProps) {
    const { t } = useT('schedules');
    const initial = form.values(task ?? undefined);
    const [action, setAction] = useState<ScheduleTaskAction>(initial.action);
    const [payload, setPayload] = useState(initial.payload);
    const [offsetInput, setOffsetInput] = useState(initial.timeOffset === null ? '' : String(initial.timeOffset));
    const [continueOnFailure, setContinueOnFailure] = useState(initial.continueOnFailure);
    const [offsetError, setOffsetError] = useState<string | undefined>(undefined);
    const [payloadError, setPayloadError] = useState<string | undefined>(undefined);
    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const actionId = useId();
    const offsetId = useId();
    const offsetErrorId = `${offsetId}-error`;
    const payloadId = useId();
    const payloadErrorId = `${payloadId}-error`;
    const continueId = useId();
    const continueHelpId = useId();
    const formId = useId();

    const close = () => {
        if (!submitting) onClose();
    };

    const changeAction = (value: string) => {
        if (!isTaskAction(value)) return;

        setAction(value);
        setPayload(form.payloadFor(value, task ?? undefined));
        setPayloadError(undefined);
        setFormError(null);
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting) return;

        const timeOffset = parseOffset(offsetInput);
        const values: ScheduleTaskValues = { action, payload, timeOffset, continueOnFailure };
        let invalid = false;

        if (form.validateTimeOffset(timeOffset) !== undefined) {
            setOffsetError(t('task_offset_invalid'));
            invalid = true;
        } else {
            setOffsetError(undefined);
        }
        if (form.validatePayload(action, payload) !== undefined) {
            setPayloadError(t('task_payload_invalid'));
            invalid = true;
        } else {
            setPayloadError(undefined);
        }
        if (form.validate(values) !== null) {
            setFormError(t('task_backup_unavailable'));
            invalid = true;
        } else {
            setFormError(null);
        }
        if (invalid) return;

        setSubmitting(true);
        try {
            const saved = await onSubmit(values);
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
            title={task === null ? t('task_create_title') : t('task_edit_title')}
            preventExternalClose={submitting}
            hideCloseIcon={submitting}
        >
            <form
                id={formId}
                onSubmit={(event) => void submit(event)}
                className='flex max-h-[70vh] flex-col gap-md overflow-y-auto pr-xs'
                noValidate
            >
                {formError !== null && (
                    <p
                        role='alert'
                        className='rounded-sm border border-light-error/30 bg-light-error/10 px-md py-sm font-body text-body-sm text-light-error dark:border-dark-error/30 dark:bg-dark-error/10 dark:text-dark-error'
                    >
                        {formError}
                    </p>
                )}

                <div className='grid grid-cols-1 gap-md sm:grid-cols-2'>
                    <div className='flex flex-col gap-xs'>
                        <label htmlFor={actionId} className={FIELD_LABEL}>
                            {t('task_action_label')}
                        </label>
                        <select
                            id={actionId}
                            value={action}
                            disabled={submitting}
                            onChange={(event) => changeAction(event.currentTarget.value)}
                            className={cn(FIELD_INPUT, 'font-body')}
                        >
                            {form.actions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {taskActionLabel(option.value, t, option.label)}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className='flex flex-col gap-xs'>
                        <label htmlFor={offsetId} className={FIELD_LABEL}>
                            {t('task_offset_label')}
                        </label>
                        <input
                            id={offsetId}
                            type='number'
                            min={0}
                            max={900}
                            step={1}
                            value={offsetInput}
                            disabled={submitting}
                            aria-invalid={offsetError === undefined ? undefined : true}
                            aria-describedby={offsetError === undefined ? undefined : offsetErrorId}
                            onChange={(event) => {
                                setOffsetInput(event.currentTarget.value);
                                if (offsetError !== undefined) setOffsetError(undefined);
                            }}
                            className={cn(FIELD_INPUT, 'font-mono tabular-nums')}
                        />
                        {offsetError !== undefined ? (
                            <p id={offsetErrorId} className={FIELD_ERROR}>
                                {offsetError}
                            </p>
                        ) : (
                            <p className={FIELD_HELP}>{t('task_offset_description')}</p>
                        )}
                    </div>
                </div>

                <div className='flex flex-col gap-xs'>
                    <label htmlFor={payloadId} className={FIELD_LABEL}>
                        {action === 'command'
                            ? t('task_command_label')
                            : action === 'power'
                              ? t('task_power_label')
                              : t('task_ignored_label')}
                    </label>
                    {action === 'power' ? (
                        <select
                            id={payloadId}
                            value={payload}
                            disabled={submitting}
                            onChange={(event) => setPayload(event.currentTarget.value)}
                            className={cn(FIELD_INPUT, 'font-body')}
                        >
                            {form.powerSignals.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {powerSignalLabel(option.value, t, option.label)}
                                </option>
                            ))}
                            {!form.powerSignals.some((option) => option.value === payload) && payload !== '' && (
                                <option value={payload}>{payload}</option>
                            )}
                        </select>
                    ) : (
                        <textarea
                            id={payloadId}
                            rows={action === 'backup' ? 3 : 4}
                            value={payload}
                            disabled={submitting}
                            placeholder={
                                action === 'command' ? t('task_command_placeholder') : t('task_ignored_placeholder')
                            }
                            aria-invalid={payloadError === undefined ? undefined : true}
                            aria-describedby={payloadError === undefined ? undefined : payloadErrorId}
                            onChange={(event) => {
                                setPayload(event.currentTarget.value);
                                if (payloadError !== undefined) setPayloadError(undefined);
                            }}
                            className={TEXTAREA}
                        />
                    )}
                    {payloadError !== undefined ? (
                        <p id={payloadErrorId} className={FIELD_ERROR}>
                            {payloadError}
                        </p>
                    ) : action === 'backup' ? (
                        <p className={FIELD_HELP}>{t('task_ignored_description')}</p>
                    ) : null}
                </div>

                <label
                    htmlFor={continueId}
                    aria-label={t('task_continue_label')}
                    className='flex cursor-pointer items-start justify-between gap-md rounded-sm border border-light-outline/70 bg-light-surface-container-high/40 p-sm dark:border-dark-outline/70 dark:bg-dark-surface-container-high/40'
                >
                    <span className='flex flex-col gap-xs'>
                        <span className={FIELD_LABEL}>{t('task_continue_label')}</span>
                        <span id={continueHelpId} className={FIELD_HELP}>
                            {t('task_continue_description')}
                        </span>
                    </span>
                    <input
                        id={continueId}
                        type='checkbox'
                        checked={continueOnFailure}
                        disabled={submitting}
                        aria-describedby={continueHelpId}
                        onChange={(event) => setContinueOnFailure(event.currentTarget.checked)}
                        className='mt-0.5 size-4 shrink-0 cursor-pointer accent-light-primary disabled:cursor-not-allowed disabled:opacity-50 dark:accent-dark-primary'
                    />
                </label>
            </form>
            <Dialog.Footer>
                <div className='flex flex-wrap items-center justify-end gap-sm'>
                    <button type='button' onClick={close} disabled={submitting} className={QUIET_BUTTON}>
                        {t('task_cancel')}
                    </button>
                    <button
                        type='submit'
                        form={formId}
                        disabled={submitting}
                        aria-busy={submitting}
                        className={PRIMARY_BUTTON}
                    >
                        <Icon name='save' className='text-title-md' />
                        {submitting ? t('task_saving') : task === null ? t('task_create_submit') : t('task_save')}
                    </button>
                </div>
            </Dialog.Footer>
        </Dialog>
    );
}
