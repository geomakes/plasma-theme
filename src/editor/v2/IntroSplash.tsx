/*
 * Theme Editor intro splash — the Stitch "Intro Splash" screen (plasma-theme-editor-intro-v2):
 * the GEOMAKES gear-G mark draws itself (arc, crossbar, nine teeth), the wordmark letters rise
 * in, the accent line grows and "Plasma Theme Editor" fades in over the organic blob stage.
 * It plays once when the editor mounts and then reveals the editor underneath.
 *
 * All motion lives in intro-splash.css and is disabled under prefers-reduced-motion.
 */

/**
 * A liquid glow: soft lights that drift apart and together at their own pace, so the outline they
 * make keeps changing. Each one is a gradient drawn once and then only moved.
 */
function Glow({ className, delay }: { readonly className: string; readonly delay?: string }) {
    return (
        <div className={className} style={delay === undefined ? undefined : { animationDelay: delay }}>
            <span className='glow-lobe glow-lobe-1' />
            <span className='glow-lobe glow-lobe-2' />
            <span className='glow-lobe glow-lobe-3' />
        </div>
    );
}

export default function IntroSplash({ leaving = false }: { readonly leaving?: boolean }) {
    return (
        <div
            id='plasma-intro-stage'
            className={`plasma-intro relative z-[100] flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-light-surface p-xl text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface${leaving ? ' plasma-intro-leave' : ''}`}
            role='status'
            aria-label='Opening the Plasma Theme Editor'
            data-plasma-intro=''
        >
            {/* Organic animated background layer */}
            <div className='pointer-events-none absolute inset-0 overflow-hidden' aria-hidden='true'>
                <div className='absolute top-1/2 left-1/2 h-[920px] w-[920px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.14)_0%,rgba(125,211,252,0.05)_42%,transparent_72%)]' />

                <Glow className='anim-blob-a absolute top-1/2 left-1/2 h-[940px] w-[940px] -translate-x-1/2 -translate-y-1/2 text-light-primary/25 dark:text-dark-primary/25' />
                <Glow className='anim-blob-b absolute top-1/2 left-1/2 -mt-[80px] -ml-[80px] h-[800px] w-[800px] -translate-x-1/3 -translate-y-1/3 text-light-secondary/25 dark:text-dark-secondary/20' />
                <Glow
                    className='anim-blob-a absolute top-1/3 left-1/4 -mt-[80px] -ml-[80px] h-[580px] w-[580px] text-light-primary/10 dark:text-dark-primary/10'
                    delay='-4s'
                />

                {/* Floating organic light motes */}
                <span
                    className='anim-mote absolute top-[32%] left-[28%] h-1.5 w-1.5 rounded-full bg-light-primary/60 blur-[1px] dark:bg-dark-primary-text/60'
                    style={{ animationDelay: '0.2s' }}
                />
                <span
                    className='anim-mote absolute top-[64%] left-[22%] h-1 w-1 rounded-full bg-light-secondary/60 dark:bg-dark-secondary/60'
                    style={{ animationDelay: '1.4s' }}
                />
                <span
                    className='anim-mote absolute top-[26%] right-[26%] h-1.5 w-1.5 rounded-full bg-light-secondary/50 blur-[1px] dark:bg-dark-secondary/50'
                    style={{ animationDelay: '2.1s' }}
                />
                <span
                    className='anim-mote absolute top-[68%] right-[24%] h-1 w-1 rounded-full bg-light-primary/70 dark:bg-dark-primary-text/70'
                    style={{ animationDelay: '0.8s' }}
                />
                <span
                    className='anim-mote absolute top-[46%] left-[18%] h-1 w-1 rounded-full bg-light-on-surface/40 dark:bg-dark-on-surface/40'
                    style={{ animationDelay: '3.1s' }}
                />
                <span
                    className='anim-mote absolute top-[42%] right-[19%] h-1.5 w-1.5 rounded-full bg-light-primary/50 blur-[1px] dark:bg-dark-primary/50'
                    style={{ animationDelay: '2.7s' }}
                />

                {/* Subtle radial dot matrix + edge vignette */}
                <div className='absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(243,244,246,0.2)_1px,transparent_1px)] opacity-20 [background-size:28px_28px]' />
                <div className='absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_22%,rgba(11,13,16,0.9)_100%)]' />
            </div>

            {/* Center: self-animated Geomakes mark, wordmark and subtitle */}
            <div className='relative z-10 flex flex-col items-center justify-center gap-lg'>
                <div className='relative flex h-[420px] w-[420px] items-center justify-center'>
                    <div className='anim-ripple-1 pointer-events-none absolute top-1/2 left-1/2 -mt-[230px] -ml-[230px] h-[460px] w-[460px] rounded-full border border-light-primary/20 dark:border-dark-primary/20' />
                    <div className='anim-ripple-2 pointer-events-none absolute top-1/2 left-1/2 -mt-[230px] -ml-[230px] h-[460px] w-[460px] rounded-full border border-light-secondary/15 dark:border-dark-secondary/15' />
                    <div className='anim-logo-breathe relative flex h-full w-full items-center justify-center'>
                        <div className='gear-halo' aria-hidden='true' />
                        <svg
                            viewBox='190 190 500 500'
                            className='h-full w-full overflow-visible select-none'
                            role='img'
                            aria-label='Geomakes Logo'
                        >
                            <path
                                className='g-arc-draw'
                                d='M 528 342 A 132 132 0 1 0 572 440'
                                fill='none'
                                stroke='#FFFFFF'
                                strokeWidth='90'
                                strokeLinecap='butt'
                            />
                            <rect
                                className='g-crossbar-grow'
                                x='430'
                                y='386'
                                width='232'
                                height='86'
                                rx='8'
                                fill='#FFFFFF'
                            />
                            <g fill='#FFFFFF'>
                                <g transform='translate(440 440) rotate(29.4)'>
                                    <path
                                        className='g-tooth g-tooth-1'
                                        d='M -20 -223.5 Q -20 -231.5 -12 -231.5 L 30 -231.5 Q 38 -231.5 38 -223.5 L 38 -173.5 L 26 -163.5 L -12 -163.5 Q -20 -163.5 -20 -171.5 Z'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(-6.5)'>
                                    <rect
                                        className='g-tooth g-tooth-2'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(-42.5)'>
                                    <rect
                                        className='g-tooth g-tooth-3'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(-79.0)'>
                                    <rect
                                        className='g-tooth g-tooth-4'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(-115.5)'>
                                    <rect
                                        className='g-tooth g-tooth-5'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(-148.5)'>
                                    <rect
                                        className='g-tooth g-tooth-6'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(-179.0)'>
                                    <rect
                                        className='g-tooth g-tooth-7'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(146.5)'>
                                    <rect
                                        className='g-tooth g-tooth-8'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                                <g transform='translate(440 440) rotate(116.0)'>
                                    <rect
                                        className='g-tooth g-tooth-9'
                                        x='-29'
                                        y='-232'
                                        width='58'
                                        height='68'
                                        rx='8'
                                    />
                                </g>
                            </g>
                        </svg>
                    </div>
                </div>

                <div className='flex flex-col items-center gap-sm text-center'>
                    <h1
                        className='font-headline text-5xl font-bold tracking-widest text-light-on-surface uppercase dark:text-dark-on-surface'
                        aria-label='GEOMAKES'
                    >
                        <span className='brand-letter bl-1'>G</span>
                        <span className='brand-letter bl-2'>E</span>
                        <span className='brand-letter bl-3'>O</span>
                        <span className='brand-letter bl-4'>M</span>
                        <span className='brand-letter bl-5'>A</span>
                        <span className='brand-letter bl-6'>K</span>
                        <span className='brand-letter bl-7'>E</span>
                        <span className='brand-letter bl-8'>S</span>
                    </h1>
                    <div className='anim-accent-line h-0.5 w-20 rounded-full bg-light-primary dark:bg-dark-primary' />
                    <p className='anim-subtitle-text font-body text-title-md text-balance text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        Plasma Theme Editor
                    </p>
                </div>
            </div>
        </div>
    );
}
