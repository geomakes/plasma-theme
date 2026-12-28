import { responseStatus } from '../core/api/request';

function responseData(error: unknown): unknown {
    if (typeof error !== 'object' || error === null || !('response' in error)) return undefined;
    const response = error.response;

    return typeof response === 'object' && response !== null && 'data' in response ? response.data : undefined;
}

/** The first human message the panel put in an error body, or null when it sent none. */
function serverErrorMessage(error: unknown): string | null {
    const data = responseData(error);
    if (typeof data !== 'object' || data === null) return null;

    if ('errors' in data) {
        const { errors } = data;
        if (Array.isArray(errors)) {
            for (const entry of errors) {
                if (typeof entry !== 'object' || entry === null || !('detail' in entry)) continue;
                if (typeof entry.detail === 'string' && entry.detail.trim() !== '') return entry.detail;
            }
        } else if (typeof errors === 'object' && errors !== null) {
            for (const messages of Object.values(errors)) {
                const first: unknown = Array.isArray(messages) ? messages[0] : messages;
                if (typeof first === 'string' && first.trim() !== '') return first;
            }
        }
    }

    if ('message' in data && typeof data.message === 'string' && data.message.trim() !== '') return data.message;

    return null;
}

/**
 * A message for a failed file or trash call in the reader's language: the server's own reason when
 * it sent one (a name already exists, the trash is turned off…), otherwise the localized fallback.
 */
export function apiErrorMessage(error: unknown, fallback: string, permissionDenied: string): string {
    if (responseStatus(error) === 403) return permissionDenied;

    const server = serverErrorMessage(error);
    if (server !== null) return server;

    // A plain Error from the panel or a client check carries its own explanation; transport errors do not.
    if (error instanceof Error && error.name !== 'AxiosError' && error.message.trim() !== '') return error.message;

    return fallback;
}
