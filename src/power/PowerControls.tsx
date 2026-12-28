import { useState } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { usePlasmaSettings } from '../core/themeSettings';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { usePowerPresentation, usePowerSlots, type PowerPresentation } from './powerPresentation';
import { cn } from '../ui/cn';
import { Slot } from '../core/panelHost';

type PowerKey = 'start' | 'restart' | 'stop' | 'kill';

interface PowerButton {
    readonly key: PowerKey;
    readonly label: string;
    readonly icon: SymbolName;
    readonly disabled: boolean;
    readonly onClick: () => void;
}

const FOCUS =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary';
const BUTTON_BASE =
    'inline-flex items-center justify-center gap-xs whitespace-nowrap font-label text-label-md leading-none transition-colors duration-state-change ease-state-change disabled:cursor-not-allowed disabled:opacity-40';

const ICON_TONE: Record<PowerKey, string> = {
    start: 'text-light-success hover:bg-light-success/15 dark:text-dark-success dark:hover:bg-dark-success/15',
    restart:
        'text-light-secondary hover:bg-light-secondary/15 dark:text-dark-secondary dark:hover:bg-dark-secondary/15',
    stop: 'text-light-primary hover:bg-light-primary/15 dark:text-dark-primary-text dark:hover:bg-dark-primary/15',
    kill: 'text-light-error hover:bg-light-error/15 dark:text-dark-error dark:hover:bg-dark-error/15',
};

const OUTLINE_TONE: Record<PowerKey, string> = {
    start: 'border-light-outline bg-light-surface-container text-light-on-surface hover:opacity-90 dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface',
    restart:
        'border-light-outline bg-light-surface-container text-light-on-surface hover:opacity-90 dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface',
    stop: 'border-light-outline bg-light-surface-container text-light-on-surface hover:opacity-90 dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface',
    kill: 'border-transparent bg-light-error text-light-on-error hover:opacity-90 dark:bg-dark-error dark:text-dark-on-error',
};

const HEADER_ICON_TONE: Record<PowerKey, string> = {
    start: 'text-light-success dark:text-dark-success',
    restart: 'text-light-secondary dark:text-dark-secondary',
    stop: 'text-light-warning dark:text-dark-warning',
    kill: '',
};

function buttonClass(key: PowerKey, presentation: PowerPresentation, showLabels: boolean): string {
    if (presentation === 'dashboard') {
        if (key === 'start') {
            return cn(
                BUTTON_BASE,
                FOCUS,
                'h-9 rounded-sm border border-light-success/40 bg-light-success/15 px-md text-light-success hover:bg-light-success/25 dark:border-dark-success/40 dark:bg-dark-success/15 dark:text-dark-success dark:hover:bg-dark-success/25'
            );
        }
        if (key === 'restart') {
            return cn(
                BUTTON_BASE,
                FOCUS,
                'h-9 rounded-sm border border-light-secondary/40 bg-light-secondary/15 px-md text-light-secondary hover:bg-light-secondary/25 dark:border-dark-secondary/40 dark:bg-dark-secondary/15 dark:text-dark-secondary dark:hover:bg-dark-secondary/25'
            );
        }
        if (key === 'stop') {
            return cn(
                BUTTON_BASE,
                FOCUS,
                'h-9 rounded-sm border border-light-primary/50 bg-light-primary/20 px-md text-light-primary hover:bg-light-primary/30 dark:border-dark-primary/50 dark:bg-dark-primary/20 dark:text-dark-primary-text dark:hover:bg-dark-primary/30'
            );
        }

        return cn(
            BUTTON_BASE,
            FOCUS,
            'h-9 rounded-sm border border-transparent bg-light-error px-md text-light-on-error hover:opacity-90 dark:bg-dark-error dark:text-dark-on-error'
        );
    }

    if (presentation === 'console' || showLabels) {
        return cn(
            BUTTON_BASE,
            FOCUS,
            'h-9 rounded-sm border px-md transition-transform active:scale-[0.97]',
            OUTLINE_TONE[key]
        );
    }

    return cn(
        BUTTON_BASE,
        FOCUS,
        'h-8 w-8 rounded-sm transition-colors hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high',
        ICON_TONE[key]
    );
}

