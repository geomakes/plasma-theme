import { Skeleton } from '../ui/Skeleton';

/** The card's shape while the page model loads; decorative, so the grid is one announced region. */
export function ServerCardSkeleton() {
    return (
        <div
            aria-hidden='true'
            className='relative overflow-hidden h-full rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline flex flex-col justify-between'
        >
            <div className='p-xl pb-lg flex flex-col gap-lg'>
                <div className='flex items-start justify-between gap-md'>
                    <div className='flex flex-col gap-xs min-w-0'>
                        <Skeleton className='h-5 w-36 rounded-sm' />
                        <Skeleton className='h-4 w-28 rounded-sm' />
                    </div>
                    <Skeleton className='h-4 w-14 rounded-sm' />
                </div>
                <div className='grid grid-cols-3 gap-lg'>
                    {[0, 1, 2].map((index) => (
                        <div key={index} className='flex flex-col gap-xs'>
                            <Skeleton className='h-4 w-10 rounded-sm' />
                            <Skeleton className='h-6 w-16 rounded-sm' />
                            <Skeleton className='h-4 w-20 rounded-sm' />
                            <Skeleton className='mt-xs h-1 w-full rounded-full' />
                        </div>
                    ))}
                </div>
            </div>
            <div className='px-xl py-sm border-t border-light-outline dark:border-dark-outline flex items-center justify-between gap-md'>
                <div className='flex items-center gap-xs'>
                    <Skeleton className='h-8 w-8 rounded-sm' />
                    <Skeleton className='h-8 w-8 rounded-sm' />
                    <Skeleton className='h-8 w-8 rounded-sm' />
                </div>
                <Skeleton className='h-4 w-24 rounded-sm' />
            </div>
        </div>
    );
}
