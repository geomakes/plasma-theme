import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import { QuickActions } from './QuickActions';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const EVERY_LINK = {
    support_link: 'https://support.example.test',
    show_email_navbar: true,
    billing_enabled: true,
    billing_url: 'https://billing.example.test',
    discord_invite_link: 'https://discord.example.test',
    show_discord_navbar: true,
};

let rendered: RenderedView | undefined;

beforeEach(() => setProviderConfig({}));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    setProviderConfig({});
    Reflect.deleteProperty(window, 'SiteConfiguration');
});

function mount(canCreateServers: boolean): RenderedView {
    rendered = renderWithTheme(<QuickActions canCreateServers={canCreateServers} />);

    return rendered;
}

function setOrder(order: string): void {
    Reflect.set(window, 'SiteConfiguration', { theme: { settings: { quick_actions_order: order } } });
}

/** The first word of each card, in the order they are drawn. */
function cards(): (string | undefined)[] {
    return within(screen.getByRole('region', { name: 'Quick actions' }))
        .getAllByRole('link')
        .map((link) => /Support|Billing|Deploy|Community/.exec(link.textContent ?? '')?.[0]);
}

describe('QuickActions', () => {
    test('a visitor without any configured link sees no strip at all', () => {
        mount(false);

        expect(screen.queryByRole('region', { name: 'Quick actions' })).toBeNull();
        expect(screen.queryByRole('link')).toBeNull();
    });

    test('a visitor only sees the cards that lead somewhere', () => {
        setProviderConfig({ ...EVERY_LINK, billing_enabled: false });
        mount(false);

        expect(cards()).toEqual(['Support', 'Community']);
    });

    test('an administrator sees the missing ones as "Not set up yet", leading to the Theme Editor', () => {
        mount(true);

        expect(cards()).toEqual(['Support', 'Billing', 'Deploy', 'Community']);
        const pending = screen.getAllByRole('link', { name: /Not set up yet/ });
        expect(pending.map((link) => link.getAttribute('href'))).toEqual(Array(3).fill('/panel/plasma'));
        expect(pending.every((link) => !link.hasAttribute('target'))).toBe(true);
    });

    test('a link the administrator switched off on purpose is not reported as missing', () => {
        setProviderConfig({
            ...EVERY_LINK,
            show_email_navbar: false,
            billing_enabled: false,
            show_discord_navbar: false,
        });
        mount(true);

        expect(cards()).toEqual(['Deploy']);
    });

    test.each([
        ['community, deploy ,support,billing', ['Community', 'Deploy', 'Support', 'Billing']],
        ['deploy', ['Deploy', 'Support', 'Billing', 'Community']],
        ['unknown,billing', ['Billing', 'Support', 'Deploy', 'Community']],
        [' , ', ['Support', 'Billing', 'Deploy', 'Community']],
    ])('quick_actions_order "%s" puts the listed cards first and keeps the rest in order', (order, expected) => {
        setProviderConfig(EVERY_LINK);
        setOrder(order);
        mount(true);

        expect(cards()).toEqual(expected);
    });

    test.each([
        [{}, true, 'lg:grid-cols-4'],
        [EVERY_LINK, false, 'lg:grid-cols-3'],
        [{ ...EVERY_LINK, billing_enabled: false }, false, 'lg:grid-cols-2'],
    ])('the cards share one desktop row (%#)', (config, canCreateServers, columns) => {
        setProviderConfig(config);
        mount(canCreateServers);

        expect(screen.getByRole('region', { name: 'Quick actions' }).className).toContain(columns);
    });

    test('a single card takes the whole width', () => {
        setProviderConfig({ support_link: 'https://support.example.test' });
        mount(false);

        expect(cards()).toEqual(['Support']);
        expect(screen.getByRole('region', { name: 'Quick actions' }).className).not.toContain('sm:grid-cols-2');
    });
});
