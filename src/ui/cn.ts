import { cn as mergeClasses } from '@pterodactyl/sdk/theme';

/*
 * The SDK's `cn` only knows Tailwind's own font sizes: it reads the Stitch type scale
 * (`text-label-sm`, `text-body-md`, …) as text colours and drops it when a real colour follows, so
 * the text falls back to the inherited 16px. This `cn` shows the scale to the merge as font sizes.
 */
const TYPE_SCALE =
    'headline-lg|headline-md|title-md|body-md|body-sm|label-lg|label-md|label-sm|mono-stat|mono-md|mono-sm';
const FONT_SIZE_HINT = 'length:plasma-';

const scaleClass = new RegExp(String.raw`(^|[\s:])text-(${TYPE_SCALE})(?=\s|$)`, 'g');
const hintedClass = new RegExp(String.raw`text-\[${FONT_SIZE_HINT}(${TYPE_SCALE})\]`, 'g');

/** Joins class names, the last of two conflicting utilities winning, with the Stitch type scale kept. */
export function cn(...classes: (string | false | null | undefined)[]): string {
    const hinted = classes.map((value) => (value ? value.replace(scaleClass, `$1text-[${FONT_SIZE_HINT}$2]`) : value));

    return mergeClasses(...hinted).replace(hintedClass, 'text-$1');
}
