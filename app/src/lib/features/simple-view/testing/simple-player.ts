/**
 * For tests only. Opens the Simple player page with stand-in reads and an owner, and builds the
 * made-up player and ratings the tests share. No real player data.
 */
import { vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import type { PlayerProfileDeps } from '#lib/features/players/index.js';
import SimplePlayerView from '../simple-player-view.svelte';

export const CODE = 'P-4RWN-8TQ3';

type Level = 'new' | 'building' | 'reliable';
/** One rating as the profile reads it, so a new field on it shows up here. */
type Rating = NonNullable<
	Awaited<ReturnType<PlayerProfileDeps['fetchRatings']>>
>['ratings'][number];

export function rating(
	format: 'doubles' | 'singles',
	value: number,
	level: Level,
	demo = true
): Rating {
	return {
		format,
		value,
		reliability: 50,
		reliabilityLevel: level,
		established: false,
		demonstration: demo,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: null,
		lastPlayed: null,
		percentile: null
	};
}

export const BOTH = {
	demonstration: true,
	ratings: [rating('singles', 3.2, 'new'), rating('doubles', 3.51, 'building')]
};

export function person(more: { city?: string | null; region?: string | null } = {}) {
	return {
		code: CODE,
		displayName: 'Tamsin Vale',
		city: 'Plinthaven',
		region: 'Ostrevain',
		genderDivision: null,
		age: null,
		picture: null,
		...more
	};
}

export const failure = (code = 'server_error', status = 500) =>
	new AppError({ kind: 'server', status, code, message: '', fields: {} });

type Held = 'loading' | 'ready' | 'failed';
/** The signed-in player's own code: a made-up one, not the page's unless it is the preview. */
export const VIEWER = 'P-9HJD-3XKB';

export const owner = (held: Held = 'ready', preview = false, more: object = {}) => ({
	held,
	preview,
	viewer: (preview ? CODE : VIEWER) as string | null,
	viewAs: preview ? ('signed_in' as const) : undefined,
	errorCode: null,
	errorKind: null,
	retry: vi.fn(async () => {}),
	...more
});

/** A read's answer, or what it throws. */
type Answer = unknown;
const answer = async (value: Answer) => {
	if (value instanceof Error) throw value;
	return value as never;
};

export function openPlayer(
	reads: { profile?: Answer; ratings?: Answer } = {},
	who: ReturnType<typeof owner> = owner()
) {
	const fetchProfile = vi.fn(async () => answer('profile' in reads ? reads.profile : person()));
	const fetchRatings = vi.fn(async () => answer('ratings' in reads ? reads.ratings : BOTH));
	const deps: PlayerProfileDeps = {
		fetchProfile,
		fetchRatings,
		engineVersion: async () => null
	};
	const screen = render(SimplePlayerView, { code: CODE, owner: who, deps });
	return { screen, fetchProfile, fetchRatings };
}
