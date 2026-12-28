import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_THEME_FORM, PROVIDER_DEFAULTS } from '../../../editorModel';
import {
    createAnnouncement,
    deleteAnnouncement,
    fetchAnnouncementTargets,
    fetchAnnouncements,
    updateAnnouncement,
    type AnnouncementData,
} from '../../../editorApi';
import type { SectionProps } from '../../types';
import AnnouncementsSection from '../AnnouncementsSection';
import { getAnnouncementDraft, setAnnouncementDraft } from './announcementPreviewStore';

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('../../../editorApi', () => ({
    fetchAnnouncements: vi.fn(),
    fetchAnnouncementTargets: vi.fn(),
    createAnnouncement: vi.fn(),
    updateAnnouncement: vi.fn(),
    deleteAnnouncement: vi.fn(),
}));

function announcement(overrides: Partial<AnnouncementData> = {}): AnnouncementData {
    return {
        id: 1,
        enabled: true,
        variation: 'split',
        placement: 'topbar',
        type: 'warning',
        icon: 'bullhorn',
        title: 'test',
        text: 'test announcement',
        button_label: null,
        button_link: null,
        egg_ids: null,
        node_ids: null,
        is_permanent: true,
        expires_at: null,
        order: 0,
        ...overrides,
    };
}

const WARNING_TOP = announcement({ id: 1, order: 0 });
const INFO_CONTENT = announcement({
    id: 2,
    order: 1,
    title: 'EU-West-1 Maintenance',
    text: 'NVMe firmware upgrade on Sunday 03:00 UTC.',
    type: 'info',
    placement: 'above-content',
    icon: 'info',
});

const TARGETS = {
    nodes: [{ id: 1, name: 'EU-West-1', fqdn: 'node1.plasma.local' }],
    eggs: [{ id: 1, name: 'Paper', tags: ['minecraft'] }],
};

function sectionProps(search = ''): SectionProps {
    return {
        provider: { ...PROVIDER_DEFAULTS },
        theme: { ...DEFAULT_THEME_FORM },
        secrets: { billing_api_key: '', billing_api_identifier: '', billing_api_secret: '', captcha_secret_key: '' },
        secretConfigured: {
            billing_api_key: false,
            billing_api_identifier: false,
            billing_api_secret: false,
            captcha_secret_key: false,
        },
        onProvider: vi.fn(),
        onSecret: vi.fn(),
        onTheme: vi.fn(),
        onImage: vi.fn(async () => undefined),
        search,
        tab: '',
        onTab: vi.fn(),
        onPreview: vi.fn(),
    };
}

function renderAnnouncements(search = '') {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return render(
        <QueryClientProvider client={client}>
            <AnnouncementsSection {...sectionProps(search)} />
        </QueryClientProvider>
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    setAnnouncementDraft(null);
    vi.mocked(fetchAnnouncements).mockResolvedValue([WARNING_TOP, INFO_CONTENT]);
    vi.mocked(fetchAnnouncementTargets).mockResolvedValue(TARGETS);
    vi.mocked(createAnnouncement).mockResolvedValue(WARNING_TOP);
    vi.mocked(updateAnnouncement).mockResolvedValue({ ...WARNING_TOP, enabled: false });
    vi.mocked(deleteAnnouncement).mockResolvedValue(undefined);
});

afterEach(() => cleanup());

