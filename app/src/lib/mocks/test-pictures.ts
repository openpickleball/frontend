import { pictureSvg } from './mock-pictures.js';

/**
 * Made-up pictures for avatar component tests, from the mocks' generated shapes, never a photo or
 * a face. Both are data URLs, so a test asks no server for them. Test code only.
 */

/** Loads: a data URL, so the test needs no server. */
export const MADE_UP_PICTURE = `data:image/svg+xml,${encodeURIComponent(pictureSvg('P-TEST', 'm1', '128'))}`;

/**
 * Fails to load, as a picture that is gone does. It is a data URL that holds no image, so the browser
 * gives the error itself. An address on the dev server answers 404 too, but the first one of a run
 * waits until SvelteKit has started its server side, which can take seconds (frontend#1073).
 */
export const MISSING_PICTURE = 'data:image/png,not-an-image';
