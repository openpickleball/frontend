import { toAppError, type AppError } from '#lib/api/index.js';
import { noteTakenDown, session, settledClubs } from '#lib/features/auth/index.js';
import { ownPlayerCode } from '#lib/features/players/index.js';
import { fetchClub, type ClubPageData } from './services.js';

export type ClubViewDeps = {
	/** Null for a 404. */
	fetchClub: (code: string) => Promise<ClubPageData | null>;
	/** Waits until `session.clubs` is known, or its read failed. */
	settledClubs: () => Promise<void>;
	/** The player's own code. Null for an account with no player. */
	ownCode: () => Promise<string | null>;
};

/**
 * What a club's page shows. The club comes from its own read, never from `session.clubs`, which holds
 * only the clubs the account is an admin of. The page also needs to know whether the account is an
 * admin of it and has a player, so it waits for all three and nothing moves once it shows. A failure
 * of the last two never hides the club.
 */
export class ClubView {
	status = $state<'loading' | 'ready' | 'not-found' | 'error'>('loading');
	club = $state.raw<ClubPageData | null>(null);
	/** Why the read of the club failed. */
	error = $state.raw<AppError | null>(null);
	/** The account is known to have no player. False while that isn't known. */
	noPlayer = $state(false);
	/**
	 * The account is an admin of the club. Null when that isn't known, because the clubs were never read
	 * or their last read failed. As it was when the page loaded: a read that fails later must not take
	 * an open report away.
	 */
	admin = $state<boolean | null>(null);
	#deps: ClubViewDeps;
	#run = 0;
	#code: string | null = null;

	constructor(
		// Never `myCode`, which can still hold the player of the account before.
		deps: ClubViewDeps = { fetchClub, settledClubs, ownCode: () => ownPlayerCode(null) }
	) {
		this.#deps = deps;
	}

	/**
	 * Read the club for whoever is signed in now. Resolves once the page has something to show, with
	 * false when a later load, `cancel()` or another account made the answer worthless.
	 */
	async load(code: string): Promise<boolean> {
		const run = ++this.#run;
		const account = session.mark();
		const current = () => run === this.#run && session.isCurrent(account);
		this.#code = code;
		this.status = 'loading';
		this.club = null;
		this.error = null;
		this.noPlayer = false;
		this.admin = null;

		const clubs = this.#deps.settledClubs().catch(() => {});
		const player = this.#deps.ownCode().then(
			(own) => own === null,
			() => false
		);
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
		const [noPlayer] = await Promise.all([player, clubs]);
		if (!current()) return false;
		this.club = club;
		this.noPlayer = noPlayer;
		const unknown = session.clubs === null || session.clubsFailed;
		this.admin = unknown ? null : session.isAdminOfClub(club.club);
		// The admin page shows the club from `session.clubs`, which may be from before OPEN took it down.
		// Nothing else is passed on: an edit can have landed there since this read was answered.
		noteTakenDown(club.club, club.taken_down);
		this.status = 'ready';
		return true;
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
