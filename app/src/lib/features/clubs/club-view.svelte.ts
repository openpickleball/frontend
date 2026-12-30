import { toAppError, type AppError } from '#lib/api/index.js';
import { noteTakenDown, session, settledClubs } from '#lib/features/auth/index.js';
import { fetchMySettings, ownPlayerCode, type MySettings } from '#lib/features/players/index.js';
import { fetchClub, myMemberships, type ClubPageData, type MyClub } from './services.js';

export type ClubViewDeps = {
	/** Null for a 404. */
	fetchClub: (code: string) => Promise<ClubPageData | null>;
	/** Waits until `session.clubs` is known, or its read failed. */
	settledClubs: () => Promise<void>;
	/** The player's own code. Null for an account with no player. */
	ownCode: () => Promise<string | null>;
	/** The player's settings. Null for an account with no player. `fresh` asks again. */
	fetchSettings: (fresh: boolean) => Promise<MySettings | null>;
	/** The clubs the player is in. */
	myClubs: () => Promise<MyClub[]>;
};

const DEPS: ClubViewDeps = {
	fetchClub,
	settledClubs,
	// Never `myCode`, which can still hold the player of the account before.
	ownCode: () => ownPlayerCode(null),
	fetchSettings: (fresh) => fetchMySettings({ fresh }),
	myClubs: myMemberships
};

/** A home club: its OPEN Code and name. */
export type HomeClub = Pick<MyClub, 'club' | 'name'>;

/**
 * What a club's page shows. The club comes from its own read, never from `session.clubs`, which holds
 * only the clubs the account is an admin of. The page also needs to know whether the account is an
 * admin of it and has a player, the player's settings, and a member's home club, so it waits for all
 * of them and nothing moves once it shows. Only a failure of the club's own read hides the club.
 */
export class ClubView {
	status = $state<'loading' | 'ready' | 'not-found' | 'error'>('loading');
	club = $state.raw<ClubPageData | null>(null);
	/** Why the last read of the club failed. */
	error = $state.raw<AppError | null>(null);
	/** The account is known to have no player. False while that isn't known. */
	noPlayer = $state(false);
	/**
	 * The account is an admin of the club. Null when that isn't known, because the clubs were never read
	 * or their last read failed. As it was when the page loaded: a read that fails later must not take
	 * an open report away.
	 */
	admin = $state<boolean | null>(null);
	/** The player's own OPEN Code. Null with no player, or while it isn't known. */
	ownCode = $state<string | null>(null);
	/** Who may see the player in a club's list of members and in its rankings. Null when that isn't known. */
	settings = $state.raw<MySettings | null>(null);
	/** Null when none, undefined when it isn't known. It is asked for a member only. */
	homeClub = $state.raw<HomeClub | null | undefined>(undefined);
	/** How many members other players see, as the backend counts them. Null when it isn't known. */
	memberCount = $state<number | null>(null);
	/** This club is known to be the player's home club. */
	isHome = $derived(this.homeClub != null && this.homeClub.club === this.club?.club);
	#deps: ClubViewDeps;
	#run = 0;
	#code: string | null = null;

	constructor(deps: Partial<ClubViewDeps> = {}) {
		this.#deps = { ...DEPS, ...deps };
	}

	/**
	 * Read the club for whoever is signed in now. Resolves once the page has something to show, with
	 * false when a later load, `cancel()` or another account made the answer worthless.
	 */
	async load(code: string): Promise<boolean> {
		const current = this.#begin();
		this.#code = code;
		this.status = 'loading';
		this.club = null;
		this.error = null;
		this.noPlayer = false;
		this.admin = null;
		this.ownCode = null;
		this.settings = null;
		this.homeClub = undefined;
		this.memberCount = null;

		const clubs = this.#deps.settledClubs().catch(() => {});
		const player = this.#deps.ownCode().catch(() => undefined);
		const settings = this.#deps.fetchSettings(false).catch(() => null);
		let club: ClubPageData | null;
		try {
			club = await this.#deps.fetchClub(code);
		} catch (error) {
			if (!current()) return false;
			this.error = toAppError(error);
			this.status = 'error';
			return true;
		}
		if (!current()) return false;
		if (club === null) {
			this.status = 'not-found';
			return true;
		}
		const [own, chosen, homeClub] = await Promise.all([
			player,
			settings,
			this.#homeClub(club),
			clubs
		]);
		if (!current()) return false;
		this.#show(club, chosen, homeClub);
		this.ownCode = own ?? null;
		this.noPlayer = own === null;
		const unknown = session.clubs === null || session.clubsFailed;
		this.admin = unknown ? null : session.isAdminOfClub(club.club);
		this.status = 'ready';
		return true;
	}

