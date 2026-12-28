import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from '@pterodactyl/sdk';
import { DEFAULT_THEME_FORM, PROVIDER_DEFAULTS } from '../../../editorModel';
import {
    createOAuthProvider,
    deleteOAuthProvider,
    fetchOAuthProviders,
    oauthCallbackUrl,
    reorderOAuthProviders,
    updateOAuthProvider,
    type OAuthProviderData,
} from '../../../editorApi';
import IntegrationsSection from '../IntegrationsSection';
import OAuthPanel, { type OAuthPanelProps } from './OAuthPanel';

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('../../../editorApi', () => ({
    fetchOAuthProviders: vi.fn(),
    createOAuthProvider: vi.fn(),
    updateOAuthProvider: vi.fn(),
    deleteOAuthProvider: vi.fn(),
    reorderOAuthProviders: vi.fn(),
    oauthCallbackUrl: vi.fn((key: string) => `https://panel.example/plasma/oauth/${key}/callback`),
}));

const DISCORD: OAuthProviderData = {
    id: 1,
    name: 'Discord',
    provider_key: 'discord',
    provider_type: 'discord',
    icon: 'discord',
    button_colour: '#5865F2',
    client_id: '1184...9201',
    client_secret: '',
    has_client_secret: true,
    redirect_uri: 'https://panel.example/plasma/oauth/discord/callback',
    enabled: true,
    order: 0,
};

const GOOGLE: OAuthProviderData = {
    id: 2,
    name: 'Google',
    provider_key: 'google',
    provider_type: 'google',
    icon: 'google',
    button_colour: '#ffffff',
    client_id: 'google-client-id',
    client_secret: '',
    has_client_secret: false,
    redirect_uri: 'https://panel.example/plasma/oauth/google/callback',
    enabled: false,
    order: 1,
};

function makeProps(overrides: Partial<OAuthPanelProps> = {}): OAuthPanelProps {
    return {
        provider: { ...PROVIDER_DEFAULTS },
        secrets: { billing_api_key: '', billing_api_identifier: '', billing_api_secret: '', captcha_secret_key: '' },
        secretConfigured: {
            billing_api_key: false,
            billing_api_identifier: false,
            billing_api_secret: false,
            captcha_secret_key: false,
        },
        onProvider: vi.fn(),
        onSecret: vi.fn(),
        ...overrides,
    };
}

function renderPanel(props: OAuthPanelProps = makeProps()) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return render(
        <QueryClientProvider client={client}>
            <OAuthPanel {...props} />
        </QueryClientProvider>
    );
}

const mockedFetch = vi.mocked(fetchOAuthProviders);

beforeEach(() => {
    vi.clearAllMocks();
    mockedFetch.mockResolvedValue([DISCORD, GOOGLE]);
    vi.mocked(oauthCallbackUrl).mockImplementation(
        (key: string) => `https://panel.example/plasma/oauth/${key}/callback`
    );
    vi.mocked(createOAuthProvider).mockResolvedValue({ ...DISCORD, id: 3 });
    vi.mocked(updateOAuthProvider).mockResolvedValue(DISCORD);
    vi.mocked(deleteOAuthProvider).mockResolvedValue(undefined);
    vi.mocked(reorderOAuthProviders).mockResolvedValue([GOOGLE, DISCORD]);
});

afterEach(() => cleanup());

