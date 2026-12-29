import { toAppError, type AppError } from '#lib/api/index.js';
import type { SameAccount } from '#lib/features/auth/index.js';
import { isUnclear } from '#lib/features/organizer/index.js';
import type { ClubView, HomeClub } from './club-view.svelte.js';
import {
	CLUB_LIMIT_TEXT,
	HOME_CLUB_REMOVED,
	NOT_THROUGH,
	UNSURE,
	clubProblem,
	homeClubNotAllowed,
	homeClubSet,
	joinNotAllowed,
	joinText,
	leaveClubNotAllowed,
	leaveClubText,
	replaceHomeText,
	youJoined,
	youLeft,
	type ConfirmText
} from './copy.js';
import * as services from './services.js';

export type MembershipCalls = Pick<typeof services, 'joinClub' | 'leaveClub' | 'setHomeClub'>;

/** What the page does around a change. */
export type MembershipEvents = {
	/** A change was made, or may have been: read the list of members again. */
	changed: () => void;
	/** The club is not found any more, so the page has given way to the not found page. */
	gone: () => void;
};

/** What the dialog asks. It stays set while the dialog closes, so its text stays too. */
export type MembershipAsk = { kind: 'join' | 'leave' | 'home'; text: ConfirmText };

/** A change: how it is sent, and how its answer reads. */
type Change = {
	/** Sends it, and gives what to show when the club can't be read after a clear answer. */
	send: () => Promise<() => void>;
	/** Is it so, by the club as it was read last? Null when that isn't known. */
	isDone: () => boolean | null;
	said: string;
	notAllowed: string;
};

/**
 * Join, leave and the home club, on a club's page (frontend#993). Each change is sent once per press,
 * and only for the account the page is for, because another tab shares the cookie. After it the club is
 * read again, so what shows is the backend's. After no clear answer that read decides what happened,
 * and the page says that it can't tell when it fails too. The backend decides who may join.
 */
export class Membership {
	/** The dialog is open. The dialog closes it, and calls `closed()` once it is gone. */
	open = $state(false);
	ask = $state.raw<MembershipAsk | null>(null);
	/** A change is out. */
	busy = $state(false);
	/** Why the last change didn't go through, on the page. */
	problem = $state('');
	/** The same, in the dialog that stays open for it. */
	dialogProblem = $state('');
	/** What the last change did, for the status on the page. */
	said = $state('');
	/** What to say once the dialog is gone. Until then a screen reader doesn't hear the page. */
	#after: { said: string; problem: string } | null = null;
	#view: ClubView;
	#account: SameAccount;
	#events: MembershipEvents;
	#calls: MembershipCalls;

	constructor(
		view: ClubView,
		account: SameAccount,
		events: MembershipEvents,
		calls: MembershipCalls = services
	) {
		this.#view = view;
		this.#account = account;
		this.#events = events;
		this.#calls = calls;
	}

	join(): void {
		const club = this.#view.club;
		if (club) this.#show({ kind: 'join', text: joinText(club.name, this.#view.settings) });
	}

	leave(): void {
		const club = this.#view.club;
		if (!club) return;
		const isHome = this.#view.homeClub === undefined ? null : this.#view.isHome;
		this.#show({ kind: 'leave', text: leaveClubText(club.name, isHome) });
	}

	/** Set the club as home club, or remove it as one. It asks only before it replaces another club. */
	async home(): Promise<void> {
		const { club, homeClub, isHome } = this.#view;
		if (!club || this.busy) return;
		if (homeClub && !isHome) {
			this.#show({ kind: 'home', text: replaceHomeText(club.name, homeClub.name) });
			return;
		}
		this.#forget();
		await this.#change(this.#homeChange(club.club, club.name, isHome));
	}

