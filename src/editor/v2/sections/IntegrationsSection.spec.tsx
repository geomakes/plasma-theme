import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { PLAYER_COUNT_OPTIONS } from '../../editorModel';
import { emptySecretForm, secretConfiguredFromSettings } from '../../editorState';
import { EMPTY_THEME, enter, fieldValue, flip, isOn, sectionProps } from '../testSupport';
import IntegrationsSection from './IntegrationsSection';

// The OAuth panel has its own spec; here it only shows that its tab opens it.
vi.mock('./oauth/OAuthPanel', () => ({ default: () => <div>OAuth providers</div> }));

const URL_HINT = /The Billing URL is empty/;

afterEach(() => cleanup());

describe('Integrations: OAuth & Auth', () => {
    test('opens the OAuth panel and nothing of the other tabs', () => {
        render(<IntegrationsSection {...sectionProps({ tab: 'oauth' })} />);

        expect(screen.getByText('OAuth providers')).not.toBeNull();
        expect(screen.queryByText('Billing Integration')).toBeNull();
        expect(screen.queryByText('Search Engine Indexing')).toBeNull();
    });
});

describe('Integrations: Billing & Bot', () => {
    test('edits the billing platform, its switch and its URL', () => {
        const props = sectionProps({ tab: 'billing' });
        render(<IntegrationsSection {...props} />);

        flip('Enable billing');
        expect(props.onProvider).toHaveBeenLastCalledWith('billing_enabled', true);
        expect(screen.getByRole('tab', { name: 'WHMCS' }).getAttribute('aria-selected')).toBe('true');
        fireEvent.click(screen.getByRole('tab', { name: 'Paymenter' }));
        expect(props.onProvider).toHaveBeenLastCalledWith('billing_platform', 'paymenter');
        enter('Billing URL', 'https://pay.example.com');
        expect(props.onProvider).toHaveBeenLastCalledWith('billing_url', 'https://pay.example.com');
    });

    test('warns only when billing is on without a URL', () => {
        const billing = (billing_enabled: boolean, billing_url: string) => (
            <IntegrationsSection {...sectionProps({ tab: 'billing', provider: { billing_enabled, billing_url } })} />
        );
        const { rerender } = render(billing(true, '   '));
        expect(screen.getByRole('status').textContent).toMatch(URL_HINT);

        rerender(billing(true, 'https://pay.example.com'));
        expect(screen.queryByText(URL_HINT)).toBeNull();
        rerender(billing(false, ''));
        expect(screen.queryByText(URL_HINT)).toBeNull();
    });

    test('each billing secret is a labelled password field that says whether one is stored', () => {
        const props = sectionProps({
            tab: 'billing',
            secrets: { ...emptySecretForm(), billing_api_key: 'typed' },
            secretConfigured: { ...secretConfiguredFromSettings([]), billing_api_identifier: true },
        });
        render(<IntegrationsSection {...props} />);

        const key = screen.getByLabelText<HTMLInputElement>('API key');
        expect(key.type).toBe('password');
        expect(key.value).toBe('typed');
        expect(key.placeholder).toBe('Not set');
        expect(screen.getByLabelText<HTMLInputElement>(/^API identifier/).placeholder).toContain('stored');
        expect(screen.getAllByText('Set')).toHaveLength(1);

        enter('API key', 'k');
        expect(props.onSecret).toHaveBeenLastCalledWith('billing_api_key', 'k');
        fireEvent.change(screen.getByLabelText(/^API identifier/), { target: { value: 'i' } });
        expect(props.onSecret).toHaveBeenLastCalledWith('billing_api_identifier', 'i');
        enter('API secret', 's');
        expect(props.onSecret).toHaveBeenLastCalledWith('billing_api_secret', 's');
    });

    test('edits the RAM upgrade alert', () => {
        const props = sectionProps({ tab: 'billing' });
        render(<IntegrationsSection {...props} />);

        flip('Enable RAM upgrade alert');
        expect(props.onProvider).toHaveBeenLastCalledWith('ram_upgrade_enabled', true);
        expect(screen.getByText('85%')).not.toBeNull();
        enter('Threshold', '90');
        expect(props.onProvider).toHaveBeenLastCalledWith('ram_upgrade_threshold', '90');
        enter('Alert title', 'Low memory');
        expect(props.onProvider).toHaveBeenLastCalledWith('ram_upgrade_title', 'Low memory');
        enter('Alert text', 'Upgrade now');
        expect(props.onProvider).toHaveBeenLastCalledWith('ram_upgrade_text', 'Upgrade now');
        enter('Fallback link', '/plans');
        expect(props.onProvider).toHaveBeenLastCalledWith('ram_upgrade_link', '/plans');
    });

    test('the player count offers exactly the placements the panel accepts, with the stored one selected', () => {
        const props = sectionProps({ tab: 'billing' });
        render(<IntegrationsSection {...props} />);

        flip('Show player count');
        expect(props.onProvider).toHaveBeenLastCalledWith('player_count_enabled', true);

        const placements = [
            ...screen.getByRole('tablist', { name: 'Player count placement' }).querySelectorAll('button'),
        ];
        expect(placements.map((option) => option.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
        const sent = placements.map((option) => {
            fireEvent.click(option);

            return vi.mocked(props.onProvider).mock.lastCall;
        });
        expect(sent).toEqual(PLAYER_COUNT_OPTIONS.map(({ value }) => ['player_count_placement', value]));
    });
});

describe('Integrations: SEO & Meta', () => {
    test('edits indexing, title and description', () => {
        const props = sectionProps({ tab: 'seo', theme: { seo_meta_title: 'Old title' } });
        render(<IntegrationsSection {...props} />);

        expect(isOn('Allow crawlers to index public pages')).toBe(true);
        flip('Allow crawlers to index public pages');
        expect(props.onTheme).toHaveBeenLastCalledWith({ seo_indexing: false });
        expect(fieldValue('Meta Title')).toBe('Old title');
        enter('Meta Title', 'Hosting');
        expect(props.onTheme).toHaveBeenLastCalledWith({ seo_meta_title: 'Hosting' });
        enter('Meta Description', 'Fast servers');
        expect(props.onTheme).toHaveBeenLastCalledWith({ seo_meta_description: 'Fast servers' });
    });

    test('missing metadata shows empty fields', () => {
        render(<IntegrationsSection {...sectionProps({ tab: 'seo', theme: EMPTY_THEME })} />);

        expect(fieldValue('Meta Title')).toBe('');
        expect(fieldValue('Meta Description')).toBe('');
    });
});
