import { SvelteMap } from 'svelte/reactivity';
import type { ReportState } from './copy.js';

/**
 * Final answers to a report in this visit, by account and match code. In memory only: a reload
 * forgets them, and a second report then gets the backend's 409. Keyed by the account too, so
 * one account never sees another's answer on a shared device.
 */
const states = new SvelteMap<string, ReportState>();

const key = (email: string, matchCode: string) => `${email.toLowerCase()}|${matchCode}`;

/** The answer for this match, or undefined when there is none yet. Reactive. */
export function reportStateOf(email: string | null, matchCode: string): ReportState | undefined {
	return email ? states.get(key(email, matchCode)) : undefined;
}

export function rememberReportState(email: string, matchCode: string, state: ReportState): void {
	states.set(key(email, matchCode), state);
}

/** Drop every answer. */
export function forgetReports(): void {
	states.clear();
}
