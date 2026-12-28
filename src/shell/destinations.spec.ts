import { beforeEach, describe, expect, test, vi } from 'vitest';
import { resolveLinkTarget } from '../core/navModel';
import { coreDestinationForPath, isRegisteredScreen, linkForTarget } from './destinations';

const registered = vi.hoisted(() => new Set<string>());

vi.mock('@pterodactyl/sdk', () => ({
    resolvePanelDestination: ({ screen }: { readonly screen: string }) => {
        if (!registered.has(screen)) throw new Error(`Unknown screen ${screen}`);

        return { pathname: `/ext/${screen}` };
    },
}));

beforeEach(() => registered.clear());

describe('coreDestinationForPath', () => {
    test.each(['/', '/account', '/account/api', '/account/ssh', '/account/activity', '/panel'])(
        'navigates in place to %s',
        (path) => {
            expect(coreDestinationForPath(path)).toEqual({ to: path });
        }
    );

    test.each(['files', 'databases', 'schedules', 'users', 'backups', 'network', 'startup', 'settings', 'activity'])(
        'navigates in place to the %s page of a server',
        (page) => {
            expect(coreDestinationForPath(`/server/abc/${page}`)).toEqual({
                to: `/server/$id/${page}`,
                params: { id: 'abc' },
            });
        }
    );

    test('reads the server id decoded and tolerates trailing slashes', () => {
        expect(coreDestinationForPath('/server/a%20b')).toEqual({ to: '/server/$id', params: { id: 'a b' } });
        expect(coreDestinationForPath('/server/abc/')).toEqual({ to: '/server/$id', params: { id: 'abc' } });
        expect(coreDestinationForPath('/account/')).toEqual({ to: '/account' });
    });

    test.each(['/server', '/server/abc/unknown', '/server/abc/files/edit', '/toString', '/shop'])(
        '%s is not a page of the router',
        (path) => {
            expect(coreDestinationForPath(path)).toBeNull();
        }
    );

    test('a malformed escape in a stored link does not break the navigation', () => {
        expect(coreDestinationForPath('/server/%zz')).toBeNull();
    });
});

describe('linkForTarget', () => {
    test('a page of the router is a route and any other path loads the page', () => {
        expect(linkForTarget({ kind: 'path', pathname: '/account' })).toEqual({
            kind: 'route',
            destination: { to: '/account' },
        });
        expect(linkForTarget({ kind: 'path', pathname: '/shop' })).toEqual({
            kind: 'href',
            href: '/shop',
            external: false,
        });
    });

    test('an external link keeps its address', () => {
        expect(linkForTarget({ kind: 'external', href: 'https://x.test' })).toEqual({
            kind: 'href',
            href: 'https://x.test',
            external: true,
        });
    });

    test('a registered extension screen is a route with its server', () => {
        registered.add('dashboard');
        const target = resolveLinkTarget('/server/$id/dashboard', 'abc')!;

        expect(linkForTarget(target)).toEqual({
            kind: 'route',
            destination: { extension: 'plasma-theme', screen: 'dashboard', params: { id: 'abc' } },
        });
    });

    test('a screen outside a server carries no parameters', () => {
        registered.add('shop');

        expect(
            linkForTarget({ kind: 'screen', extension: 'e', screen: 'shop', serverId: null, fallbackPath: '/shop' })
        ).toEqual({ kind: 'route', destination: { extension: 'e', screen: 'shop' } });
    });

    test('a screen no extension registered loads its path instead', () => {
        expect(linkForTarget(resolveLinkTarget('/server/$id/dashboard', 'abc')!)).toEqual({
            kind: 'href',
            href: '/server/abc/dashboard',
            external: false,
        });
    });
});

test('isRegisteredScreen follows the router', () => {
    registered.add('dashboard');

    expect(isRegisteredScreen({ extension: 'plasma-theme', screen: 'dashboard' })).toBe(true);
    expect(isRegisteredScreen({ extension: 'plasma-theme', screen: 'other' })).toBe(false);
});
