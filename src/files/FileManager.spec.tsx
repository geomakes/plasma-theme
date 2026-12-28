import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { createEvent, fireEvent, screen } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type FileManagerPermissions } from '@pterodactyl/sdk/theme';
import { filesViews } from './index';
import { makeActions, managerModel, resolved } from './testSupport';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group), intlLocale };
});

const themes = [defineTheme({ views: filesViews })];
let rendered: RenderedView | undefined;

beforeAll(async () => {
    await preloadTheme(themes);
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

const WRITABLE: FileManagerPermissions = { create: true, update: true, delete: true, archive: true };

function renderDropZone(permissions = WRITABLE, upload = vi.fn(resolved)) {
    const model = managerModel({ permissions, actions: makeActions({ upload }) });
    rendered = renderView('server.files.manager', { themes, model });
    const zone = rendered.container.querySelector('[data-plasma-files]');
    if (zone === null) throw new Error('The file manager is not rendered');

    return { zone, upload };
}

const files = () => ({ types: ['Files'], files: [new File(['x'], 'world.zip')], dropEffect: 'none' });
const overlay = () => screen.queryByText('Drop files to upload');

describe('dropping files on the manager', () => {
    test('shows the drop overlay until the drag leaves the outermost element', () => {
        const { zone } = renderDropZone();
        const dataTransfer = files();

        fireEvent.dragEnter(zone, { dataTransfer });
        fireEvent.dragEnter(screen.getByRole('tabpanel'), { dataTransfer });
        fireEvent.dragLeave(screen.getByRole('tabpanel'), { dataTransfer });
        expect(overlay()).not.toBeNull();

        fireEvent.dragLeave(zone, { dataTransfer });
        expect(overlay()).toBeNull();
    });

    test('accepts the drag as a copy and uploads what is dropped', () => {
        const { zone, upload } = renderDropZone();
        const dataTransfer = files();

        fireEvent.dragEnter(zone, { dataTransfer });
        const over = createEvent.dragOver(zone, { dataTransfer });
        fireEvent(zone, over);
        expect(over.defaultPrevented).toBe(true);
        expect(dataTransfer.dropEffect).toBe('copy');

        const drop = createEvent.drop(zone, { dataTransfer });
        fireEvent(zone, drop);
        expect(drop.defaultPrevented).toBe(true);
        expect(upload).toHaveBeenCalledExactlyOnceWith(dataTransfer);
        expect(overlay()).toBeNull();

        // The drop ended the previous drag completely: one enter and one leave balance again.
        fireEvent.dragEnter(zone, { dataTransfer });
        expect(overlay()).not.toBeNull();
        fireEvent.dragLeave(zone, { dataTransfer });
        expect(overlay()).toBeNull();
    });

    test('an upload the panel refuses leaves the manager usable', async () => {
        const upload = vi.fn().mockRejectedValue(new Error('Folders cannot be uploaded.'));
        const { zone } = renderDropZone(WRITABLE, upload);

        fireEvent.drop(zone, { dataTransfer: files() });

        await expect(upload.mock.results[0]?.value).rejects.toThrow('Folders cannot be uploaded.');
        expect(overlay()).toBeNull();
        expect(screen.getByRole('tabpanel')).not.toBeNull();
    });

    test.each([
        ['dragged text', WRITABLE, { ...files(), types: ['text/plain'] }],
        ['a user who cannot create', { ...WRITABLE, create: false }, files()],
        ['a user who cannot update', { ...WRITABLE, update: false }, files()],
    ])('ignores %s', (_case, permissions, dataTransfer) => {
        const { zone, upload } = renderDropZone(permissions);

        fireEvent.dragEnter(zone, { dataTransfer });
        expect(overlay()).toBeNull();
        for (const event of [
            createEvent.dragOver(zone, { dataTransfer }),
            createEvent.dragLeave(zone, { dataTransfer }),
            createEvent.drop(zone, { dataTransfer }),
        ]) {
            fireEvent(zone, event);
            expect(event.defaultPrevented, event.type).toBe(false);
        }
        expect(upload).not.toHaveBeenCalled();
    });
});
