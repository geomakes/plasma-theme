import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { registerEditor } from './registerEditor';

vi.mock('./v2/ThemeEditorV2', () => ({ default: () => 'the editor' }));

test('registers the screen the manifest declares and loads the editor only when it opens', async () => {
    const register = vi.fn();

    registerEditor({ register } as unknown as Parameters<typeof registerEditor>[0]);

    expect(register).toHaveBeenCalledTimes(1);
    const [id, load] = register.mock.calls[0] as [string, () => Promise<{ default: () => unknown }>];
    expect(readFileSync('extension.json', 'utf8')).toContain(`"${id}"`);
    expect((await load()).default()).toBe('the editor');
});
