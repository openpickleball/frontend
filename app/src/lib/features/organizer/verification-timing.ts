/**
 * The checks run in the background, so the request is read again after Check again, and after it
 * is sent: this long apart, at most this many times.
 */
export const RECHECK_DELAY_MS = 1500;
export const RECHECK_READS = 3;
