import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, queryClient, type SdkServer as Server } from '@pterodactyl/sdk';
import { createTestServer, renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import { BillingCard } from './BillingCard';
import { ServerSidebarFooter } from './ServerSidebarFooter';

const UUID = 'a1b2c3d4-0000-4000-8000-000000000001';
const SUMMARY = {
    enabled: true,
    configured: true,
    serviceId: 42,
    productName: 'Game Server S',
    planName: 'Monthly plan',
    status: 'Active',
    amount: '9.99',
    billingCycle: 'Monthly',
    billingEmail: 'owner@example.test',
    nextDueDate: '2027-01-18',
    renewsAt: '2027-01-18',
    viewUrl: 'https://billing.example.test/service/42',
};

const request = vi.spyOn(http, 'request');
let rendered: RenderedView | undefined;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 8, 12) });
    queryClient.clear();
    setProviderConfig({ billing_enabled: true, billing_url: 'https://billing.example.test' });
    request.mockReset().mockResolvedValue({ data: SUMMARY });
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    queryClient.clear();
    setProviderConfig({});
    vi.useRealTimers();
});

function mount(server: Server | undefined = createTestServer({ uuid: UUID, owner: true })): RenderedView {
    rendered = renderWithTheme(<BillingCard server={server} />);

    return rendered;
}

const card = () => screen.findByRole('region', { name: 'Billing' });
const failure = (status: number) => Object.assign(new Error('Billing is down'), { response: { status, data: {} } });

/** The dialog's rows as [term, value]. */
function rows(dialog: HTMLElement): (string | null | undefined)[][] {
    return within(dialog)
        .getAllByRole('term')
        .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
}

describe('who sees the billing card', () => {
    test.each([
        ['billing is off', { billing_enabled: false }, createTestServer({ uuid: UUID, owner: true })],
        ['billing has no address', { billing_url: '' }, createTestServer({ uuid: UUID, owner: true })],
        ['the visitor does not own the server', {}, createTestServer({ uuid: UUID, owner: false })],
        ['the server is unknown', {}, createTestServer({ uuid: '', owner: true })],
    ])('nobody when %s, and nothing is requested', (_case, config, server) => {
        setProviderConfig({ billing_enabled: true, billing_url: 'https://billing.example.test', ...config });

        expect(mount(server).container.textContent).toBe('');
        expect(request).not.toHaveBeenCalled();
    });

    test('nothing is drawn outside a server', () => {
        rendered = renderWithTheme(<BillingCard server={undefined} />);

        expect(rendered.container.textContent).toBe('');
        expect(request).not.toHaveBeenCalled();
    });

    test('a refusal (403) hides the card', async () => {
        request.mockRejectedValue(failure(403));
        const { container } = mount();

        await waitFor(() => expect(container.textContent).toBe(''));
        expect(request).toHaveBeenCalledOnce();
    });

    test.each([{ enabled: false }, { enabled: true, configured: false }])('%o hides the card', async (summary) => {
        request.mockResolvedValue({ data: summary });
        const { container } = mount();

        await waitFor(() => expect(container.textContent).toBe(''));
    });
});

describe('the plan', () => {
    test('asks for the billing of this server and says it is loading meanwhile', async () => {
        mount();

        expect((await card()).getAttribute('aria-busy')).toBe('true');
        expect(screen.getByText('Loading billing details')).not.toBeNull();
        await screen.findByText('Active');
        expect(request).toHaveBeenCalledExactlyOnceWith({
            method: 'get',
            url: `/api/client/servers/${UUID}/extensions/plasma-theme/billing`,
            data: undefined,
        });
    });

    test('shows its name, status and how much of the period has passed', async () => {
        mount();
        await screen.findByText('Active');

        const link = screen.getByRole('link', { name: 'Game Server S' });
        expect(link.getAttribute('href')).toBe('https://billing.example.test/service/42');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        // 21 of the 31 days between 18 December and 18 January.
        expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('68');
        expect(screen.getByText('10 days left')).not.toBeNull();
        expect(screen.getByRole('progressbar').parentElement?.hasAttribute('data-plasma-overdue')).toBe(false);
    });

    test('marks an overdue plan', async () => {
        request.mockResolvedValue({ data: { ...SUMMARY, renewsAt: '2027-01-06' } });
        mount();

        expect(await screen.findByText('2 days overdue')).not.toBeNull();
        expect(screen.getByRole('progressbar').parentElement?.getAttribute('data-plasma-overdue')).toBe('true');
    });

    test('an unsafe or missing address leaves the name as plain text', async () => {
        request.mockResolvedValue({ data: { ...SUMMARY, viewUrl: 'javascript:alert(1)' } });
        mount();
        await screen.findByText('Active');

        expect(screen.getByText('Game Server S')).not.toBeNull();
        expect(screen.queryByRole('link')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Show billing details' }));
        expect(within(await screen.findByRole('dialog')).queryByRole('link')).toBeNull();
    });

    test('a failure explains itself and can be retried', async () => {
        request.mockRejectedValueOnce(failure(502));
        mount();

        expect(await screen.findByText('Billing unavailable')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByRole('link', { name: 'Game Server S' })).not.toBeNull();
        expect(screen.queryByText('Billing unavailable')).toBeNull();
    });
});

describe('the billing details', () => {
    async function openDetails(): Promise<HTMLElement> {
        mount();
        fireEvent.click(await screen.findByRole('button', { name: 'Show billing details' }));

        return screen.findByRole('dialog', { name: 'Billing' });
    }

    const longDate = (day: number) =>
        new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(
            new Date(2027, 0, day)
        );

    test('lists the whole summary and links to the billing area', async () => {
        const dialog = await openDetails();

        expect(rows(dialog)).toEqual([
            ['Amount', '9.99'],
            ['Billing cycle', 'Monthly'],
            ['Renews', longDate(18)],
            ['Billing email', 'owner@example.test'],
        ]);
        expect(within(dialog).getByText('Monthly plan')).not.toBeNull();
        expect(within(dialog).getByText('Service ID: 42')).not.toBeNull();
        expect(within(dialog).getByRole('link', { name: 'View billing' }).getAttribute('href')).toBe(
            'https://billing.example.test/service/42'
        );

        fireEvent.keyDown(dialog, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('names what the platform did not send, and falls back to the due date', async () => {
        request.mockResolvedValue({ data: { enabled: true, nextDueDate: '2027-01-20' } });
        const dialog = await openDetails();

        expect(rows(dialog)).toEqual([
            ['Amount', 'Not available'],
            ['Billing cycle', 'Not available'],
            ['Renews', longDate(20)],
            ['Billing email', 'Not available'],
        ]);
        expect(within(dialog).getByText('Billing service')).not.toBeNull();
        expect(within(dialog).getByText('No plan details')).not.toBeNull();
        expect(within(dialog).getByText('Unknown')).not.toBeNull();
        expect(within(dialog).getByText('Service ID: Not linked')).not.toBeNull();
        expect(screen.queryByRole('progressbar', { hidden: true })).toBeNull();
    });

    test('a service without a product is named after its plan', async () => {
        request.mockResolvedValue({ data: { ...SUMMARY, productName: null } });
        mount();

        expect(await screen.findByRole('link', { name: 'Monthly plan' })).not.toBeNull();
    });
});

test('the server sidebar extras carry the billing card of that server', async () => {
    rendered = renderWithTheme(<ServerSidebarFooter data={createTestServer({ uuid: UUID, owner: true })} />);

    expect(await screen.findByRole('link', { name: 'Game Server S' })).not.toBeNull();
});
