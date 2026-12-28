import { useEffect, useId, useRef, useState } from 'react';
import { Switch, useDebouncedCallback } from '@pterodactyl/sdk';
import { type StartupVariable, type StartupVariablesModel, type ViewProps } from '@pterodactyl/sdk/theme';
import { apiErrorMessage } from '../files/apiError';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon } from '../icons';
import { cn } from '../ui/cn';

const CARD =
    'flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';
const TILE =
    'flex flex-col gap-xs rounded-sm border border-light-outline bg-light-surface-container-high/40 p-md dark:border-dark-outline dark:bg-dark-surface-container-high/40';
const FIELD =
    'h-9 w-full rounded-sm border border-light-outline bg-light-surface px-md font-mono text-mono-sm text-light-on-surface transition-colors duration-state-change ease-state-change placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary read-only:opacity-70 disabled:cursor-not-allowed disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';
const LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const NOTE = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
const BADGE =
    'inline-flex shrink-0 items-center rounded-full bg-light-surface-container-high px-sm py-0.5 font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';

function VariableField({
    model,
    variable,
}: {
    readonly model: StartupVariablesModel;
    readonly variable: StartupVariable;
}) {
    const { t } = useT('startup');
    const inputId = useId();
    const labelId = `${inputId}-label`;
    const [draft, setDraft] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;

        return () => {
            mounted.current = false;
        };
    }, []);

    const settings = usePlasmaSettings();
    const value = draft ?? variable.value;
    const editable = model.canEdit && variable.editable && settings.allow_startup_variables !== false;
    const { control } = variable;

    // Core saves a variable when asked; edits to a text field are debounced, selects and switches save at once.
    const persist = (update: StartupVariablesModel['update'], key: string, next: string) => {
        if (mounted.current) {
            setSaving(true);
            setSaved(false);
            setError(null);
        }

        void update(key, next).then(
            () => {
                if (!mounted.current) return;
                setSaving(false);
                setDraft((current) => (current === next ? null : current));
                setSaved(true);
            },
            (cause: unknown) => {
                if (!mounted.current) return;
                setSaving(false);
                setError(apiErrorMessage(cause, t('variable_save_failed'), t('variable_save_failed')));
            }
        );
    };
    const saveLater = useDebouncedCallback(persist, 500);

    const change = (next: string) => {
        if (!editable) return;
        setDraft(next);
        setSaved(false);
        setError(null);
        if (control.kind === 'text') saveLater(model.update, variable.key, next);
        else persist(model.update, variable.key, next);
    };

    return (
        <div className={TILE}>
            <div className='flex items-start justify-between gap-sm'>
                {control.kind === 'switch' ? (
                    <span id={labelId} className={LABEL}>
                        {variable.name}
                    </span>
                ) : (
                    <label htmlFor={inputId} className={LABEL}>
                        {variable.name}
                    </label>
                )}
                <div className='flex shrink-0 flex-wrap items-center justify-end gap-sm'>
                    {!variable.editable && <span className={BADGE}>{t('variable_read_only')}</span>}
                    {saving && (
                        <span
                            role='status'
                            className='flex items-center gap-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        >
                            <span className='plasma-startup-spinner' aria-hidden='true' />
                            {t('variable_saving')}
                        </span>
                    )}
                    {!saving && saved && (
                        <span
                            role='status'
                            className='font-label text-label-sm text-light-success dark:text-dark-success'
                        >
                            {t('variable_saved')}
                        </span>
                    )}
                </div>
            </div>

            {control.kind === 'text' && (
                <input
                    id={inputId}
                    type='text'
                    name={variable.key}
                    value={value}
                    placeholder={variable.defaultValue}
                    readOnly={!editable}
                    aria-readonly={!editable}
                    onChange={(event) => change(event.currentTarget.value)}
                    onBlur={() => saveLater.flush()}
                    className={FIELD}
                />
            )}
            {control.kind === 'select' && (
                <select
                    id={inputId}
                    value={value}
                    disabled={!editable}
                    onChange={(event) => change(event.currentTarget.value)}
                    className={cn(FIELD, 'appearance-none disabled:opacity-60')}
                >
                    {!control.options.includes(value) && value !== '' && <option value={value}>{value}</option>}
                    {control.options.map((option) => (
                        <option key={option} value={option}>
                            {option}
                        </option>
                    ))}
                </select>
            )}
            {control.kind === 'switch' && (
                <div>
                    <Switch
                        checked={value === control.on}
                        disabled={!editable}
                        onChange={(checked) => change(checked ? control.on : control.off)}
                        aria-labelledby={labelId}
                    />
                </div>
            )}

            {error !== null && (
                <p role='alert' className='font-body text-body-sm text-light-error dark:text-dark-primary-text'>
                    {error}
                </p>
            )}
            {variable.description !== '' && <p className={NOTE}>{variable.description}</p>}
        </div>
    );
}

/**
 * `server.startup.variables`: the egg's startup variables as Stitch field tiles, one control per
 * variable (text with debounced save, select, or switch) and read-only badges on values the egg
 * or the account cannot change. An empty egg shows an empty state instead.
 */
export default function StartupVariables({ model, className }: ViewProps<'server.startup.variables'>) {
    const { t } = useT('startup');
    const headingId = useId();

    return (
        <section aria-labelledby={headingId} className={cn(CARD, className)}>
            <div className='flex flex-col gap-xs'>
                <h2
                    id={headingId}
                    className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                >
                    {t('variables_title')}
                </h2>
                {!model.canEdit && <p className={NOTE}>{t('variables_read_only')}</p>}
            </div>

            {model.variables.length === 0 ? (
                <div className='flex flex-col items-center justify-center gap-sm rounded-sm border border-dashed border-light-outline px-lg py-xl text-center dark:border-dark-outline'>
                    <span className='flex h-11 w-11 items-center justify-center rounded bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text'>
                        <Icon name='tune' className='text-headline-md' />
                    </span>
                    <h3 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('variables_empty_title')}
                    </h3>
                    <p className={cn(NOTE, 'max-w-md')}>{t('variables_empty_description')}</p>
                </div>
            ) : (
                <div className='grid grid-cols-1 gap-md md:grid-cols-2'>
                    {model.variables.map((variable) => (
                        <VariableField key={variable.key} model={model} variable={variable} />
                    ))}
                </div>
            )}
        </section>
    );
}
