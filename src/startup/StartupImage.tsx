import { useId } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon } from '../icons';
import { cn } from '../ui/cn';

const CARD =
    'flex h-full flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';
const FIELD =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-md text-light-on-surface transition-colors duration-state-change ease-state-change focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:focus:ring-dark-primary';
const LABEL =
    'font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant';
const NOTE = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';

/**
 * `server.startup.image`: the server's Docker image. A selectable list (the egg offers several and
 * the user may switch, no custom image) renders a select; a custom administrator image, a
 * permission without the docker-image grant, or a single offered image render it read-only with
 * the reason. A switch reports pending while the panel saves it.
 */
export default function StartupImage({ model, className }: ViewProps<'server.startup.image'>) {
    const { t } = useT('startup');
    const headingId = useId();
    const selectId = useId();
    const readOnlyId = useId();
    const settings = usePlasmaSettings();
    const selectable =
        model.allowed && !model.custom && model.images.length > 1 && settings.allow_docker_image !== false;

    return (
        <section aria-labelledby={headingId} className={cn(CARD, className)}>
            <div className='flex items-center gap-sm'>
                <Icon name='deployed_code' className='text-title-md text-light-secondary dark:text-dark-secondary' />
                <h2
                    id={headingId}
                    className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                >
                    {t('image_title')}
                </h2>
            </div>

            {selectable ? (
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={selectId} className={LABEL}>
                        {t('image_environment')}
                    </label>
                    <div className='relative'>
                        <select
                            id={selectId}
                            value={model.image}
                            disabled={model.pending}
                            aria-busy={model.pending || undefined}
                            onChange={(event) => void model.select(event.currentTarget.value).catch(() => undefined)}
                            className={cn(FIELD, 'appearance-none pr-2xl')}
                        >
                            {model.images.map(({ label, value }) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                        <Icon
                            name='expand_more'
                            className='pointer-events-none absolute right-md top-1/2 -translate-y-1/2 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        />
                    </div>
                </div>
            ) : (
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={readOnlyId} className={LABEL}>
                        {t('image_environment')}
                    </label>
                    <input
                        id={readOnlyId}
                        type='text'
                        readOnly
                        value={model.image}
                        className={cn(FIELD, 'font-mono text-mono-sm')}
                    />
                    {model.custom && <p className={NOTE}>{t('image_custom')}</p>}
                    {!model.custom && !model.allowed && model.images.length > 1 && (
                        <p className={NOTE}>{t('image_no_permission')}</p>
                    )}
                </div>
            )}

            {model.pending && (
                <p
                    role='status'
                    className='flex items-center gap-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                >
                    <span className='plasma-startup-spinner' aria-hidden='true' />
                    {t('image_switching')}
                </p>
            )}

            <div className='rounded-sm border border-light-secondary/25 bg-light-secondary/10 p-md font-body text-body-sm text-light-on-surface-variant dark:border-dark-secondary/25 dark:bg-dark-secondary/10 dark:text-dark-on-surface-variant'>
                {t('image_restart_note')}
            </div>
        </section>
    );
}