	/**
	 * Read the club, the settings and the home club again after a change, with the page as it is until
	 * they are here. Nothing shows before `mayShow` says so, which asks who is signed in now: another
	 * tab can have changed that after the reads were sent. `failed` when the club could not be read or
	 * that could not be asked: then nothing changed, and `error` says why.
	 */
	async refresh(
		mayShow: () => Promise<boolean> = async () => true
	): Promise<'ready' | 'not-found' | 'failed' | 'dropped'> {
		if (this.#code === null) return 'dropped';
		const current = this.#begin();
		const settings = this.#deps.fetchSettings(true).catch(() => null);
		this.error = null;
		try {
			const club = await this.#deps.fetchClub(this.#code);
			if (!current()) return 'dropped';
			const [chosen, homeClub] = await Promise.all([settings, club && this.#homeClub(club)]);
			if (!current() || !(await mayShow()) || !current()) return 'dropped';
			if (club) {
				this.#show(club, chosen, homeClub);
				return 'ready';
			}
		} catch (error) {
			if (!current()) return 'dropped';
			this.error = toAppError(error);
			return 'failed';
		}
		this.club = null;
		this.status = 'not-found';
		return 'not-found';
	}

	/** The settings as they are now, for a change that depends on them. Null when they aren't known. */
	async settingsNow(): Promise<MySettings | null> {
		return this.#deps.fetchSettings(true).catch(() => null);
	}

	/**
	 * The clubs the player is in now, for a change that depends on them. Like the settings, they show
	 * nowhere: they can be another account's, so ask who is signed in before anything is made of them.
	 */
	async clubsNow(): Promise<MyClub[]> {
		return this.#deps.myClubs();
	}

	/**
	 * What the backend answered to a join or a leave, for when the club can't be read after it. The
	 * number of members isn't known then: the app never works one out.
	 */
	takeMembership(isMember: boolean): void {
		if (!this.club) return;
		if (!isMember && this.isHome) this.homeClub = null;
		this.club = { ...this.club, is_member: isMember };
		this.memberCount = null;
	}

	/** The home club the backend answered with, for when it can't be read after a change. */
	takeHomeClub(homeClub: HomeClub | null): void {
		this.homeClub = homeClub;
	}

	/** A new run: is its answer still wanted, and still for the account that asked? */
	#begin(): () => boolean {
		const run = ++this.#run;
		const account = session.mark();
		return () => run === this.#run && session.isCurrent(account);
	}

	#show(
		club: ClubPageData,
		settings: MySettings | null,
		homeClub: HomeClub | null | undefined
	): void {
		this.club = club;
		this.memberCount = club.member_count;
		this.settings = settings;
		this.homeClub = homeClub;
		// The admin page shows the club from `session.clubs`, which may be from before OPEN took it down.
		// Nothing else is passed on: an edit can have landed there since this read was answered.
		noteTakenDown(club.club, club.taken_down);
	}

	/** A member's home club. A club that is down can't be one, so nothing is asked for it. */
	async #homeClub(club: ClubPageData): Promise<HomeClub | null | undefined> {
		if (!club.is_member || club.taken_down) return undefined;
		try {
			return (await this.#deps.myClubs()).find((mine) => mine.home_club) ?? null;
		} catch {
			return undefined;
		}
	}

	/** Read the same club again. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#code !== null && (await this.load(this.#code));
	}

	/** Drop the answers that are still out. */
	cancel(): void {
		this.#run++;
	}
}
