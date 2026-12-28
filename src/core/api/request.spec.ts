import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { http } from '@pterodactyl/sdk';
import { z } from '../zod';
import {
    ApiContractError,
    describeApiError,
    getJson,
    responseStatus,
    sendJson,
    sendWithoutBody,
    validationErrors,
} from './request';

/** The shape axios rejects with: the response's status and parsed body. */
function rejected(status: number, data: unknown) {
    return { response: { status, data } };
}

test('reads the panel envelope Plasma routes answer with (meta.source_field)', () => {
    const error = rejected(422, {
        errors: [
            {
                code: 'ValidationException',
                status: '422',
                detail: 'The captcha check failed. Please try again.',
                meta: { source_field: 'plasma_captcha', rule: 'required' },
            },
            {
                code: 'x',
                status: '422',
                detail: 'The password must be at least 8 characters.',
                meta: { source_field: 'password', rule: 'min' },
            },
            {
                code: 'x',
                status: '422',
                detail: 'A second password message.',
                meta: { source_field: 'password', rule: 'confirmed' },
            },
            { code: 'x', status: '422', detail: 'No field named.' },
            'not an entry',
        ],
    });

    expect(validationErrors(error)).toEqual({
        plasma_captcha: 'The captcha check failed. Please try again.',
        password: 'The password must be at least 8 characters.',
    });
});

test("reads Laravel's object envelope", () => {
    const error = rejected(422, {
        message: 'The given data was invalid.',
        errors: { email: ['The email field is required.', 'Another.'], username: 'Taken.', bad: [42] },
    });

    expect(validationErrors(error)).toEqual({ email: 'The email field is required.', username: 'Taken.' });
});

test('is empty for anything that is not a 422 with errors', () => {
    expect(
        validationErrors(rejected(400, { errors: [{ detail: 'Bad credentials.', meta: { source_field: 'x' } }] }))
    ).toEqual({});
    expect(validationErrors(rejected(422, { message: 'no errors key' }))).toEqual({});
    expect(validationErrors(rejected(422, 'plain text'))).toEqual({});
    expect(validationErrors(new Error('network'))).toEqual({});
    expect(responseStatus(new Error('network'))).toBeNull();
});

test('a status that is not a number is not a status', () => {
    expect(responseStatus({ response: { status: '422' } })).toBeNull();
    expect(responseStatus({ response: 'down' })).toBeNull();
    expect(responseStatus({ response: { status: 503 } })).toBe(503);
});

describe('requests', () => {
    const schema = z.object({ id: z.number() });
    const request = vi.spyOn(http, 'request');

    beforeEach(() => {
        request.mockReset().mockResolvedValue({ data: { id: 7, extra: true } });
    });
    afterAll(() => request.mockRestore());

    test('getJson sends the query and the signal, and returns only what the schema describes', async () => {
        const { signal } = new AbortController();

        await expect(getJson('/api/things', schema, { params: { page: 2 }, signal })).resolves.toEqual({ id: 7 });
        expect(request).toHaveBeenCalledWith({
            method: 'get',
            url: '/api/things',
            data: undefined,
            params: { page: 2 },
            signal,
        });
    });

    test('sendJson sends the body with its method and validates the answer', async () => {
        await expect(sendJson('patch', '/api/things/7', { name: 'x' }, schema)).resolves.toEqual({ id: 7 });
        expect(request).toHaveBeenCalledWith({ method: 'patch', url: '/api/things/7', data: { name: 'x' } });
    });

    test('sendWithoutBody accepts an empty answer', async () => {
        request.mockResolvedValue({ data: '' });

        await expect(sendWithoutBody('delete', '/api/things/7')).resolves.toBeUndefined();
        expect(request).toHaveBeenCalledWith({ method: 'delete', url: '/api/things/7', data: undefined });
    });

    test('an answer of another shape is a contract error that names the url and what is wrong', async () => {
        request.mockResolvedValue({ data: { id: 'seven' } });

        const error: unknown = await getJson('/api/things', schema).catch((reason: unknown) => reason);

        if (!(error instanceof ApiContractError)) throw new Error('Expected a contract error');
        expect(error.url).toBe('/api/things');
        expect(error.message).toBe('Unexpected response from /api/things.');
        expect(error.issues.map((issue) => issue.path)).toEqual([['id']]);
        expect(describeApiError(error)).toBe('The server sent a response this page cannot read. Try again later.');
    });

    test('a failed request keeps its error, described in the words of the panel', async () => {
        const failure = Object.assign(new Error('Request failed'), {
            isAxiosError: true,
            response: { status: 409, data: { errors: [{ detail: 'The server is busy.' }] } },
        });
        request.mockRejectedValue(failure);

        await expect(getJson('/api/things', schema)).rejects.toBe(failure);
        expect(describeApiError(failure)).toBe('The server is busy.');
    });
});
