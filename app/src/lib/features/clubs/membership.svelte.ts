import { toAppError, type AppError } from '#lib/api/index.js';
import type { SameAccount } from '#lib/features/auth/index.js';
import { isUnclear } from '#lib/features/organizer/index.js';
import type { MySettings } from '#lib/features/players/index.js';
import type { ClubView, HomeClub } from './club-view.svelte.js';
import {
	CLUB_LIMIT_TEXT,
	CLUB_TAKEN_DOWN,
	HOME_CLUB_REMOVED,
	NOT_THROUGH,
	UNSURE,
	clubNotRead,
	clubProblem,
	homeClubNotAllowed,
	homeClubSet,
	isInMatches,
	isListed,
	isRanked,
	joinNotAllowed,
	joinText,
	leaveClubNotAllowed,
	leaveClubText,
	notMember,
	replaceHomeText,
	youJoined,
	youLeft,
	UNSURE_GONE,
	type ConfirmText
} from './copy.js';
import * as services from './services.js';
import type { ClubPageData, MyClub } from './services.js';

export type MembershipCalls = Pick<typeof services, 'joinClub' | 'leaveClub' | 'setHomeClub'>;

/** What the page does around a change. */
export type MembershipEvents = {
	/** A change was made, or may have been: read the members and the rankings again. */
	changed: () => void;
	/**
	 * The club is not found any more, so the page has given way to the not found page. `said` is what
	 * became of a change that was sent, or empty when there is nothing to say.
	 */
	gone: (said: string) => void;
};

/** In the club's list of members, in its rankings with their rating, and in its matches. */
type Seen = { listed: boolean; ranked: boolean; inMatches: boolean };
const seen = (settings: MySettings): Seen => ({
	listed: isListed(settings),
	ranked: isRanked(settings),
	inMatches: isInMatches(settings)
});

/** What the dialog asks. It stays set while the dialog closes, so its text stays too. */
export type MembershipAsk = { text: ConfirmText } & (
	| {
			kind: 'join';
			/** Where the text said that players can see the player. Null when it said that it depends. */
			agreed: Seen | null;
	  }
	| {
			kind: 'leave';
			/** The text said that this is the home club. Null when it said that it can be. */
			agreed: boolean | null;
	  }
	| {
			kind: 'home';
			/** The home club that the text named. */
			agreed: string;
	  }
);

/** How long the button waits after a question changed, so a double press can't accept it unread. */
const TIME_TO_READ = 1000;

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
 * and only for the account the page is for, because another tab shares the cookie. Another tab or
 * device can also have changed what the page knows, so a press first reads what its question depends
 * on, and asks again when the change would do more than the player agreed to. After it the club is read
 * again, so what shows is the backend's. After no clear answer that read decides what happened,
 * and the page says that it can't tell when it fails too. The backend decides who may join.
 */
