import { isAppError, toAppError, type AppErrorKind } from '#lib/api/index.js';
import { fetchMyPlayer, fetchPlayerProfile, fetchRatings } from './services.js';
import type { PlayerProfile, PlayerRatings, ProfileSection } from './types.js';

export type PlayerProfileDeps = {
	/** `fetchPlayerProfile` by default. `null` on a 404. */
	fetchProfile: (code: string) => Promise<PlayerProfile | null>;
	/** `fetchRatings` by default. `null` on a 404. */
	fetchRatings: (code: string) => Promise<PlayerRatings | null>;
	/**
	 * The engine version for the link to how reliability is calculated. The app's cached
	 * `engineVersion` read when left out.
	 */
	engineVersion?: () => Promise<string | null>;
};

/**
 * Another player's profile and current ratings, for the page at `/players/[code]`. `load(code)`
 * reads both at once and drops whatever an earlier code was still loading, so a late answer
 * never shows for the wrong player. `status` stays `'loading'` until both have settled, unless
 * the profile is a 404 or fails first. The ratings are their own state: when they fail or are
 * hidden, the profile still shows. A `section` from another feature, such as the match feed,
 * loads with the ratings, and a found player waits for it too.
 */
export class PlayerProfileView {
	/** `'not-found'` is a 404 on the profile. `'error'` is any other failure. */
	status = $state<'idle' | 'loading' | 'ready' | 'not-found' | 'error'>('idle');
	/** The failed profile read's error code, such as `agreements_required`. Null otherwise. */
	errorCode = $state<string | null>(null);
	/** The failed profile read's kind: only `network` is about the connection. Null otherwise. */
	errorKind = $state<AppErrorKind | null>(null);
	profile = $state<PlayerProfile | null>(null);
	/** `null` while loading, after a failure, or when the backend has none to show (a 404). */
	ratings = $state<PlayerRatings | null>(null);
	ratingsLoading = $state(false);
	/** Why the ratings read failed, or null. */
	ratingsFailure = $state<AppErrorKind | null>(null);

	#deps: PlayerProfileDeps;
	#section: ProfileSection | null;
	#run = 0;
	#code: string | null = null;

	constructor(
		deps: PlayerProfileDeps = { fetchProfile: fetchPlayerProfile, fetchRatings },
		section: ProfileSection | null = null
	) {
		this.#deps = deps;
		this.#section = section;
	}

	get ratingsFailed(): boolean {
		return this.ratingsFailure !== null;
	}

	/**
	 * Clear what is shown and load the profile and ratings for `code`. Resolves once the page
	 * settles: at once when the profile is a 404 or fails (the ratings may still be loading), and
	 * after both reads when the player is found. Resolves `true` when this load is still the
	 * current one then, and `false` when a later load or `cancel()` replaced it.
	 */
	async load(code: string): Promise<boolean> {
		const run = ++this.#run;
		const current = () => run === this.#run;
		this.#code = code;
		this.status = 'loading';
		this.errorCode = null;
		this.errorKind = null;
		this.profile = null;
		this.ratings = null;
		this.ratingsFailure = null;
		this.ratingsLoading = true;

		// Started first, so every read runs at once. Neither rejects.
		const section = this.#section?.load(code);
		const ratings = (async () => {
			try {
				const found = await this.#deps.fetchRatings(code);
				if (current()) this.ratings = found;
			} catch (error) {
				if (current()) this.ratingsFailure = toAppError(error).kind;
			} finally {
				if (current()) this.ratingsLoading = false;
			}
		})();

		let found: PlayerProfile | null;
		try {
			found = await this.#deps.fetchProfile(code);
		} catch (error) {
			if (current()) {
				this.status = 'error';
				this.errorCode = isAppError(error) ? error.code : null;
				this.errorKind = toAppError(error).kind;
			}
			return current();
		}
		if (!current()) return false;
		this.profile = found;
		// A 404 ends the loading at once.
		if (!found) {
			this.status = 'not-found';
			return true;
		}
		// A found player waits for the ratings and the section, so the page never shows one that a
		// 404 then takes away.
		await Promise.all([ratings, section]);
		if (current() && this.status === 'loading') this.status = 'ready';
		return current();
	}

	/** Load the last code again: the profile, the ratings and the section. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#code !== null && (await this.load(this.#code));
	}

	/** Drop answers still in flight, the section's too. */
	cancel(): void {
		this.#run++;
		this.#section?.cancel();
	}
}

/**
 * The initials an avatar shows when there is no picture, or while it loads or fails to load:
 * the first letter of the first two words of the name the backend built, in upper case.
 * "Oren Quill" is "OQ", "Tamsin V." is "TV" and a one-word name is one letter.
 */
export function initials(displayName: string): string {
	return displayName
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => Array.from(word)[0].toUpperCase())
		.join('');
}

/**
 * One `ProfileSection` from several, such as the match feed and the rating history: `load` starts
 * them all with the code and settles once every one has, and `cancel` cancels them all.
 */
export function combineSections(...sections: ProfileSection[]): ProfileSection {
	return {
		load: (code) => Promise.all(sections.map((section) => section.load(code))),
		cancel: () => {
			for (const section of sections) section.cancel();
		}
	};
}

/**
 * The signed-in player's own code, for an address that leads to your own Insights: the old
 * `/ratings/history`, and Compare with yourself. The code `myCode` already knows, or else a read of
 * `GET me/player`. Only reads: it never creates a player. Null for an account with no player, and
 * when the read fails. The profile and the Insights pages use `pageOwner` instead.
 */
export async function viewerCode(
	known: string | null,
	read: typeof fetchMyPlayer = fetchMyPlayer
): Promise<string | null> {
	if (known !== null) return known;
	try {
		const player = await read();
		return player === 'none' ? null : player.code;
	} catch {
		return null;
	}
}

/**
 * The signed-in player's own code, for a record read from their side, such as the head-to-head.
 * The code `myCode` already knows, or else a read of `GET me/player`. Null for an account with no
 * player. Unlike `viewerCode`, a failed read throws, so the section can show the failure and Try
 * again. Only reads: it never creates a player.
 */
export async function ownPlayerCode(
	known: string | null,
	read: typeof fetchMyPlayer = fetchMyPlayer
): Promise<string | null> {
	if (known !== null) return known;
	const player = await read();
	return player === 'none' ? null : player.code;
}
