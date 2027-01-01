/** Made-up clubs and refusals for the component tests of this feature. */
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { buildCode, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import type { RowMatch } from '#lib/features/matches/index.js';
import type { RankingPage } from '#lib/features/rankings/index.js';
import type { ClubMatchesPage, ClubProfile, MyClub } from '../services.js';

export const OSIER: ClubProfile = {
	club: 'C-TEST-0001',
	name: 'Osier Lane Club',
	city: 'Fenwater',
	region: 'North Fen'
};
export const TARNWICK: ClubProfile = {
	club: 'C-TEST-0002',
	name: 'Tarnwick Paddle Club',
	city: 'Tarnwick',
	region: ''
};
export const BARE: ClubProfile = {
	club: 'C-TEST-0003',
	name: 'Alder Court',
	city: '',
	region: ''
};

/** Two of the clubs the player is in, as `GET me/clubs` sends them: the home club, and one with no place. */
export const OSIER_MINE: MyClub = { ...OSIER, picture: null, home_club: true };
export const ALDER_MINE: MyClub = { ...BARE, picture: null, home_club: false };

/** The read of a club's rankings, with nobody in them, for a test about something else. */
export const noRankings = async (): Promise<RankingPage> => ({
	entries: [],
	hasMore: false,
	areaTooSmall: false,
	demonstration: true
});

/** The read of a club's matches, with none, for a test about something else. */
export const noMatches = async (): Promise<ClubMatchesPage> => ({ items: [], count: 0 });

const made = (random: string, displayName: string) => ({
	code: buildCode('player', random) as PlayerCode,
	displayName
});
/** A made-up match of a club, the `n`th of its list, in November 2026. Team A won it 2 to 0. */
export const clubMatch = (n: number, change: Partial<RowMatch> = {}): RowMatch => ({
	code: buildCode('match', `CXBM${String(n).padStart(7, '0')}`) as MatchCode,
	format: 'singles',
	playedOn: `2026-11-${String(Math.max(1, 30 - n)).padStart(2, '0')}`,
	bestOf: 3,
	teamA: { side: 'a', players: [made('MADEAA1', `Ada Fenwick ${n}`)] },
	teamB: { side: 'b', players: [made('MADEBB2', 'Bo Larkmoor')] },
	games: [
		{ number: 1, teamA: 11, teamB: 7 },
		{ number: 2, teamA: 11, teamB: 9 }
	],
	eventName: null,
	...change
});

export const refusal = (fields: Partial<AppErrorFields> = {}) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Something went wrong on our side.',
		fields: {},
		...fields
	});
export const notFound = () =>
	refusal({ kind: 'not_found', status: 404, code: 'not_found', message: 'x' });
export const offline = () =>
	refusal({ kind: 'network', status: null, code: 'network_error', message: "Can't reach OPEN." });
export const mfaRequired = () => refusal({ kind: 'forbidden', status: 403, code: 'mfa_required' });
export const conflict = (code: string) => refusal({ kind: 'conflict', status: 409, code });
/** The backend's refusal of a change to a club that OPEN took down. */
export const takenDown = () =>
	refusal({
		kind: 'conflict',
		status: 409,
		code: 'club_taken_down',
		message: 'OPEN moderators took this club down, so it cannot be changed.'
	});
export const throttled = () =>
	refusal({ kind: 'throttled', status: 429, code: 'throttled', message: 'x', retryAfter: 60 });

export function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((yes, no) => ([resolve, reject] = [yes, no]));
	return { promise, resolve, reject };
}
