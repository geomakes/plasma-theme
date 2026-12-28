import type { z } from 'zod';
import { http, httpErrorToHuman } from '@pterodactyl/sdk';
import { isRecord } from '../records';

/*
 * The panel's own axios instance (`http` from @pterodactyl/sdk: session cookie, XSRF-TOKEN header,
 * progress bar) with every JSON body validated against a schema before it reaches a view.
 * Import this only from lazily loaded modules: the theme entry must not import `@pterodactyl/sdk`
 * (THEMES.md "Loading with lazyView").
 */

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface RequestOptions {
    readonly params?: Readonly<Record<string, string | number | boolean>>;
    readonly signal?: AbortSignal;
}

/** The server answered, but not with the shape this client expects. */
export class ApiContractError extends Error {
    readonly url: string;
    readonly issues: readonly z.core.$ZodIssue[];

    constructor(url: string, issues: readonly z.core.$ZodIssue[]) {
        super(`Unexpected response from ${url}.`);
        this.name = 'ApiContractError';
        this.url = url;
        this.issues = issues;
    }
}

async function send(method: Method, url: string, body: unknown, options: RequestOptions): Promise<unknown> {
    const response = await http.request<unknown>({
        method,
        url,
        data: body,
        ...(options.params === undefined ? {} : { params: options.params }),
        ...(options.signal === undefined ? {} : { signal: options.signal }),
    });

    return response.data;
}

function validated<S extends z.ZodType>(schema: S, url: string, data: unknown): z.output<S> {
    const result = schema.safeParse(data);

    if (!result.success) throw new ApiContractError(url, result.error.issues);

    return result.data;
}

export async function getJson<S extends z.ZodType>(
    url: string,
    schema: S,
    options: RequestOptions = {}
): Promise<z.output<S>> {
    return validated(schema, url, await send('get', url, undefined, options));
}

export async function sendJson<S extends z.ZodType>(
    method: Exclude<Method, 'get'>,
    url: string,
    body: unknown,
    schema: S,
    options: RequestOptions = {}
): Promise<z.output<S>> {
    return validated(schema, url, await send(method, url, body, options));
}

/** For endpoints that answer 204 or whose body the caller does not use. */
export async function sendWithoutBody(
    method: Exclude<Method, 'get'>,
    url: string,
    body?: unknown,
    options: RequestOptions = {}
): Promise<void> {
    await send(method, url, body, options);
}

/** The HTTP status of a failed request, or null for network and contract errors. */
export function responseStatus(error: unknown): number | null {
    if (!isRecord(error) || !isRecord(error.response)) return null;
    const { status } = error.response;

    return typeof status === 'number' ? status : null;
}

/** Panel envelope: `{ errors: [{ detail, meta: { source_field } }] }`, the first message per field. */
function panelFieldErrors(errors: readonly unknown[]): Record<string, string> {
    const fields: Record<string, string> = {};

    for (const entry of errors) {
        if (!isRecord(entry) || !isRecord(entry.meta)) continue;
        const { detail } = entry;
        const field = entry.meta.source_field;

        if (typeof field === 'string' && typeof detail === 'string' && !(field in fields)) fields[field] = detail;
    }

    return fields;
}

/** Laravel envelope: `{ errors: { field: [message] } }`, the first message per field. */
function laravelFieldErrors(errors: Readonly<Record<string, unknown>>): Record<string, string> {
    return Object.fromEntries(
        Object.entries(errors).flatMap(([field, messages]) => {
            const first: unknown = Array.isArray(messages) ? messages[0] : messages;

            return typeof first === 'string' ? [[field, first]] : [];
        })
    );
}

/**
 * The first message per field of a 422 body. Plasma's routes answer with the panel's envelope (an
 * array whose entries name their field in `meta.source_field`); Laravel's object envelope is read too.
 */
export function validationErrors(error: unknown): Readonly<Record<string, string>> {
    if (responseStatus(error) !== 422 || !isRecord(error) || !isRecord(error.response)) return {};
    const { data } = error.response;
    if (!isRecord(data)) return {};
    const { errors } = data;

    if (Array.isArray(errors)) return panelFieldErrors(errors);

    return isRecord(errors) ? laravelFieldErrors(errors) : {};
}

/** A message for a person: the panel's own wording for HTTP errors, a neutral one for contract errors. */
export function describeApiError(error: unknown): string {
    if (error instanceof ApiContractError) return 'The server sent a response this page cannot read. Try again later.';

    return httpErrorToHuman(error);
}