	/** The dialog's button. */
	async confirm(): Promise<void> {
		const club = this.#view.club;
		if (!club || !this.ask) return;
		const { club: code, name } = club;
		switch (this.ask.kind) {
			case 'join':
				return this.#change({
					send: async () => {
						await this.#calls.joinClub(code);
						return () => this.#view.takeMembership(true);
					},
					isDone: () => this.#view.club?.is_member ?? null,
					said: youJoined(name),
					notAllowed: joinNotAllowed(name)
				});
			case 'leave':
				return this.#change({
					send: async () => {
						await this.#calls.leaveClub(code);
						return () => this.#view.takeMembership(false);
					},
					isDone: () => (this.#view.club ? !this.#view.club.is_member : null),
					said: youLeft(name),
					notAllowed: leaveClubNotAllowed(name)
				});
			case 'home':
				return this.#change(this.#homeChange(code, name, false));
		}
	}

	/** The dialog is gone. */
	closed(): void {
		if (!this.#after) return;
		({ said: this.said, problem: this.problem } = this.#after);
		this.#after = null;
	}

	#homeChange(code: string, name: string, remove: boolean): Change {
		return {
			send: async () => {
				const now = await this.#calls.setHomeClub(remove ? null : code);
				const home: HomeClub | null = now && { club: now.code, name: now.name };
				return () => this.#view.takeHomeClub(home);
			},
			isDone: () => (this.#view.homeClub === undefined ? null : this.#view.isHome !== remove),
			said: remove ? HOME_CLUB_REMOVED : homeClubSet(name),
			notAllowed: homeClubNotAllowed
		};
	}

	#show(ask: MembershipAsk): void {
		if (this.busy) return;
		this.#forget();
		this.ask = ask;
		this.open = true;
	}

	#forget(): void {
		this.#after = null;
		this.said = '';
		this.problem = '';
		this.dialogProblem = '';
	}

	/** It didn't go through: say why where the press was. */
	#fail(problem: string): void {
		if (this.open) this.dialogProblem = problem;
		else this.problem = problem;
	}

	async #change(change: Change): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		this.dialogProblem = '';
		try {
			await this.#send(change);
		} finally {
			this.busy = false;
		}
	}

	async #send(change: Change): Promise<void> {
		const { current, stillSameAccount } = this.#account;
		/** What the clear answer said, or null when none came. */
		let answered: (() => void) | null = null;
		try {
			// For another account, or nobody, the page goes. Nothing is sent.
			if (!(await stillSameAccount()) || !current()) return;
		} catch (cause) {
			if (current()) this.#fail(clubProblem(toAppError(cause), change.notAllowed));
			return;
		}
		try {
			answered = await change.send();
		} catch (cause) {
			if (!current()) return;
			const error = toAppError(cause);
			if (!isUnclear(error)) return this.#refused(error, change);
		}
		if (!current()) return;
		const read = await this.#view.refresh();
		if (read === 'dropped' || !current()) return;
		if (read === 'not-found') return this.#gone();
		this.#events.changed();
		if (answered && (read === 'failed' || change.isDone() === null)) {
			answered();
			return this.#end({ said: change.said, problem: '' });
		}
		const done = read === 'failed' ? null : change.isDone();
		if (done) this.#end({ said: change.said, problem: '' });
		else if (done === null || answered) this.#end({ said: '', problem: UNSURE });
		else this.#fail(NOT_THROUGH);
	}

	/** The backend said no. A 404, or a home club it doesn't know, can mean that the club is gone. */
	async #refused(error: AppError, change: Change): Promise<void> {
		if (error.kind === 'not_found' || error.kind === 'validation') {
			const read = await this.#view.refresh();
			if (read === 'dropped' || !this.#account.current()) return;
			if (read === 'not-found') return this.#gone();
		}
		this.#fail(
			error.code === 'club_limit'
				? CLUB_LIMIT_TEXT
				: (error.fields.home_club?.join(' ') ?? clubProblem(error, change.notAllowed))
		);
	}

	#gone(): void {
		this.open = false;
		this.#events.gone();
	}

	/** Say what happened: on the page now, or once the dialog that asked is gone. */
	#end(after: { said: string; problem: string }): void {
		this.#after = after;
		if (this.open) this.open = false;
		else this.closed();
	}
}