describe('the Announcements screen', () => {
    test('renders the Stitch list: state, type, placement, meta and row actions', async () => {
        renderAnnouncements();

        await waitFor(() => expect(screen.getByText('test announcement')).not.toBeNull());
        expect(screen.getByRole('heading', { name: 'Announcements' })).not.toBeNull();
        expect(
            screen.getByText(
                'Notices shown above server content or in the top bar. Changes are saved as you add, edit or remove them.'
            )
        ).not.toBeNull();
        expect(screen.getByRole('button', { name: 'New announcement' })).not.toBeNull();

        expect(screen.getAllByText('Enabled')).toHaveLength(2);
        expect(screen.getByText('Warning')).not.toBeNull();
        expect(screen.getAllByText('Border · Every node and egg · Permanent')).toHaveLength(2);

        expect(screen.getByRole('button', { name: 'Disable test' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Edit test' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Delete test' })).not.toBeNull();
    });

    test('filters by the shell search term', async () => {
        renderAnnouncements('maintenance');

        await waitFor(() => expect(screen.getByText('EU-West-1 Maintenance')).not.toBeNull());
        expect(screen.queryByText('test announcement')).toBeNull();
    });

    test('disables an announcement through the toggle and refreshes', async () => {
        renderAnnouncements();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Disable test' })).not.toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Disable test' }));

        await waitFor(() => expect(updateAnnouncement).toHaveBeenCalledWith(1, { enabled: false }));
        expect(toast.success).toHaveBeenCalledWith('Announcement disabled.');
    });

    test('asks for confirmation before deleting', async () => {
        renderAnnouncements();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Delete test' })).not.toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Delete test' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete announcement' }));

        await waitFor(() => expect(deleteAnnouncement).toHaveBeenCalledWith(1));
    });

    test('opens the New announcement modal and validates an empty form', async () => {
        renderAnnouncements();
        await waitFor(() => expect(screen.getByRole('button', { name: 'New announcement' })).not.toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'New announcement' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByLabelText('Type')).not.toBeNull();
        expect(within(dialog).queryByLabelText('Placement')).toBeNull();
        expect(within(dialog).getByLabelText('Style')).not.toBeNull();
        expect(within(dialog).getByLabelText('Title')).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Create announcement' }));
        expect(await within(dialog).findByText('Enter a title or an announcement message.')).not.toBeNull();
        expect(createAnnouncement).not.toHaveBeenCalled();
    });

    test('creates an announcement from the dialog', async () => {
        renderAnnouncements();
        await waitFor(() => expect(screen.getByRole('button', { name: 'New announcement' })).not.toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'New announcement' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Maintenance window' } });
        fireEvent.change(within(dialog).getByLabelText('Message'), { target: { value: 'Sunday 03:00 UTC' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Create announcement' }));

        await waitFor(() =>
            expect(createAnnouncement).toHaveBeenCalledWith(
                expect.objectContaining({
                    enabled: true,
                    variation: 'split',
                    placement: 'above-content',
                    type: 'info',
                    icon: 'bullhorn',
                    title: 'Maintenance window',
                    text: 'Sunday 03:00 UTC',
                    is_permanent: true,
                    expires_at: null,
                })
            )
        );
    });

    test('shows loading, then a list error that a retry recovers from', async () => {
        vi.mocked(fetchAnnouncements).mockRejectedValueOnce(new Error('Backend unavailable'));
        renderAnnouncements();

        expect(screen.getByRole('status', { name: 'Loading announcements' })).not.toBeNull();
        expect((await screen.findByRole('alert')).textContent).toContain('Backend unavailable');

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByText('test announcement')).not.toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    test('an empty list offers to write the first one; a search without matches says so', async () => {
        vi.mocked(fetchAnnouncements).mockResolvedValueOnce([]);
        renderAnnouncements();
        expect(await screen.findByText('No announcements yet')).not.toBeNull();
        fireEvent.click(screen.getAllByRole('button', { name: 'New announcement' }).at(-1)!);
        expect(await screen.findByRole('dialog', { name: 'New announcement' })).not.toBeNull();
        cleanup();

        renderAnnouncements('  no-such  ');
        expect(await screen.findByText('No announcements match “no-such”.')).not.toBeNull();
        expect(screen.queryByText('No announcements yet')).toBeNull();
    });

    test('an announcement without title or text is listed and enabled by a neutral name', async () => {
        const bare = announcement({
            title: null,
            text: null,
            icon: null,
            enabled: false,
            node_ids: [1],
            egg_ids: [1, 2],
        });
        vi.mocked(fetchAnnouncements).mockResolvedValue([bare]);
        vi.mocked(updateAnnouncement).mockResolvedValue({ ...bare, enabled: true });
        renderAnnouncements('warning');

        expect(await screen.findByRole('heading', { name: 'Untitled announcement' })).not.toBeNull();
        expect(screen.getByText('Disabled')).not.toBeNull();
        expect(screen.getByText('Border · 1 node · 2 eggs · Permanent')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Enable Untitled announcement' }));
        await waitFor(() => expect(updateAnnouncement).toHaveBeenCalledWith(1, { enabled: true }));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Announcement enabled.'));

        fireEvent.click(screen.getByRole('button', { name: 'Delete Untitled announcement' }));
        expect(await screen.findByRole('dialog', { name: 'Delete this announcement?' })).not.toBeNull();
    });

    test('a failed toggle or deletion is reported, and cancelling deletes nothing', async () => {
        vi.mocked(updateAnnouncement).mockRejectedValueOnce(new Error('No toggle'));
        vi.mocked(deleteAnnouncement).mockRejectedValueOnce(new Error('No delete'));
        renderAnnouncements();

        fireEvent.click(await screen.findByRole('button', { name: 'Disable test' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No toggle'));

        fireEvent.click(screen.getByRole('button', { name: 'Delete test' }));
        const dialog = await screen.findByRole('dialog', { name: 'Delete test?' });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete announcement' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No delete'));
        expect(screen.queryByRole('dialog')).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(deleteAnnouncement).toHaveBeenCalledTimes(1);
        expect(toast.success).not.toHaveBeenCalled();
    });

    test('tells when the nodes and eggs could not be loaded', async () => {
        vi.mocked(fetchAnnouncementTargets).mockRejectedValue(new Error('No targets'));
        renderAnnouncements();
        fireEvent.click(await screen.findByRole('button', { name: 'New announcement' }));

        const dialog = await screen.findByRole('dialog');
        expect((await within(dialog).findByRole('alert')).textContent).toBe(
            'Could not load nodes and eggs: No targets'
        );
    });
});

describe('editing an announcement', () => {
    // Local time in, UTC out: both ends go through Date, so the test holds in every time zone.
    const LOCAL_EXPIRY = '2027-03-04T05:06';
    const EXPIRY = new Date(2027, 2, 4, 5, 6).toISOString();
    const SAVED = announcement({
        id: 9,
        type: 'error',
        variation: 'solid',
        title: 'Outage',
        text: 'Storage is down',
        button_label: 'Status',
        button_link: 'https://status.example.com',
        node_ids: [1],
        egg_ids: null,
        is_permanent: false,
        expires_at: EXPIRY,
    });

    async function openEditor(saved: AnnouncementData = SAVED): Promise<HTMLElement> {
        vi.mocked(fetchAnnouncements).mockResolvedValue([saved]);
        renderAnnouncements();
        fireEvent.click(await screen.findByRole('button', { name: `Edit ${saved.title}` }));
        const dialog = await screen.findByRole('dialog', { name: 'Edit announcement' });
        await within(dialog).findByRole('checkbox', { name: /EU-West-1/ });

        return dialog;
    }

    const type = (dialog: HTMLElement, label: string, value: string) =>
        fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
    const save = (dialog: HTMLElement) =>
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save announcement' }));

    test('starts from every saved value and sends them back unchanged', async () => {
        const dialog = await openEditor();
        expect((within(dialog).getByLabelText('Expires at') as HTMLInputElement).value).toBe(LOCAL_EXPIRY);
        expect((within(dialog).getByRole('checkbox', { name: /EU-West-1/ }) as HTMLInputElement).checked).toBe(true);
        expect((within(dialog).getByRole('checkbox', { name: /Paper/ }) as HTMLInputElement).checked).toBe(false);

        save(dialog);

        await waitFor(() =>
            expect(updateAnnouncement).toHaveBeenCalledWith(9, {
                enabled: true,
                variation: 'solid',
                placement: 'topbar',
                type: 'error',
                icon: 'bullhorn',
                title: 'Outage',
                text: 'Storage is down',
                button_label: 'Status',
                button_link: 'https://status.example.com',
                node_ids: [1],
                egg_ids: null,
                is_permanent: false,
                expires_at: EXPIRY,
            })
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(toast.success).toHaveBeenCalledWith('Announcement updated.');
        await waitFor(() => expect(fetchAnnouncements).toHaveBeenCalledTimes(2));
    });

    test('targets are added and removed; none selected means every node or egg', async () => {
        vi.mocked(fetchAnnouncementTargets).mockResolvedValue({
            ...TARGETS,
            eggs: [...TARGETS.eggs, { id: 2, name: 'Rust', tags: [] }],
        });
        const dialog = await openEditor();
        expect(within(dialog).getByText('1 selected.')).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('checkbox', { name: /EU-West-1/ }));
        expect(within(dialog).getByText(/^Targeting every node\./)).not.toBeNull();
        for (const name of [/Paper/, /Rust/]) fireEvent.click(within(dialog).getByRole('checkbox', { name }));
        expect(within(dialog).getByText('2 selected.')).not.toBeNull();
        fireEvent.click(within(dialog).getByRole('checkbox', { name: /Paper/ }));
        save(dialog);

        await waitFor(() =>
            expect(updateAnnouncement).toHaveBeenCalledWith(
                9,
                expect.objectContaining({ node_ids: null, egg_ids: [2] })
            )
        );
    });

    test('says when there is nothing to target', async () => {
        vi.mocked(fetchAnnouncementTargets).mockResolvedValue({ nodes: [], eggs: [] });
        renderAnnouncements();
        fireEvent.click(await screen.findByRole('button', { name: 'New announcement' }));

        expect(await screen.findByText('There are no nodes configured yet.')).not.toBeNull();
        expect(screen.getByText('There are no eggs configured yet.')).not.toBeNull();
    });

    test('checks the button and the expiry before saving, one problem at a time', async () => {
        const dialog = await openEditor();
        const problem = async (text: string) => {
            save(dialog);
            expect((await within(dialog).findByRole('alert')).textContent).toBe(text);
        };

        type(dialog, 'Button link', '');
        await problem('Enter the button link, or clear the button label.');
        type(dialog, 'Button link', '//evil.example');
        await problem('The button link must be a path such as /store or an http(s) URL.');
        type(dialog, 'Button link', '/store');
        type(dialog, 'Expires at', '');
        await problem('Choose an expiry date and time, or turn on Permanent.');
        expect(updateAnnouncement).not.toHaveBeenCalled();

        type(dialog, 'Expires at', '2028-01-02T03:04');
        save(dialog);
        await waitFor(() =>
            expect(updateAnnouncement).toHaveBeenCalledWith(
                9,
                expect.objectContaining({
                    button_link: '/store',
                    is_permanent: false,
                    expires_at: new Date(2028, 0, 2, 3, 4).toISOString(),
                })
            )
        );
    });

    test('turning Permanent on forgets the expiry, and blank texts are sent as nothing', async () => {
        const dialog = await openEditor();
        const permanent = within(dialog).getByRole('switch', { name: 'Permanent announcement' });

        fireEvent.click(permanent);
        expect(within(dialog).queryByLabelText('Expires at')).toBeNull();
        fireEvent.click(permanent);
        expect((within(dialog).getByLabelText('Expires at') as HTMLInputElement).value).toBe('');
        fireEvent.click(permanent);
        type(dialog, 'Message', '  ');
        type(dialog, 'Button label', ' ');
        type(dialog, 'Button link', ' ');
        fireEvent.click(within(dialog).getByRole('switch', { name: 'Enabled' }));
        save(dialog);

        await waitFor(() =>
            expect(updateAnnouncement).toHaveBeenCalledWith(
                9,
                expect.objectContaining({
                    enabled: false,
                    title: 'Outage',
                    text: null,
                    button_label: null,
                    button_link: null,
                    is_permanent: true,
                    expires_at: null,
                })
            )
        );
    });

    test('publishes what is being written to the preview and withdraws it on close', async () => {
        const dialog = await openEditor();
        type(dialog, 'Title', 'Fixed');
        type(dialog, 'Type', 'success');
        type(dialog, 'Style', 'outline');

        expect(getAnnouncementDraft()).toEqual({
            id: 9,
            enabled: true,
            type: 'success',
            placement: 'topbar',
            variation: 'outline',
            icon: 'bullhorn',
            title: 'Fixed',
            text: 'Storage is down',
            buttonLabel: 'Status',
            buttonLink: 'https://status.example.com',
        });

        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(getAnnouncementDraft()).toBeNull();
        expect(updateAnnouncement).not.toHaveBeenCalled();
    });

    test('a failed save keeps the dialog and what was written', async () => {
        let fail: () => void = () => undefined;
        vi.mocked(updateAnnouncement).mockReturnValueOnce(
            new Promise((_, reject) => {
                fail = () => reject(new Error('No save'));
            })
        );
        const dialog = await openEditor();
        type(dialog, 'Title', 'Fixed');
        save(dialog);
        const button = within(dialog).getByRole('button', { name: 'Save announcement' }) as HTMLButtonElement;
        await waitFor(() => expect(button.disabled).toBe(true));
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();

        fail();

        expect((await within(dialog).findByRole('alert')).textContent).toBe('No save');
        expect(toast.error).toHaveBeenCalledWith('No save');
        expect(button.disabled).toBe(false);
        expect((within(dialog).getByLabelText('Title') as HTMLInputElement).value).toBe('Fixed');
        expect(fetchAnnouncements).toHaveBeenCalledTimes(1);
    });
});
