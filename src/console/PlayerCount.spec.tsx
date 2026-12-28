import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { setProviderConfig } from '../core/configStore';
import { PanelHostContext, type PanelHost } from '../core/panelHost';
import { PlayerCount, isMinecraftJava, type PlayerCountVariant } from './PlayerCount';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../overview/testI18n');

    return { useT: (group: string) => useTestT(group) };
});

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const PLACEMENTS = { sidebar: 'sidebar', stat: 'stat_block', card: 'server_card', info: 'stat_block' } as const;

function enable(placement: string): void {
    setProviderConfig({ player_count_enabled: true, player_count_placement: placement });
}

function answer(body: unknown, status = 200): void {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

const players = (online: number, max: number) => ({ online: true, players: { online, max } });

/** Draws the count where the setting puts it and lets the first answer arrive. */
async function show(variant: PlayerCountVariant, address = 'play.example.com:25565') {
    enable(PLACEMENTS[variant]);
    const element = (current: string) => <PlayerCount address={current} tags={['minecraft']} variant={variant} />;
    const view = await act(async () => render(element(address)));

    return { ...view, move: (next: string) => act(async () => view.rerender(element(next))) };
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    answer(players(3, 20));
});

afterEach(() => {
    cleanup();
    setProviderConfig({});
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

test('only Java eggs answer the status protocol', () => {
    expect(isMinecraftJava(['minecraft', 'paper'])).toBe(true);
    expect(isMinecraftJava(['minecraft', 'bedrock'])).toBe(false);
    expect(isMinecraftJava(['rust'])).toBe(false);
});

describe('where it shows', () => {
    test.each([
        [
            'the setting is off',
            { player_count_enabled: false, player_count_placement: 'sidebar' },
            'a:1',
            ['minecraft'],
        ],
        [
            'the setting names another place',
            { player_count_enabled: true, player_count_placement: 'server_card' },
            'a:1',
            ['minecraft'],
        ],
        [
            'the server has no address',
            { player_count_enabled: true, player_count_placement: 'sidebar' },
            '',
            ['minecraft'],
        ],
        [
            'the egg is not Minecraft Java',
            { player_count_enabled: true, player_count_placement: 'sidebar' },
            'a:1',
            ['rust'],
        ],
    ])('draws nothing and asks nobody when %s', async (_case, config, address, tags) => {
        setProviderConfig(config);
        const { container } = await act(async () =>
            render(<PlayerCount address={address} tags={tags} variant='sidebar' />)
        );

        expect(container.textContent).toBe('');
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('what it says', () => {
    const offline = { online: false };

    test.each([
        ['sidebar', players(3, 20), '3/20 players', 'Players: 3 / 20'],
        ['sidebar', players(3, 0), '3 players', 'Players: 3'],
        ['sidebar', offline, '0/0 players', 'Players: Offline'],
        ['card', players(3, 20), '3 / 20', 'Players: 3 / 20'],
        ['card', players(3, 0), '3', 'Players: 3'],
        ['card', offline, 'Offline', 'Players: Offline'],
        ['info', players(3, 20), '3 / 20 connected', 'Players: 3 / 20'],
        ['info', players(3, 0), '3', 'Players: 3'],
        ['info', offline, 'Offline', 'Players: Offline'],
    ] as const)('%s with %j', async (variant, body, text, title) => {
        answer(body);
        const { container } = await show(variant);

        expect(container.textContent).toBe(text);
        expect(screen.getByTitle(title)).not.toBeNull();
    });

    test('the stat tile labels its value and names the limit only when there is one', async () => {
        const { container } = await show('stat');
        const tile = container.querySelector('[data-plasma-stat="players"]');
        expect(tile?.textContent).toBe('Players3 / 20on this server');
        cleanup();

        answer(offline);
        const again = await show('stat');
        expect(again.container.textContent?.trim()).toBe('PlayersOffline');
    });

    test('says it is checking until the first answer', async () => {
        fetchMock.mockImplementation(() => new Promise(() => undefined));
        const sidebar = await show('sidebar');
        expect(sidebar.container.textContent).toBe('Checking players');
        cleanup();

        const card = await show('card');
        expect(card.container.textContent).toBe('…');
        expect(screen.getByTitle('Players: Checking players…')).not.toBeNull();
    });

    test('only a running server is drawn in the success colour', async () => {
        await show('info');
        expect(screen.getByTitle('Players: 3 / 20').className).toContain('text-light-success');
        cleanup();

        answer(offline);
        await show('info');
        expect(screen.getByTitle('Players: Offline').className).not.toContain('text-light-success');
    });

    test.each([
        ['an HTTP error', () => answer(players(3, 20), 500), 'Offline'],
        ['a body that is not an object', () => answer(['x']), 'Offline'],
        ['a network failure', () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch')), 'Offline'],
        ['online without players', () => answer({ online: true }), '0'],
        ['counts that are not numbers', () => answer({ online: true, players: { online: '3', max: '20' } }), '0'],
    ])('%s never invents a count', async (_case, respond, text) => {
        respond();
        const { container } = await show('card');

        expect(container.textContent).toBe(text);
    });
});

describe('polling', () => {
    test('asks for the encoded address, and again every five seconds', async () => {
        const { container } = await show('card');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.mcsrvstat.us/3/play.example.com%3A25565');

        answer(players(7, 20));
        await pass(4999);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await pass(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(container.textContent).toBe('7 / 20');
    });

    test('stops, and cancels the open request, when it leaves the page', async () => {
        fetchMock.mockImplementation(() => new Promise(() => undefined));
        const { unmount } = await show('card');
        const signal = fetchMock.mock.calls[0]?.[1].signal;
        expect(signal?.aborted).toBe(false);

        unmount();
        await pass(20_000);

        expect(signal?.aborted).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    test('another address starts over instead of showing the players of the last one', async () => {
        const { container, move } = await show('card');
        expect(container.textContent).toBe('3 / 20');

        fetchMock.mockImplementation(() => new Promise(() => undefined));
        await move('other.example.com');

        expect(container.textContent).toBe('…');
        expect(fetchMock.mock.lastCall?.[0]).toBe('https://api.mcsrvstat.us/3/other.example.com');
    });

    test('a request replaced by the next poll does not report the server as offline', async () => {
        // Like the browser's fetch: pending until its signal is aborted, then rejected.
        fetchMock.mockImplementation(
            (_url, { signal }) =>
                new Promise((_resolve, reject) => {
                    signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
                })
        );
        const { container } = await show('card');

        await pass(5000);

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(container.textContent).toBe('…');
    });
});

test('the preview of the Theme Editor shows sample players without asking anybody', async () => {
    enable('server_card');
    const { container } = await act(async () =>
        render(
            <PanelHostContext value={{} as PanelHost}>
                <PlayerCount address='play.example.com' tags={['minecraft']} variant='card' />
            </PanelHostContext>
        )
    );

    expect(container.textContent).toBe('14 / 60');
    expect(fetchMock).not.toHaveBeenCalled();
});