function iconClass(key: PowerKey, presentation: PowerPresentation, showLabels: boolean): string {
    if (presentation === 'dashboard' || (presentation === 'auto' && !showLabels)) return 'text-title-md';
    if (presentation === 'console' || showLabels) return cn('text-title-md', HEADER_ICON_TONE[key]);

    return 'text-title-md';
}

/**
 * `server.power`: only the engine's power model is restyled. Buttons follow `permissions` and
 * `enabled`; a stopping server turns Stop into Kill and asks for confirmation first. The
 * `server.console.power.before/after` slots are rendered by the shell's single power host, even
 * without permissions; the dashboard and console page headers draw only the labelled buttons so
 * an extension action never repeats. The presentation context gives those headers their Stitch
 * button treatment; the shell's status card keeps the configured `power_dock` layout.
 */
export default function PowerControls({ model, className }: ViewProps<'server.power'>) {
    const mode = usePlasmaSettings().power_dock;
    const presentation = usePowerPresentation();
    const renderSlots = usePowerSlots();
    const { t } = useT('console');
    const [confirmKill, setConfirmKill] = useState(false);
    const { permissions, enabled, actions } = model;
    const buttons: PowerButton[] = [];

    if (permissions.start) {
        buttons.push({
            key: 'start',
            label: t('power_start'),
            icon: 'play_arrow',
            disabled: !enabled.start,
            onClick: actions.start,
        });
    }
    if (permissions.restart) {
        buttons.push({
            key: 'restart',
            label: t('power_restart'),
            icon: 'restart_alt',
            disabled: !enabled.restart,
            onClick: actions.restart,
        });
    }
    if (permissions.stop) {
        if (model.killable) {
            buttons.push({
                key: 'kill',
                label: t('power_kill'),
                icon: 'power_settings_new',
                disabled: !enabled.kill,
                onClick: () => setConfirmKill(true),
            });
        } else {
            buttons.push({
                key: 'stop',
                label: t('power_stop'),
                icon: 'stop',
                disabled: !enabled.stop,
                onClick: actions.stop,
            });
        }
    }

    const headerPresentation = presentation !== 'auto';
    const showLabels = headerPresentation || mode === 'dock_labels' || mode === 'topbar';

    return (
        <div
            className={cn('plasma-power flex min-w-0 items-center gap-xs', className)}
            data-plasma-power-mode={mode}
            data-plasma-power-layout={showLabels ? 'labels' : 'icons'}
            data-plasma-power-presentation={presentation}
        >
            {renderSlots && <Slot name='server.console.power.before' data={model.server} />}
            {buttons.length > 0 && (
                <div
                    className='plasma-power-group inline-flex flex-wrap items-center gap-xs'
                    role='group'
                    aria-label={t('power_group', { name: model.server.attributes.name })}
                >
                    {buttons.map((button) => (
                        <button
                            key={button.key}
                            type='button'
                            className={buttonClass(button.key, presentation, showLabels)}
                            data-plasma-variant={button.key}
                            aria-label={button.label}
                            title={button.label}
                            disabled={button.disabled}
                            onClick={button.onClick}
                        >
                            <Icon name={button.icon} className={iconClass(button.key, presentation, showLabels)} />
                            {showLabels && <span className='plasma-power-label'>{button.label}</span>}
                        </button>
                    ))}
                </div>
            )}
            {renderSlots && <Slot name='server.console.power.after' data={model.server} />}
            <ConfirmDialog
                open={confirmKill}
                onClose={() => setConfirmKill(false)}
                title={t('power_force_stop_title', { name: model.server.attributes.name })}
                description={t('power_force_stop_description')}
                confirmLabel={t('power_force_stop_confirm')}
                cancelLabel={t('cancel')}
                tone='danger'
                onConfirm={() => {
                    setConfirmKill(false);
                    actions.kill();
                }}
            />
        </div>
    );
}
