import { cn } from './cn';

/** Rotation in degrees of each straight tooth of the gear, around its centre. */
const TEETH = [-6.6, -42.5, -78.7, -115.1, -148.4, 178.9, 146.8, 117.5];

/**
 * The default Plasma logo: the white gear-G of Stitch `images/logo-gear-g.svg` on a primary tile, so
 * it reads in both schemes and follows the theme colour. `className` sets the tile's size and radius.
 * `src/assets/plasma-logo.svg` is the same drawing for the favicon.
 */
export function PlasmaMark({ className }: { readonly className?: string }) {
    return (
        <span
            className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary',
                className
            )}
            data-plasma-mark=''
        >
            <svg
                viewBox='190 190 500 500'
                className='h-3/4 w-3/4'
                fill='currentColor'
                aria-hidden='true'
                focusable='false'
            >
                <path d='M 503.47 369.32 Q 498.13 375.27 491.94 370.20 A 87 87 0 1 0 527.00 440.00 L 617.00 440.00 A 177 177 0 1 1 558.26 308.30 Z' />
                <rect x='430' y='386' width='232' height='86' rx='8' />
                <path
                    transform='translate(440 440) rotate(29.4)'
                    d='M -20 -216 Q -20 -224 -12 -224 L 30 -224 Q 38 -224 38 -216 L 38 -172.5 Q 38 -164 26 -164 L -12 -164 Q -20 -164 -20 -172 Z'
                />
                {TEETH.map((angle) => (
                    <rect
                        key={angle}
                        transform={`translate(440 440) rotate(${angle})`}
                        x='-29'
                        y='-224'
                        width='58'
                        height='60'
                        rx='8'
                    />
                ))}
            </svg>
        </span>
    );
}
