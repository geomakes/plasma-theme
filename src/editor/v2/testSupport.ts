import { fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { DEFAULT_THEME_FORM, PROVIDER_DEFAULTS, type ProviderForm, type ThemeForm } from '../editorModel';
import { emptySecretForm, secretConfiguredFromSettings } from '../editorState';
import type { SectionProps } from './types';

/*
 * Test-only props of a Theme Editor section: the manifest defaults with spies as callbacks, plus the
 * three gestures every settings card needs (type or drag a value, flip a switch, pick a choice).
 */

interface SectionOverrides extends Partial<Omit<SectionProps, 'provider' | 'theme'>> {
    readonly provider?: Partial<ProviderForm>;
    readonly theme?: Partial<ThemeForm>;
}

export function sectionProps({ provider, theme, ...overrides }: SectionOverrides = {}): SectionProps {
    return {
        provider: { ...PROVIDER_DEFAULTS, ...provider },
        theme: { ...DEFAULT_THEME_FORM, ...theme },
        secrets: emptySecretForm(),
        secretConfigured: secretConfiguredFromSettings([]),
        onProvider: vi.fn(),
        onSecret: vi.fn(),
        onTheme: vi.fn(),
        onImage: vi.fn(async () => undefined),
        search: '',
        tab: '',
        onTab: vi.fn(),
        onPreview: vi.fn(),
        ...overrides,
    };
}

/** Every theme setting without a value, as a panel that never stored one may deliver it. */
export const EMPTY_THEME = Object.fromEntries(Object.keys(DEFAULT_THEME_FORM).map((key) => [key, null])) as ThemeForm;

export function fieldValue(label: string): string {
    return screen.getByLabelText<HTMLInputElement>(label).value;
}

export function enter(label: string, value: string): void {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

export function flip(label: string): void {
    fireEvent.click(screen.getByRole('switch', { name: label }));
}

export function isOn(label: string): boolean {
    return screen.getByRole('switch', { name: label }).getAttribute('aria-checked') === 'true';
}

export function optionValues(label: string): string[] {
    return [...screen.getByLabelText<HTMLSelectElement>(label).options].map((option) => option.value);
}

/** Runs `action` and returns the promise rejections nobody handled. */
export async function unhandledRejectionsOf(action: () => void): Promise<unknown[]> {
    const reasons: unknown[] = [];
    const collect = (reason: unknown) => reasons.push(reason);
    process.on('unhandledRejection', collect);
    try {
        action();
        await new Promise((resolve) => setTimeout(resolve, 20));
    } finally {
        process.off('unhandledRejection', collect);
    }

    return reasons;
}