describe('the OAuth panel', () => {
    test('lists providers with status, callback and actions; registration and captcha edit the draft', async () => {
        const props = makeProps();
        renderPanel(props);

        await waitFor(() => expect(screen.getByText('Discord')).not.toBeNull());
        expect(screen.getByText('Google')).not.toBeNull();
        expect(screen.getAllByText(/Client ID:/).length).toBe(2);
        expect(screen.getAllByText('Active').length).toBe(1);
        expect(screen.getAllByText('Disabled').length).toBe(1);
        expect(screen.getByText('Secret saved')).not.toBeNull();
        expect(screen.getByText('Secret missing')).not.toBeNull();
        expect(screen.getByText(DISCORD.redirect_uri)).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Edit Discord' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Remove Discord' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Move Discord up' }).hasAttribute('disabled')).toBe(true);
        expect(screen.getByRole('button', { name: 'Move Google down' }).hasAttribute('disabled')).toBe(true);

        fireEvent.click(screen.getByRole('switch', { name: 'Enable User Registration' }));
        expect(props.onProvider).toHaveBeenCalledWith('registration_enabled', true);

        fireEvent.change(screen.getByLabelText('Captcha provider'), { target: { value: 'cloudflare_turnstile' } });
        expect(props.onProvider).toHaveBeenCalledWith('captcha_provider', 'cloudflare_turnstile');

        fireEvent.change(screen.getByLabelText('Captcha site key'), { target: { value: 'site-key' } });
        expect(props.onProvider).toHaveBeenCalledWith('captcha_site_key', 'site-key');

        fireEvent.change(screen.getByLabelText('Captcha secret key'), { target: { value: 'captcha-secret' } });
        expect(props.onSecret).toHaveBeenCalledWith('captcha_secret_key', 'captcha-secret');

        // The searchable fields keep their stable field anchors.
        expect(document.getElementById('plasma-editor-field-registration_enabled')).not.toBeNull();
        expect(document.getElementById('plasma-editor-field-captcha_provider')).not.toBeNull();
        expect(document.getElementById('plasma-editor-field-captcha_site_key')).not.toBeNull();
        expect(document.getElementById('plasma-editor-field-captcha_secret_key')).not.toBeNull();
    });

    test('shows the loading and empty states and the configured secret badge', async () => {
        let resolveList: (value: readonly OAuthProviderData[]) => void = () => undefined;
        mockedFetch.mockReturnValueOnce(
            new Promise((resolve) => {
                resolveList = resolve;
            })
        );
        const props = makeProps({
            provider: {
                ...PROVIDER_DEFAULTS,
                registration_enabled: true,
                captcha_provider: 'hcaptcha',
                captcha_site_key: 'key',
            },
            secrets: {
                billing_api_key: '',
                billing_api_identifier: '',
                billing_api_secret: '',
                captcha_secret_key: 'typed',
            },
            secretConfigured: {
                billing_api_key: false,
                billing_api_identifier: false,
                billing_api_secret: false,
                captcha_secret_key: true,
            },
        });
        renderPanel(props);

        expect(screen.getByRole('status', { name: 'Loading OAuth providers' })).not.toBeNull();
        resolveList([]);
        await waitFor(() => expect(screen.getByText('No OAuth providers yet')).not.toBeNull());
        // Both the toolbar and the empty state offer the add action.
        expect(screen.getAllByRole('button', { name: 'Add Provider' }).length).toBe(2);
        expect(screen.getByText('Configured')).not.toBeNull();
        expect((screen.getByLabelText('Captcha secret key') as HTMLInputElement).value).toBe('typed');
        expect((screen.getByLabelText('Captcha secret key') as HTMLInputElement).type).toBe('password');
    });

    test('adds a provider from the dialog after validating both required fields', async () => {
        mockedFetch.mockResolvedValueOnce([]).mockResolvedValue([{ ...DISCORD, id: 3 }]);
        renderPanel(makeProps());

        await waitFor(() => expect(screen.getByText('No OAuth providers yet')).not.toBeNull());
        fireEvent.click(screen.getAllByRole('button', { name: 'Add Provider' })[0]!);

        await waitFor(() => expect(screen.getByText('Add OAuth provider')).not.toBeNull());
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText('https://panel.example/plasma/oauth/discord/callback')).not.toBeNull();

        // Switching the type in the add dialog previews that provider's callback URL.
        fireEvent.change(within(dialog).getByLabelText('Provider'), { target: { value: 'google' } });
        expect(within(dialog).getByText('https://panel.example/plasma/oauth/google/callback')).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));
        await waitFor(() =>
            expect(screen.getByRole('alert').textContent).toContain('Enter the client ID from the provider.')
        );
        expect(createOAuthProvider).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('Client ID'), { target: { value: '  discord-client  ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));
        await waitFor(() =>
            expect(screen.getByRole('alert').textContent).toContain('Enter the client secret from the provider.')
        );
        expect(createOAuthProvider).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: '  discord-secret  ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));

        await waitFor(() =>
            expect(createOAuthProvider).toHaveBeenCalledWith({
                provider_type: 'google',
                client_id: 'discord-client',
                client_secret: 'discord-secret',
                enabled: true,
            })
        );
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Google provider added.'));
        await waitFor(() => expect(mockedFetch.mock.calls.length).toBeGreaterThan(1));
    });

    test('edits a provider: the type is locked, a blank secret keeps the stored one, and the callback stays the stored URL', async () => {
        renderPanel(makeProps());

        await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Discord' })).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Edit Discord' }));

        await waitFor(() => expect(screen.getByText('Edit Discord')).not.toBeNull());
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText(DISCORD.redirect_uri)).not.toBeNull();
        const typeSelect = screen.getByLabelText('Provider') as HTMLSelectElement;
        expect(typeSelect.disabled).toBe(true);
        expect(typeSelect.value).toBe('discord');
        expect((screen.getByLabelText('Client ID') as HTMLInputElement).value).toBe('1184...9201');
        expect(screen.getByText('Configured')).not.toBeNull();
        expect(
            screen.getByText(
                /Add this exact URL to the OAuth redirect or callback URL field in the Discord developer dashboard\./
            )
        ).not.toBeNull();

        fireEvent.change(screen.getByLabelText('Client ID'), { target: { value: 'new-client-id' } });
        fireEvent.click(screen.getByRole('switch', { name: 'Show on the sign-in page' }));
        fireEvent.click(screen.getByRole('button', { name: 'Save provider' }));

        await waitFor(() =>
            expect(updateOAuthProvider).toHaveBeenCalledWith(1, {
                provider_type: 'discord',
                client_id: 'new-client-id',
                enabled: false,
            })
        );
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Discord provider updated.'));
    });

    test('reports a failed save in the dialog and as a toast without closing it', async () => {
        vi.mocked(updateOAuthProvider).mockRejectedValueOnce(new Error('Nope'));
        renderPanel(makeProps());

        await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Discord' })).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Edit Discord' }));
        await waitFor(() => expect(screen.getByText('Edit Discord')).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Save provider' }));

        await waitFor(() => expect(screen.getByRole('alert')).not.toBeNull());
        expect(toast.error).toHaveBeenCalled();
        expect(screen.getByText('Edit Discord')).not.toBeNull();
    });

    test('removes a provider after confirming and reorders providers with the arrow buttons', async () => {
        mockedFetch.mockResolvedValueOnce([DISCORD, GOOGLE]).mockResolvedValue([GOOGLE]);
        renderPanel(makeProps());

        await waitFor(() => expect(screen.getByRole('button', { name: 'Move Discord down' })).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Move Discord down' }));
        await waitFor(() =>
            expect(reorderOAuthProviders).toHaveBeenCalledWith([
                { id: 2, order: 0 },
                { id: 1, order: 1 },
            ])
        );
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Provider order saved.'));

        fireEvent.click(screen.getByRole('button', { name: 'Remove Discord' }));
        await waitFor(() => expect(screen.getByText('Remove Discord?')).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Remove provider' }));

        await waitFor(() => expect(deleteOAuthProvider).toHaveBeenCalledWith(1));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('OAuth provider removed.'));
    });

    test('shows a list error with a retry that reloads the providers', async () => {
        mockedFetch.mockRejectedValueOnce(new Error('Backend unavailable')).mockResolvedValue([DISCORD]);
        renderPanel(makeProps());

        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Could not load OAuth providers.'));
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

        await waitFor(() => expect(screen.getByText('Discord')).not.toBeNull());
        expect(mockedFetch.mock.calls.length).toBeGreaterThan(1);
    });

    test('the Integrations OAuth & Auth tab renders this panel with its props', async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
            <QueryClientProvider client={client}>
                <IntegrationsSection
                    provider={{ ...PROVIDER_DEFAULTS }}
                    theme={{ ...DEFAULT_THEME_FORM }}
                    secrets={{
                        billing_api_key: '',
                        billing_api_identifier: '',
                        billing_api_secret: '',
                        captcha_secret_key: '',
                    }}
                    secretConfigured={{
                        billing_api_key: false,
                        billing_api_identifier: false,
                        billing_api_secret: false,
                        captcha_secret_key: false,
                    }}
                    onProvider={vi.fn()}
                    onSecret={vi.fn()}
                    onTheme={vi.fn()}
                    onImage={vi.fn(async () => undefined)}
                    search=''
                    tab='oauth'
                    onTab={vi.fn()}
                    onPreview={() => undefined}
                />
            </QueryClientProvider>
        );

        await waitFor(() => expect(screen.getByText('OAuth Providers')).not.toBeNull());
        expect(screen.getByText('Enable User Registration')).not.toBeNull();
        expect(screen.getByText('Captcha Protection')).not.toBeNull();
        await waitFor(() => expect(screen.getByRole('list', { name: 'OAuth providers' })).not.toBeNull());
    });

    test('disables Add Provider when Discord and Google are both configured', async () => {
        renderPanel(makeProps());

        await waitFor(() => expect(screen.getByText('Discord')).not.toBeNull());
        const add = screen.getByRole('button', { name: 'Add Provider' });
        expect(add.hasAttribute('disabled')).toBe(true);
        expect(add.getAttribute('title')).toBe('Discord and Google are both configured.');
        expect(reorderOAuthProviders).not.toHaveBeenCalled();
    });

    test('offers the provider that is still missing, from either add button', async () => {
        mockedFetch.mockResolvedValue([DISCORD]);
        renderPanel();
        await screen.findByRole('button', { name: 'Edit Discord' });
        fireEvent.click(screen.getByRole('button', { name: 'Add Provider' }));
        const google = await screen.findByRole('dialog', { name: 'Add OAuth provider' });
        expect((within(google).getByLabelText('Provider') as HTMLSelectElement).value).toBe('google');
        cleanup();

        mockedFetch.mockResolvedValue([]);
        renderPanel();
        await screen.findByText('No OAuth providers yet');
        fireEvent.click(screen.getAllByRole('button', { name: 'Add Provider' }).at(-1)!);
        const discord = await screen.findByRole('dialog', { name: 'Add OAuth provider' });
        expect((within(discord).getByLabelText('Provider') as HTMLSelectElement).value).toBe('discord');
        fireEvent.change(within(discord).getByLabelText('Provider'), { target: { value: 'google' } });
        fireEvent.change(within(discord).getByLabelText('Provider'), { target: { value: 'discord' } });
        expect(within(discord).getByText('https://panel.example/plasma/oauth/discord/callback')).not.toBeNull();
    });

    test('a new secret replaces the stored one; a provider without one says so', async () => {
        renderPanel();
        fireEvent.click(await screen.findByRole('button', { name: 'Edit Google' }));
        const dialog = await screen.findByRole('dialog', { name: 'Edit Google' });
        expect(within(dialog).getByText('Not set')).not.toBeNull();
        expect((within(dialog).getByLabelText('Client secret') as HTMLInputElement).value).toBe('');

        fireEvent.change(within(dialog).getByLabelText('Client secret'), { target: { value: ' fresh ' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save provider' }));

        await waitFor(() =>
            expect(updateOAuthProvider).toHaveBeenCalledWith(2, {
                provider_type: 'google',
                client_id: 'google-client-id',
                client_secret: 'fresh',
                enabled: false,
            })
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('cancelling closes the dialogs without a request', async () => {
        renderPanel();
        fireEvent.click(await screen.findByRole('button', { name: 'Edit Discord' }));
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Remove Google' }));
        const confirm = await screen.findByRole('dialog', { name: 'Remove Google?' });
        fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        expect(updateOAuthProvider).not.toHaveBeenCalled();
        expect(deleteOAuthProvider).not.toHaveBeenCalled();
    });

    test('a failed move or removal is reported and changes nothing on screen', async () => {
        vi.mocked(reorderOAuthProviders).mockRejectedValueOnce(new Error('No move'));
        vi.mocked(deleteOAuthProvider).mockRejectedValueOnce(new Error('No removal'));
        renderPanel();
        fireEvent.click(await screen.findByRole('button', { name: 'Move Google up' }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No move'));
        expect(reorderOAuthProviders).toHaveBeenCalledWith([
            { id: 2, order: 0 },
            { id: 1, order: 1 },
        ]);
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(
            expect.arrayContaining(['Discord', 'Google'])
        );
        expect((screen.getByRole('button', { name: 'Move Discord up' }) as HTMLButtonElement).disabled).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: 'Remove Google' }));
        const confirm = await screen.findByRole('dialog', { name: 'Remove Google?' });
        fireEvent.click(within(confirm).getByRole('button', { name: 'Remove provider' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No removal'));
        expect(screen.queryByRole('dialog', { name: 'Remove Google?' })).not.toBeNull();
        expect(toast.success).not.toHaveBeenCalled();
    });

    test('a saved order is shown at once', async () => {
        renderPanel();
        fireEvent.click(await screen.findByRole('button', { name: 'Move Discord down' }));

        await waitFor(() =>
            expect((screen.getByRole('button', { name: 'Move Google up' }) as HTMLButtonElement).disabled).toBe(true)
        );
        expect((screen.getByRole('button', { name: 'Move Discord down' }) as HTMLButtonElement).disabled).toBe(true);
    });
});
