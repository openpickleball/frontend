import { onDestroy, untrack } from 'svelte';
import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import type { EventMatch, Match, OrganizerEvent } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { takeMatch } from './event-match-answers.js';
import { AccountChanged, findEventMatch, findOrganizerEvent } from './services.js';

export type LookupView =
	| { kind: 'loading' }
	/** `match` is null on a page that asks for none, or while two-factor is off. */
	| { kind: 'found'; event: OrganizerEvent; match: EventMatch | null }
	| { kind: 'missing'; what: 'event' | 'match' }
	| { kind: 'error'; what: 'event' | 'match'; code: string | null; error: AppErrorKind | null };

const LOADING: LookupView = { kind: 'loading' };

/**
 * An Event, and one of its matches when the page has one, for the page that creates this while it
 * initializes. There is no read of a single Event or of a single match for an organizer, so both
 * come from their lists.
 *
 * They belong to the account signed in now. A new address, another account, a sign-out, or a read
 * that finds no memberships clears them. For an account that is signed in, the lookup runs once it
 * is known to be a member, never before, so a non-member gets no organizer request or wording
 * here. A failed read of the memberships (empty, and marked to be read again) is not the member
 * leaving: the page stays, and a read that finds them again does not look the Event up afresh.
 * Display only: the backend decides who may read or change anything.
 */
export class EventLookup {
	#run = 0;
	#address: () => { event: string; match?: string };
	readonly #account = $derived(session.status === 'signed_in' ? session.email : null);
	/** The account and address the page is for now. Null when nobody is signed in. */
	readonly #key = $derived.by(() => {
		const { event, match } = this.#address();
		return this.#account === null ? null : `${this.#account}|${event}|${match ?? ''}`;
	});
	/** What the last lookup found, with the account and address it was for. */
	#shown = $state.raw<{ for: string | null; view: LookupView }>({ for: null, view: LOADING });

	/**
	 * What to show. What was found for another account or address is never in it, not even for the
	 * moment before the lookup starts again, so a page can build on it at once.
	 */
	get view(): LookupView {
		return this.#key !== null && this.#shown.for === this.#key ? this.#shown.view : LOADING;
	}

	constructor(address: () => { event: string; match?: string }) {
		this.#address = address;
		onDestroy(() => this.#run++);
		const member = $derived(session.isOrganizer);
		const readFailed = $derived(session.organizers !== null && session.organizersFailed);
		$effect(() => {
			const key = this.#key;
			const mayLoad = member;
			const keep = member || readFailed;
			// Untracked: the lookup reads the session, which must not start it again.
			untrack(() => {
				if (key !== null && key === this.#shown.for && keep) return;
				if (key !== null && mayLoad) {
					void this.load();
					return;
				}
				this.#run++;
				this.#shown = { for: null, view: LOADING };
			});
		});
	}

	load = async (): Promise<void> => {
		const mine = ++this.#run;
		const key = this.#key;
		const { event: eventCode, match: matchCode } = this.#address();
		this.#shown = { for: key, view: LOADING };
		// Taken now, so a page that is left before it shows the answer does not leave it for later.
		const kept = matchCode === undefined ? null : takeMatch(matchCode);
		let what: 'event' | 'match' = 'event';
		let next: LookupView;
		try {
			const event = await findOrganizerEvent(eventCode);
			if (mine !== this.#run) return;
			if (!event) next = { kind: 'missing', what };
			else if (matchCode === undefined || session.mfaEnrolled === false) {
				next = { kind: 'found', event, match: null };
			} else {
				what = 'match';
				const match = kept ?? (await findEventMatch(event.code, matchCode));
				next = match ? { kind: 'found', event, match } : { kind: 'missing', what };
			}
		} catch (error) {
			// An answer for an account that is gone is dropped. The effect above looks again once the
			// account signed in now is known, so the page does not stay loading.
			next =
				error instanceof AccountChanged
					? LOADING
					: {
							kind: 'error',
							what,
							code: isAppError(error) ? error.code : null,
							error: isAppError(error) ? error.kind : null
						};
		}
		if (mine === this.#run) this.#shown = { for: key, view: next };
	};

	/** Shows the match as a change's answer gives it, with the results file and label it has. */
	showMatch(match: Match): void {
		const { view } = this;
		if (view.kind !== 'found') return;
		const resultsFile = view.match?.resultsFile ?? null;
		const eventLabel = view.match?.eventLabel ?? '';
		this.#shown = {
			...this.#shown,
			view: { ...view, match: { ...match, resultsFile, eventLabel } }
		};
	}

	/** Reads the match again behind what is on screen, which stays when that fails. */
	async reread(): Promise<void> {
		const mine = this.#run;
		const { view } = this;
		const { for: key } = this.#shown;
		if (view.kind !== 'found' || !view.match) return;
		try {
			const match = await findEventMatch(view.event.code, view.match.code);
			if (mine !== this.#run) return;
			const next: LookupView = match ? { ...view, match } : { kind: 'missing', what: 'match' };
			this.#shown = { for: key, view: next };
		} catch {
			// The refusal that asked for this already says what happened.
		}
	}
}
