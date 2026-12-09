import { pictureSvg } from './mock-pictures.js';

/**
 * Made-up pictures for avatar component tests, from the mocks' generated shapes, never a photo or
 * a face. Neither is an API route, so nothing goes to the dev proxy. Test code only.
 */

/** Loads: a data URL, so the test needs no server. */
export const MADE_UP_PICTURE = `data:image/svg+xml,${encodeURIComponent(pictureSvg('P-TEST', 'm1', '128'))}`;

/** Fails to load, like a picture URL that answers 404 after the picture was replaced. */
export const MISSING_PICTURE = '/made-up/missing-picture-128.png';
