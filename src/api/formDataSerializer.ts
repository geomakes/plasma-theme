/*
 * The one piece of the generated client's transport that `@pterodactyl/sdk/api` does not export:
 * the body serializer for multipart/form-data requests (the egg image upload). Same behaviour as
 * the generated `core/bodySerializer.gen.ts`, typed strictly.
 */

const serializePair = (data: FormData, key: string, value: unknown): void => {
    if (typeof value === 'string' || value instanceof Blob) {
        data.append(key, value);
    } else if (value instanceof Date) {
        data.append(key, value.toISOString());
    } else {
        data.append(key, JSON.stringify(value));
    }
};

export const formDataBodySerializer = {
    bodySerializer: (body: unknown): FormData => {
        const data = new FormData();
        if (typeof body !== 'object' || body === null) return data;

        for (const [key, value] of Object.entries(body)) {
            if (value === undefined || value === null) continue;
            if (Array.isArray(value)) {
                for (const item of value) serializePair(data, key, item);
            } else {
                serializePair(data, key, value);
            }
        }

        return data;
    },
};
