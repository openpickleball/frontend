import { SvelteMap } from 'svelte/reactivity';
import type { ReportState } from './copy.js';

/**
 * Final answers to a report in this visit, by account and what it is about: a match's code for a report
 * of its organizer, a club's code for one of the club. In memory only: a reload
 * forgets them, and a second report then gets the backend's 409. Keyed by the account too, so
 * one account never sees another's answer on a shared device.
 */
const states = new SvelteMap<string, ReportState>();

const key = (email: string, about: string) => `${email.toLowerCase()}|${about}`;

/** The answer for this page, or undefined when there is none yet. Reactive. */
export function reportStateOf(email: string | null, about: string): ReportState | undefined {
	return email ? states.get(key(email, about)) : undefined;
}

/**
 * Keep a final answer. A sent report stays sent: a later answer for the same page (a 409 from a
 * second send, since the first one made the report) never replaces it.
 */
export function rememberReportState(email: string, about: string, state: ReportState): void {
	const at = key(email, about);
	if (states.get(at) === 'sent') return;
	states.set(at, state);
}

/** Drop every answer. */
export function forgetReports(): void {
	states.clear();
}
