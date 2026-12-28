import { beforeEach, describe, expect, test, vi } from 'vitest';
import { http } from '@pterodactyl/sdk';
import { registerAccount, type RegisterPayload } from './registerApi';

const PAYLOAD: RegisterPayload = {
    email: 'alex@example.test',
    username: 'alex',
    name_first: 'Alex',
    name_last: 'Rivera',
    password: 'correct horse',
    password_confirmation: 'correct horse',
};

const get = vi.spyOn(http, 'get');
const post = vi.spyOn(http, 'post');

beforeEach(() => {
    get.mockReset().mockResolvedValue({ data: '' });
    post.mockReset().mockResolvedValue({ data: { message: 'Check your inbox.' } });
});

describe('registerAccount', () => {
    test('takes the CSRF cookie first, posts the account and returns the message of the server', async () => {
        await expect(registerAccount(PAYLOAD, 'fallback')).resolves.toBe('Check your inbox.');

        expect(get).toHaveBeenCalledExactlyOnceWith('/sanctum/csrf-cookie');
        expect(post).toHaveBeenCalledExactlyOnceWith('/plasma/register', PAYLOAD);
        expect(get.mock.invocationCallOrder[0]).toBeLessThan(post.mock.invocationCallOrder[0]!);
    });

    test.each([
        ['no body', ''],
        ['no message', {}],
        ['an empty message', { message: '' }],
        ['a number', { message: 7 }],
    ])('uses the fallback when the answer has %s', async (_case, data) => {
        post.mockResolvedValue({ data });

        await expect(registerAccount(PAYLOAD, 'fallback')).resolves.toBe('fallback');
    });

    test('a refused account rejects with the error of the request', async () => {
        const refused = new Error('422');
        post.mockRejectedValue(refused);

        await expect(registerAccount(PAYLOAD, 'fallback')).rejects.toBe(refused);
    });

    test('nothing is posted when the cookie cannot be read', async () => {
        get.mockRejectedValue(new Error('offline'));

        await expect(registerAccount(PAYLOAD, 'fallback')).rejects.toThrow('offline');
        expect(post).not.toHaveBeenCalled();
    });
});
