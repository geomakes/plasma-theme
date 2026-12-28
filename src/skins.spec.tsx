import { afterEach, describe, expect, test } from 'vitest';
import { Alert, Button, Input, NumberInput, Select, TextArea } from '@pterodactyl/sdk';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme } from '@pterodactyl/sdk/theme';
import type { ReactElement } from 'react';
import { skins } from './skins';

const themes = [defineTheme({ ui: skins })];
let rendered: RenderedView | undefined;

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

function classesOf(element: ReactElement, selector: string): readonly string[] {
    rendered?.unmount();
    rendered = renderWithTheme(element, { themes });
    const target = rendered.container.querySelector(selector);
    if (target === null) throw new Error(`Nothing matches ${selector}`);

    return [...target.classList];
}

describe('buttons', () => {
    test.each([
        ['primary', 'bg-primary', 'bg-card'],
        ['red', 'bg-destructive', 'bg-destructive/10'],
        ['green', 'bg-success', 'bg-success/10'],
        ['orange', 'bg-caution', 'bg-warning/10'],
        ['grey', 'bg-card', 'bg-card'],
    ] as const)('%s is filled as the main action and quiet as the secondary one', (color, filled, outlined) => {
        expect(classesOf(<Button color={color}>Go</Button>, 'button')).toContain(filled);

        const secondary = classesOf(
            <Button color={color} isSecondary>
                Go
            </Button>,
            'button'
        );
        expect(secondary).toContain(outlined);
        expect(secondary).toContain('border');
    });

    test.each([
        ['xsmall', 'h-8'],
        ['small', 'h-10'],
        ['large', 'h-11'],
        ['xlarge', 'h-12'],
    ] as const)('size %s has the %s control height', (size, height) => {
        expect(classesOf(<Button size={size}>Go</Button>, 'button')).toContain(height);
    });
});

describe('form controls', () => {
    const options = [{ value: 'a', label: 'A' }];

    test.each([
        ['Input', (error: boolean) => <Input $hasError={error} />, 'input'],
        ['TextArea', (error: boolean) => <TextArea $hasError={error} />, 'textarea'],
        ['NumberInput', (error: boolean) => <NumberInput $hasError={error} />, 'input'],
        [
            'Select',
            (error: boolean) => <Select options={options} value='a' onChange={() => undefined} hasError={error} />,
            '.border-border, .border-destructive',
        ],
    ])('%s turns its border red only while it has an error', (_name, control, selector) => {
        expect(classesOf(control(true), selector)).toContain('border-destructive');

        const valid = classesOf(control(false), selector);
        expect(valid).toContain('border-border');
        expect(valid).not.toContain('border-destructive');
    });
});

describe('alerts', () => {
    test.each([
        ['success', 'bg-success/10', 'text-success'],
        ['info', 'bg-secondary/60', 'text-muted-foreground'],
        ['warning', 'bg-warning/10', 'text-warning'],
        ['danger', 'bg-destructive/10', 'text-destructive'],
    ] as const)('%s has its own surface and icon tone', (type, surface, icon) => {
        expect(classesOf(<Alert type={type}>Message</Alert>, '.rounded-sm.border')).toContain(surface);
        expect(classesOf(<Alert type={type}>Message</Alert>, 'svg')).toContain(icon);
    });
});
