import type { Page } from '@playwright/test';

/** How long nothing may move before the page counts as still. */
const STILL_MS = 400;

/**
 * Waits until the panel's loading bar is gone and no colour or opacity has changed for a moment. Data
 * that arrives late enables buttons and starts new transitions, so one quiet instant is not enough.
 */
export async function settle(page: Page): Promise<void> {
    await page.waitForFunction(
        (still) => {
            const state = window as Window & { plasmaStillSince?: number };
            const moving =
                document.querySelector('[data-ui="progress-bar"][data-variant="page"] > *') !== null ||
                document.getAnimations().some((animation) => animation instanceof CSSTransition);
            if (moving || state.plasmaStillSince === undefined) state.plasmaStillSince = performance.now();

            return performance.now() - state.plasmaStillSince >= still;
        },
        STILL_MS,
        { polling: 50 }
    );
    await page.evaluate(() => {
        delete (window as Window & { plasmaStillSince?: number }).plasmaStillSince;
    });
}