export class Membership {
	/** The dialog is open. The dialog closes it, and calls `closed()` once it is gone. */
	open = $state(false);
	ask = $state.raw<MembershipAsk | null>(null);
	/** A change is out. */
	busy = $state(false);
	/** The question just changed: the dialog's button waits until it could be read. */
	held = $state(false);
	/** Why the last change didn't go through, on the page. */
	problem = $state('');
	/** The same, in the dialog that stays open for it. */
	dialogProblem = $state('');
	/** What the last change did, for the status on the page. */
	said = $state('');
	/** What to say once the dialog is gone. Until then a screen reader doesn't hear the page. */
	#after: { said: string; problem: string } | null = null;
	/** The open question asked with the words for "not known" once. */
	#askedUnknown = false;
	#timer: ReturnType<typeof setTimeout> | undefined;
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
		if (club) this.#show(this.#askJoin(club, this.#view.settings));
	}

	leave(): void {
		const { club, homeClub, isHome } = this.#view;
		if (club) this.#show(this.#askLeave(club, homeClub === undefined ? null : isHome));
	}

	/** Set the club as home club, or remove it as one. It asks only before it replaces another club. */
	async home(): Promise<void> {
		const { club, homeClub, isHome } = this.#view;
		if (!club || this.busy) return;
		if (homeClub && !isHome) return this.#show(this.#askHome(club, homeClub));
		this.#forget();
		await this.#press(() => this.#sendHome(club, isHome, null));
	}

	/** The dialog's button. */
	async confirm(): Promise<void> {
		const { club } = this.#view;
		const ask = this.ask;
		if (!club || !ask || this.held) return;
		await this.#press(() => {
			switch (ask.kind) {
				case 'join':
					return this.#sendJoin(club, ask.agreed);
				case 'leave':
					return this.#sendLeave(club, ask.agreed);
				case 'home':
					return this.#sendHome(club, false, ask.agreed);
			}
		});
	}

	/** The dialog is gone. */
	closed(): void {
		if (!this.#after) return;
		({ said: this.said, problem: this.problem } = this.#after);
		this.#after = null;
	}

	#askJoin(club: ClubPageData, settings: MySettings | null): MembershipAsk {
		const agreed = settings && seen(settings);
		return { kind: 'join', text: joinText(club.name, settings), agreed };
	}

	#askLeave(club: ClubPageData, isHome: boolean | null): MembershipAsk {
		const text = leaveClubText(club.name, isHome, club.taken_down);
		return { kind: 'leave', text, agreed: isHome };
	}

	#askHome(club: ClubPageData, other: HomeClub): MembershipAsk {
		return { kind: 'home', text: replaceHomeText(club.name, other.name), agreed: other.club };
	}

	/** Join, unless the player would be listed, ranked or in the matches now and the question didn't say so. */
	async #sendJoin(club: ClubPageData, agreed: Seen | null): Promise<void> {
		const { club: code, name } = club;
		const settings = await this.#view.settingsNow();
		if (!(await this.#sameAccount(joinNotAllowed(name)))) return;
		const now = settings && seen(settings);
		const more = now
			? (now.listed && !agreed?.listed) ||
				(now.ranked && !agreed?.ranked) ||
				(now.inMatches && !agreed?.inMatches)
			: !this.#askedUnknown;
		if (more) return this.#askAgain(this.#askJoin(club, settings));
		await this.#send({
			send: async () => {
				await this.#calls.joinClub(code);
				return () => this.#view.takeMembership(true);
			},
			isDone: () => this.#view.club?.is_member ?? null,
			said: youJoined(name),
			notAllowed: joinNotAllowed(name)
		});
	}

	/**
	 * Leave, unless the club is the home club now and the question didn't say so. It is sent for a club
	 * that isn't in the player's clubs too, because they leave out one that OPEN took down.
	 */
	async #sendLeave(club: ClubPageData, agreed: boolean | null): Promise<void> {
		const { club: code, name } = club;
		const clubs = await this.#view.clubsNow().catch(() => null);
		if (!(await this.#sameAccount(leaveClubNotAllowed(name)))) return;
		const isHome = clubs?.some((mine) => mine.club === code && mine.home_club) ?? null;
		const more = isHome === null ? !this.#askedUnknown : isHome && agreed === false;
		if (more) return this.#askAgain(this.#askLeave(club, isHome));
		await this.#send({
			send: async () => {
				await this.#calls.leaveClub(code);
				return () => this.#view.takeMembership(false);
			},
			isDone: () => (this.#view.club ? !this.#view.club.is_member : null),
			said: youLeft(name),
			notAllowed: leaveClubNotAllowed(name)
		});
	}

	/**
	 * Set or remove the home club, by what it is now. `agreed` is the home club that the question named.
	 * Setting one would join a club that the player left, and removing one would erase another club.
	 */
	async #sendHome(club: ClubPageData, remove: boolean, agreed: string | null): Promise<void> {
		const { club: code, name } = club;
		let clubs: MyClub[] | null = null;
		let failed = '';
		try {
			clubs = await this.#view.clubsNow();
		} catch (cause) {
			failed = clubProblem(toAppError(cause), homeClubNotAllowed);
		}
		if (!(await this.#sameAccount(homeClubNotAllowed))) return;
		if (clubs === null) return this.#fail(failed);
		const home = clubs.find((mine) => mine.home_club) ?? null;
		const isHome = home?.club === code;
		const nothingLeft = remove ? !isHome : isHome || !clubs.some((mine) => mine.club === code);
		if (nothingLeft) return this.#nothingLeft();
		if (!remove && home && home.club !== agreed) return this.#askAgain(this.#askHome(club, home));
		await this.#send({
			send: async () => {
				const now = await this.#calls.setHomeClub(remove ? null : code);
				const chosen: HomeClub | null = now && { club: now.code, name: now.name };
				return () => this.#view.takeHomeClub(chosen);
			},
			isDone: () => (this.#view.homeClub === undefined ? null : this.#view.isHome !== remove),
			said: remove ? HOME_CLUB_REMOVED : homeClubSet(name),
			notAllowed: homeClubNotAllowed
		});
	}

	/** Another tab or device was first. Nothing is sent: read again, and say what is so now. */
	async #nothingLeft(): Promise<void> {
		const read = await this.#readAgain();
		if (read === 'dropped') return;
		this.#events.changed();
		const { club, homeClub, error } = this.#view;
		if (read === 'failed' && error) return this.#fail(clubNotRead(error));
		if (!club) return;
		if (!club.is_member) return this.#end({ said: notMember(club.name), problem: '' });
		if (club.taken_down) return this.#end({ said: CLUB_TAKEN_DOWN, problem: '' });
		if (homeClub === undefined) return this.#fail(homeClubNotAllowed);
		this.#end({ said: homeClub ? homeClubSet(homeClub.name) : HOME_CLUB_REMOVED, problem: '' });
	}

	#show(ask: MembershipAsk): void {
		if (this.busy) return;
		this.#forget();
		this.#askedUnknown = false;
		this.#hold(false);
		this.#ask(ask);
	}

	/**
	 * The change would do more than the player agreed to: ask with what is so now, in the dialog that is
	 * open or in a new one. The second press of a double press must not accept it unread, so the button
	 * waits a moment.
	 */
	#askAgain(ask: MembershipAsk): void {
		this.#ask(ask);
		this.#hold(true);
	}

	#ask(ask: MembershipAsk): void {
		if (ask.agreed === null) this.#askedUnknown = true;
		this.ask = ask;
		this.open = true;
	}

	#hold(held: boolean): void {
		clearTimeout(this.#timer);
		this.held = held;
		if (held) this.#timer = setTimeout(() => (this.held = false), TIME_TO_READ);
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

	/** One press at a time, from its first read to what it shows. */
	async #press(run: () => Promise<void>): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		this.dialogProblem = '';
		try {
			await run();
		} finally {
			this.busy = false;
		}
	}

	/**
	 * Is it still the account the page is for? Ask right before a change is sent, and before anything is
	 * made of what was read for it. For another account, or nobody, the page goes.
	 */
	async #sameAccount(notAllowed: string): Promise<boolean> {
		const { current, stillSameAccount } = this.#account;
		try {
			return (await stillSameAccount()) && current();
		} catch (cause) {
			if (current()) this.#fail(clubProblem(toAppError(cause), notAllowed));
			return false;
		}
	}

	/**
	 * Read the club again. It shows only for the account the page is for. Handles a club that is gone:
	 * `said` is what to say then, because the page has no place for it any more.
	 */
	async #readAgain(said = ''): Promise<'ready' | 'failed' | 'dropped'> {
		const read = await this.#view.refresh(this.#account.stillSameAccount);
		if (read === 'dropped' || !this.#account.current()) return 'dropped';
		if (read !== 'not-found') return read;
		this.open = false;
		this.#events.gone(said);
		return 'dropped';
	}

	async #send(change: Change): Promise<void> {
		const { current } = this.#account;
		/** What the clear answer said, or null when none came. */
		let answered: (() => void) | null = null;
		try {
			answered = await change.send();
		} catch (cause) {
			if (!current()) return;
			const error = toAppError(cause);
			if (!isUnclear(error)) return this.#refused(error, change);
		}
		if (!current()) return;
		const read = await this.#readAgain(answered ? change.said : UNSURE_GONE);
		if (read === 'dropped') return;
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
			if ((await this.#readAgain()) === 'dropped') return;
		}
		this.#fail(
			error.code === 'club_limit'
				? CLUB_LIMIT_TEXT
				: (error.fields.home_club?.join(' ') ?? clubProblem(error, change.notAllowed))
		);
	}

	/** Say what happened: on the page now, or once the dialog that asked is gone. */
	#end(after: { said: string; problem: string }): void {
		this.#after = after;
		if (this.open) this.open = false;
		else this.closed();
	}
}
