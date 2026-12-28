import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icon, type SymbolName } from '../icons';

/*
 * The folder kebab menu: a small local popover so its trigger, surface and items follow the
 * Stitch folder design exactly. It follows the menu-button pattern: the trigger advertises
 * `aria-haspopup="menu"` and `aria-expanded`, opening moves focus into the items, arrow keys,
 * Home and End move between them, and outside press, Escape, Tab or choosing an item closes it.
 * Escape returns focus to the kebab; choosing an item hands focus to whatever the action opens.
 */

export interface FolderMenuItem {
    readonly key: string;
    readonly icon: SymbolName;
    readonly label: string;
    readonly danger?: boolean;
    /** Draw the divider above this item. */
    readonly divided?: boolean;
    readonly onClick: () => void;
}

export interface FolderMenuProps {
    /** Accessible name of the kebab, its menu and the whole action group. */
    readonly label: string;
    readonly items: readonly FolderMenuItem[];
}

const TRIGGER =
    'plasma-folder-menu-btn folder-menu-btn inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change ease-state-change';
const MENU =
    'folder-menu absolute right-0 top-full mt-xs w-44 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-xs z-30 flex flex-col gap-0.5';
const ITEM =
    'plasma-folder-menu-item folder-menu-item flex items-center gap-sm w-full px-sm py-xs rounded-sm text-left font-label text-label-sm focus-visible:outline-none transition-colors duration-state-change ease-state-change';
const ITEM_NEUTRAL =
    'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high focus-visible:bg-light-surface-container-high dark:focus-visible:bg-dark-surface-container-high';
// Stitch colours the danger item with the error role on both themes; dark-error (#dc2626) on the
// dark surface container is 3.72:1 at 12px, so dark uses the lighter primary-text red (6.52:1).
const ITEM_DANGER =
    'text-light-error dark:text-dark-primary-text hover:bg-light-error/10 dark:hover:bg-dark-error/10 focus-visible:bg-light-error/10 dark:focus-visible:bg-dark-error/10';
const SEPARATOR = 'my-0.5 border-t border-light-outline/60 dark:border-dark-outline/60';

export function FolderMenu({ label, items }: FolderMenuProps) {
    const menuId = useId();
    const [open, setOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const focusLastOnOpen = useRef(false);

    const menuItems = (): HTMLButtonElement[] =>
        Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

    useEffect(() => {
        if (!open) return;
        const buttons = menuItems();
        const initial = focusLastOnOpen.current ? buttons.at(-1) : buttons[0];
        focusLastOnOpen.current = false;
        initial?.focus();

        // Listen on the document so the menu also closes when focus moved elsewhere before a click.
        const onOutside = (event: Event): void => {
            if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
        };
        const onEscape = (event: globalThis.KeyboardEvent): void => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            setOpen(false);
            triggerRef.current?.focus();
        };
        document.addEventListener('mousedown', onOutside);
        document.addEventListener('touchstart', onOutside);
        document.addEventListener('keydown', onEscape);
        return () => {
            document.removeEventListener('mousedown', onOutside);
            document.removeEventListener('touchstart', onOutside);
            document.removeEventListener('keydown', onEscape);
        };
    }, [open]);

    const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
        if (event.key === 'Tab') {
            setOpen(false);
            return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const buttons = menuItems();
        if (buttons.length === 0) return;
        event.preventDefault();
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        let next: number;
        if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = buttons.length - 1;
        else if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % buttons.length;
        else next = current <= 0 ? buttons.length - 1 : current - 1;
        buttons[next]?.focus();
    };

    return (
        <div ref={wrapperRef} className='relative flex items-center gap-xs shrink-0'>
            <button
                ref={triggerRef}
                type='button'
                className={TRIGGER}
                aria-label={label}
                aria-haspopup='menu'
                aria-expanded={open}
                aria-controls={menuId}
                onClick={() => setOpen((wasOpen) => !wasOpen)}
                onKeyDown={(event) => {
                    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                    event.preventDefault();
                    focusLastOnOpen.current = event.key === 'ArrowUp';
                    setOpen(true);
                }}
            >
                <Icon name='more_horiz' className='text-title-md' />
            </button>
            <div
                ref={menuRef}
                id={menuId}
                role='menu'
                aria-label={label}
                tabIndex={-1}
                hidden={!open}
                className={open ? MENU : `${MENU} hidden`}
                onKeyDown={onMenuKeyDown}
            >
                {items.map((item) => (
                    <Fragment key={item.key}>
                        {item.divided === true && <div role='separator' className={SEPARATOR} />}
                        <button
                            type='button'
                            role='menuitem'
                            tabIndex={-1}
                            className={item.danger === true ? `${ITEM} ${ITEM_DANGER}` : `${ITEM} ${ITEM_NEUTRAL}`}
                            onClick={() => {
                                setOpen(false);
                                item.onClick();
                            }}
                        >
                            <Icon
                                name={item.icon}
                                className={`text-body-md shrink-0 ${
                                    item.danger === true
                                        ? 'text-light-error dark:text-dark-primary-text'
                                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                }`}
                            />
                            <span>{item.label}</span>
                        </button>
                    </Fragment>
                ))}
            </div>
        </div>
    );
}
