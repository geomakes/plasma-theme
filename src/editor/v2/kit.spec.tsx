import { cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
    CardAction,
    ColorSetting,
    EditorCard,
    FieldWrap,
    ReorderList,
    SelectSetting,
    SliderSetting,
    TextAreaSetting,
    TextSetting,
    ToggleSetting,
    type ReorderEntry,
} from './kit';
import { enter, fieldValue } from './testSupport';

afterEach(() => cleanup());

describe('EditorCard', () => {
    test('shows its title, hint and action in the header', () => {
        const onClick = vi.fn();
        render(
            <EditorCard title='Colours' hint='Both schemes' action={<CardAction onClick={onClick}>Add</CardAction>}>
                <p>Body</p>
            </EditorCard>
        );

        expect(screen.getByRole('heading', { level: 2, name: 'Colours' })).not.toBeNull();
        expect(screen.getByText('Both schemes')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Add' }));
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    test('has no header without a title or action, and no heading with only an action', () => {
        const { container, rerender } = render(<EditorCard>Only the body</EditorCard>);
        expect(container.querySelector('section')?.innerHTML).toBe('Only the body');

        rerender(<EditorCard action={<CardAction onClick={vi.fn()}>Add</CardAction>}>Body</EditorCard>);
        expect(screen.queryByRole('heading')).toBeNull();
        expect(screen.getByRole('button', { name: 'Add' })).not.toBeNull();
    });
});

describe('FieldWrap', () => {
    test('an inline field shows its label, help and control in a row the search can find', () => {
        const { rerender } = render(
            <FieldWrap inline fieldKey='trash' label='Trash' help='Keeps deleted files'>
                <button type='button'>Change</button>
            </FieldWrap>
        );

        const row = document.getElementById('plasma-editor-field-trash') as HTMLElement;
        expect(within(row).getByText('Trash')).not.toBeNull();
        expect(within(row).getByText('Keeps deleted files')).not.toBeNull();
        expect(within(row).getByRole('button', { name: 'Change' })).not.toBeNull();

        rerender(
            <FieldWrap inline label='Trash'>
                <span>Control</span>
            </FieldWrap>
        );
        expect(screen.queryByText('Keeps deleted files')).toBeNull();
        expect(document.getElementById('plasma-editor-field-trash')).toBeNull();
    });

    test('a field without a key labels nothing it does not own', () => {
        render(
            <FieldWrap label='Free' help='Explains it'>
                <span>Control</span>
            </FieldWrap>
        );

        expect(screen.getByText('Free').getAttribute('for')).toBeNull();
        expect(screen.getByText('Explains it')).not.toBeNull();
    });
});

describe('the setting fields', () => {
    test('text, text area and select report what was typed or chosen', () => {
        const onText = vi.fn();
        const onArea = vi.fn();
        const onSelect = vi.fn();
        render(
            <>
                <TextSetting fieldKey='name' label='Name' value='old' maxLength={5} onChange={onText} />
                <TextAreaSetting fieldKey='paths' label='Paths' help='One per line' value='a' onChange={onArea} />
                <SelectSetting
                    fieldKey='size'
                    label='Size'
                    value='s'
                    options={[
                        { value: 's', label: 'Small' },
                        { value: 'l', label: 'Large' },
                    ]}
                    onChange={onSelect}
                />
            </>
        );

        expect(fieldValue('Name')).toBe('old');
        expect(screen.getByLabelText('Name').getAttribute('maxlength')).toBe('5');
        enter('Name', 'new');
        expect(onText).toHaveBeenCalledWith('new');
        expect(screen.getByText('One per line')).not.toBeNull();
        enter('Paths', 'a\nb');
        expect(onArea).toHaveBeenCalledWith('a\nb');
        enter('Size', 'l');
        expect(onSelect).toHaveBeenCalledWith('l');
    });

    test('a switch reports the opposite of its state', () => {
        const onChange = vi.fn();
        const { rerender } = render(<ToggleSetting fieldKey='on' label='On' checked onChange={onChange} />);

        expect(screen.getByRole('switch', { name: 'On' }).getAttribute('aria-checked')).toBe('true');
        fireEvent.click(screen.getByRole('switch', { name: 'On' }));
        expect(onChange).toHaveBeenLastCalledWith(false);

        rerender(<ToggleSetting fieldKey='on' label='On' checked={false} onChange={onChange} />);
        fireEvent.click(screen.getByRole('switch', { name: 'On' }));
        expect(onChange).toHaveBeenLastCalledWith(true);
    });

    test('a slider reports a number and shows the value with its unit', () => {
        const onChange = vi.fn();
        const { rerender } = render(
            <SliderSetting fieldKey='r' label='Radius' value={8} min={0} max={24} unit='px' onChange={onChange} />
        );

        expect(screen.getByText('8px')).not.toBeNull();
        enter('Radius', '20');
        expect(onChange).toHaveBeenCalledWith(20);

        rerender(<SliderSetting fieldKey='r' label='Radius' value={8} min={0} max={24} onChange={onChange} />);
        expect(screen.getByText('8')).not.toBeNull();
    });

    test('a colour is edited with the picker or as text; the picker falls back to black for other notations', () => {
        const onChange = vi.fn();
        const { rerender } = render(<ColorSetting fieldKey='c' label='Accent' value='#aabbcc' onChange={onChange} />);

        expect(fieldValue('Accent colour picker')).toBe('#aabbcc');
        enter('Accent colour picker', '#112233');
        expect(onChange).toHaveBeenLastCalledWith('#112233');
        fireEvent.change(screen.getByRole('textbox', { name: 'Accent' }), { target: { value: 'oklch(1 0 0)' } });
        expect(onChange).toHaveBeenLastCalledWith('oklch(1 0 0)');

        rerender(<ColorSetting fieldKey='c' label='Accent' value='oklch(1 0 0)' onChange={onChange} />);
        expect(fieldValue('Accent colour picker')).toBe('#000000');
        expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Accent' }).value).toBe('oklch(1 0 0)');
    });

    test('a neutral card action looks different from the primary one', () => {
        render(
            <>
                <CardAction onClick={vi.fn()}>Primary</CardAction>
                <CardAction tone='neutral' onClick={vi.fn()}>
                    Neutral
                </CardAction>
            </>
        );

        expect(screen.getByRole('button', { name: 'Primary' }).className).toContain('text-light-primary');
        expect(screen.getByRole('button', { name: 'Neutral' }).className).not.toContain('text-light-primary');
    });
});

describe('ReorderList', () => {
    const entries: readonly ReorderEntry[] = [
        { id: 'a', label: 'Alpha', trailing: '#1' },
        { id: 'b', label: 'Beta', trailing: 'Off', trailingClass: 'text-custom', checked: false },
        { id: 'c', label: 'Gamma', checked: true },
    ];

    const row = (label: string) => screen.getByText(label).closest('li') as HTMLElement;
    const dataTransfer = () => ({ effectAllowed: 'none', setData: vi.fn() });

    function renderList(onToggle?: (id: string, checked: boolean) => void) {
        const onChange = vi.fn();
        render(
            <ReorderList
                ariaLabel='Order'
                entries={entries}
                onChange={onChange}
                {...(onToggle === undefined ? {} : { onToggle })}
            />
        );

        return onChange;
    }

    test('the up and down buttons move an entry one place and stop at the ends', () => {
        const onChange = renderList();

        fireEvent.click(screen.getByRole('button', { name: 'Move Beta up' }));
        expect(onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);
        fireEvent.click(screen.getByRole('button', { name: 'Move Beta down' }));
        expect(onChange).toHaveBeenLastCalledWith(['a', 'c', 'b']);
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Move Alpha up' }).disabled).toBe(true);
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Move Gamma down' }).disabled).toBe(true);
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Move Alpha down' }).disabled).toBe(false);
    });

    test('dropping an entry on another gives it that place, in both directions', () => {
        const onChange = renderList();

        const transfer = dataTransfer();
        fireEvent.dragStart(row('Alpha'), { dataTransfer: transfer });
        expect(transfer.setData).toHaveBeenCalledWith('text/plain', 'a');
        fireEvent.drop(row('Gamma'));
        expect(onChange).toHaveBeenLastCalledWith(['b', 'c', 'a']);

        fireEvent.dragStart(row('Gamma'), { dataTransfer: dataTransfer() });
        fireEvent.drop(row('Alpha'));
        expect(onChange).toHaveBeenLastCalledWith(['c', 'a', 'b']);
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    test('marks the dragged row and the row under it, and clears both when the drag ends', () => {
        const onChange = renderList();

        fireEvent.dragStart(row('Alpha'), { dataTransfer: dataTransfer() });
        const over = createEvent.dragOver(row('Beta'));
        fireEvent(row('Beta'), over);
        expect(over.defaultPrevented).toBe(true);
        expect(row('Alpha').className).toContain('opacity-60');
        expect(row('Beta').className).toContain('border-light-primary');
        expect(row('Gamma').className).not.toContain('border-light-primary');

        fireEvent.dragEnd(row('Alpha'));
        expect(row('Alpha').className).not.toContain('opacity-60');
        expect(row('Beta').className).not.toContain('border-light-primary');
        expect(onChange).not.toHaveBeenCalled();
    });

    test('dropping an entry on itself, or something that is not an entry, changes nothing', () => {
        const onChange = renderList();

        fireEvent.dragOver(row('Beta'));
        expect(row('Beta').className).not.toContain('border-light-primary');
        fireEvent.drop(row('Beta'));

        fireEvent.dragStart(row('Alpha'), { dataTransfer: dataTransfer() });
        fireEvent.dragOver(row('Alpha'));
        fireEvent.drop(row('Alpha'));
        expect(row('Alpha').className).not.toContain('opacity-60');
        expect(onChange).not.toHaveBeenCalled();
    });

    test('shows the status text and a switch only for the entries that have them', () => {
        const onToggle = vi.fn();
        renderList(onToggle);

        expect(within(row('Alpha')).getByText('#1')).not.toBeNull();
        expect(within(row('Beta')).getByText('Off').className).toContain('text-custom');
        expect(within(row('Alpha')).queryByRole('switch')).toBeNull();
        fireEvent.click(screen.getByRole('switch', { name: 'Show Beta' }));
        expect(onToggle).toHaveBeenLastCalledWith('b', true);
        fireEvent.click(screen.getByRole('switch', { name: 'Show Gamma' }));
        expect(onToggle).toHaveBeenLastCalledWith('c', false);
    });

    test('a switch without a toggle handler does not reorder the list', () => {
        const onChange = renderList();

        fireEvent.click(screen.getByRole('switch', { name: 'Show Gamma' }));
        expect(onChange).not.toHaveBeenCalled();
        expect(screen.getByRole('switch', { name: 'Show Gamma' }).getAttribute('aria-checked')).toBe('true');
    });
});
