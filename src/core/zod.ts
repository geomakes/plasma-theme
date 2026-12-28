import { config } from 'zod';

/*
 * zod probes `new Function('')` before its first parse. The panel's CSP blocks it: zod recovers, but
 * Firefox logs a violation on every page. `jitless` skips the probe, so schemas import `z` from here.
 */
config({ jitless: true });

export { z } from 'zod';
