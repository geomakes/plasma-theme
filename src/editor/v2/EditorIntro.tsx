import { useEffect, useState } from 'react';
import { useEditorReady } from './editorReady';
import IntroSplash from './IntroSplash';

/** Long enough for the whole drawing of the mark, its name and the subtitle. */
const PLAY_MS = 2500;
const LEAVE_MS = 420;
/** An editor that cannot load must not stay behind the animation: the panel's error is under it. */
const GIVE_UP_MS = 10_000;

const REDUCED_PLAY_MS = 250;
const REDUCED_LEAVE_MS = 80;

function prefersReducedMotion(): boolean {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The Theme Editor's opening. The shell draws it from its first frame on the editor's address, before
 * the editor's code has arrived: drawn by the editor, it came after a moment of the empty admin page.
 * It fades out when it has played and the editor under it is ready.
 */
export function EditorIntro() {
    const ready = useEditorReady();
    const [reduced] = useState(prefersReducedMotion);
    const [phase, setPhase] = useState<'playing' | 'played' | 'leaving' | 'gone'>('playing');

    useEffect(() => {
        const played = window.setTimeout(() => setPhase('played'), reduced ? REDUCED_PLAY_MS : PLAY_MS);
        const giveUp = window.setTimeout(
            () => setPhase((current) => (current === 'gone' ? current : 'leaving')),
            GIVE_UP_MS
        );

        return () => {
            window.clearTimeout(played);
            window.clearTimeout(giveUp);
        };
    }, [reduced]);

    useEffect(() => {
        if (phase === 'played' && ready) setPhase('leaving');
        if (phase !== 'leaving') return undefined;
        const gone = window.setTimeout(() => setPhase('gone'), reduced ? REDUCED_LEAVE_MS : LEAVE_MS);

        return () => window.clearTimeout(gone);
    }, [phase, ready, reduced]);

    return phase === 'gone' ? null : <IntroSplash leaving={phase === 'leaving'} />;
}
