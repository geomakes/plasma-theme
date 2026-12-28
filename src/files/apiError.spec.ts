import { describe, expect, test } from 'vitest';
import { apiErrorMessage } from './apiError';
import { httpFailure } from './testSupport';

const FALLBACK = 'It failed.';
const DENIED = 'Not allowed.';
const messageFor = (error: unknown) => apiErrorMessage(error, FALLBACK, DENIED);

describe('apiErrorMessage', () => {
    test('a 403 always reads as a permission problem, even when the server explains itself', () => {
        expect(messageFor(httpFailure(403, { message: 'This action is unauthorized.' }))).toBe(DENIED);
    });

    test('uses the first usable detail of the panel envelope', () => {
        const errors = [null, 'text', { code: 'X' }, { detail: 7 }, { detail: '  ' }, { detail: 'Name taken.' }];

        expect(messageFor(httpFailure(422, { errors: [...errors, { detail: 'Later.' }] }))).toBe('Name taken.');
    });

    test('uses the first usable message of the Laravel envelope, as a list or a plain string', () => {
        expect(messageFor(httpFailure(422, { errors: { a: [], b: [' '], c: ['Bad name.'] } }))).toBe('Bad name.');
        expect(messageFor(httpFailure(422, { errors: { name: 'Too long.' } }))).toBe('Too long.');
    });

    test('field errors win over the general message, which is used when they carry nothing', () => {
        const message = 'The given data was invalid.';

        expect(messageFor(httpFailure(422, { message, errors: [{ detail: 'Name taken.' }] }))).toBe('Name taken.');
        expect(messageFor(httpFailure(422, { message, errors: [] }))).toBe(message);
        expect(messageFor(httpFailure(422, { message, errors: {} }))).toBe(message);
        expect(messageFor(httpFailure(422, { message, errors: null }))).toBe(message);
        expect(messageFor(httpFailure(500, { message }))).toBe(message);
    });

    test.each([
        ['a body without a reason', httpFailure(500)],
        ['a blank message', httpFailure(500, { message: '  ' })],
        ['a message that is not text', httpFailure(500, { message: 12 })],
        ['an HTML body', httpFailure(502, '<html>Bad gateway</html>')],
        ['a null body', httpFailure(502, null)],
        ['a response without a body', { response: { status: 500 } }],
        ['a request that got no response', { response: undefined }],
        ['a null response', { response: null }],
        ['an object that is not a request error', {}],
        ['a thrown string', 'boom'],
        ['nothing', null],
    ])('falls back to the localized text for %s', (_case, error) => {
        expect(messageFor(error)).toBe(FALLBACK);
    });

    test('keeps the text of a plain Error but not of a transport or empty one', () => {
        const transport = new Error('Request failed with status code 500');
        transport.name = 'AxiosError';

        expect(messageFor(new Error('Folders cannot be uploaded.'))).toBe('Folders cannot be uploaded.');
        expect(messageFor(transport)).toBe(FALLBACK);
        expect(messageFor(new Error('  '))).toBe(FALLBACK);
    });
});
