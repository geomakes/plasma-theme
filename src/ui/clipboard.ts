/**
 * Copies text with the async Clipboard API, falling back to a hidden textarea where the API is missing
 * (plain-http panels are not a secure context). Resolves false when neither path worked.
 */
export async function copyText(text: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);

            return true;
        } catch {
            // Permission denied or document not focused: try the legacy path below.
        }
    }

    return copyWithSelection(text);
}

function copyWithSelection(text: string): boolean {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    field.select();

    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        field.remove();
    }
}
