import { useT } from '../i18n';
import { cn } from '../ui/cn';
import type { LoginArtwork } from './loginGallery';

export interface PosterMarqueeProps {
    /** Three columns of cards (`artColumns`). */
    readonly columns: readonly (readonly LoginArtwork[])[];
    readonly className?: string | undefined;
}

/**
 * The tilted three-column marquee of the sign-in page. Columns one and three scroll up, column two
 * scrolls down; each set of cards is repeated once so the 32s loop is seamless. It has no
 * background of its own: the page shows between the cards, so the edge that fades (`LoginArt`) has
 * nothing to stand out against. The whole showcase is decorative and hidden from assistive tech.
 *
 * `plasma-marquee-*` (stitch-motion.css) already disables the animation under
 * `prefers-reduced-motion: reduce`.
 */
export function PosterMarquee({ columns, className }: PosterMarqueeProps) {
    const { t } = useT('login');

    return (
        <aside
            aria-label={t('games_showcase')}
            aria-hidden='true'
            className={cn('hidden lg:block lg:col-span-6 relative overflow-hidden min-h-screen', className)}
            data-plasma-marquee=''
        >
            <div className='absolute inset-0 -inset-y-32 -inset-x-12 grid grid-cols-3 gap-lg rotate-[16deg] scale-110'>
                {columns.map((column, columnIndex) => (
                    <div
                        key={columnIndex}
                        className={cn(
                            'flex flex-col gap-lg',
                            columnIndex === 1 ? 'plasma-marquee-down' : 'plasma-marquee-up'
                        )}
                        data-plasma-marquee-column={columnIndex + 1}
                    >
                        {[...column, ...column].map((card, index) => {
                            const duplicate = index >= column.length;

                            return (
                                <article
                                    key={`${card.id}-${index}`}
                                    className='relative rounded-lg overflow-hidden border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container shadow-sm dark:shadow-none aspect-[3/4] shrink-0'
                                    aria-hidden={duplicate || undefined}
                                    data-plasma-poster={card.id}
                                    data-plasma-poster-copy={duplicate || undefined}
                                >
                                    <img
                                        src={card.image}
                                        alt={duplicate ? '' : (card.name ?? '')}
                                        loading='lazy'
                                        decoding='async'
                                        className='w-full h-full object-cover'
                                    />
                                    {card.name !== null && (
                                        <div className='absolute inset-x-0 bottom-0 p-lg bg-gradient-to-t from-terminal/85 via-terminal/45 to-transparent'>
                                            <span className='font-title text-title-md text-on-terminal'>
                                                {card.name}
                                            </span>
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                ))}
            </div>
        </aside>
    );
}
