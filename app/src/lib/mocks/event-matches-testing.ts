/**
 * Helpers for the tests of an organizer's Event matches (plan `organizer-event-matches`). Only
 * made-up players and organizers.
 */
import { allauthParams, type Api } from '../api';
import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import {
	EVENT_MATCH,
	LARKSPUR,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLAYERS,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi } from './node';
import type { MockResultsFile } from './results-files';
import { mockStore, type MockMatch } from './store';

/** Larkspur Winter League, 2026-11-02 to 2026-12-14, so its matches can change until 2027-01-13. */
export const LEAGUE = 'E-SEED-0001';
/** A day inside the league, and the instants around its last day for changes, in UTC. */
export const DURING = new Date('2026-12-12T12:00:00Z');
export const LAST_DAY = new Date('2027-01-13T23:59:00Z');
export const DAY_AFTER = new Date('2027-01-14T00:01:00Z');

/** The league's disputed match. Tamsin and Rosa played Oren and Nell in it. */
export const DISPUTED = buildCode('match', EVENT_MATCH);

export const codeOf = (key: string): string => PLAYERS.find((p) => p.key === key)!.code;

/** Signs in, passing the code step for an account with two-factor. */
export async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	return api;
}

/** Larkspur's admin, who plays in no match, with two-factor and no trial. */
export function adminWithTwoFactor(): string {
	mockStore.turnOnTwoFactor(ORGANIZER_EMAIL);
	return ORGANIZER_EMAIL;
}

/** Tamsin, who plays in most fixture matches, as a Larkspur member with two-factor. */
export function tamsinAsMember(): string {
	mockStore.turnOnTwoFactor(VERIFIED_EMAIL);
	mockStore.accountByEmail(VERIFIED_EMAIL)!.organizers = [
		{
			organizer: LARKSPUR,
			name: 'Larkspur Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			listed: false,
			trial: null
		}
	];
	return VERIFIED_EMAIL;
}

/** Puts one more made-up match in the league, confirmed unless `overrides` says otherwise. */
export function leagueMatch(random: string, overrides: Partial<MockMatch> = {}): MockMatch {
	const base = mockStore.matchByCode(DISPUTED)!;
	const match: MockMatch = {
		code: buildCode('match', random),
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-11-18',
		bestOf: 3,
		scoringType: 'side_out',
		gameTarget: 11,
		teamA: [codeOf('bea'), codeOf('oren')],
		teamB: [codeOf('kit'), codeOf('nell')],
		games: [
			{ a: 11, b: 6 },
			{ a: 11, b: 8 }
		],
		submittedBy: ORGANIZER_EMAIL,
		seq: Math.max(0, ...mockStore.state.matches.map((m) => m.seq)) + 1,
		createdAt: '2026-11-18T18:00:00Z',
		decisions: [],
		event: { ...base.event! },
		club: { ...base.club! },
		...overrides
	};
	mockStore.state.matches.push(match);
	return match;
}

/**
 * Puts a results file in the league that recorded `matches`, one row each, in their order. The
 * backend is done with it unless `overrides` says otherwise. Rows after them can be added there.
 */
export function leagueUpload(
	code: string,
	matches: readonly MockMatch[],
	overrides: Partial<MockResultsFile> = {}
): MockResultsFile {
	for (const match of matches) match.resultsFile = code;
	const file: MockResultsFile = {
		code,
		event: LEAGUE,
		uploader: ORGANIZER_EMAIL,
		gameTarget: 11,
		location: '',
		createdAt: '2026-11-20T10:00:00Z',
		processedAt: '2026-11-20T10:00:05Z',
		reads: 2,
		status: 'done',
		error: null,
		rows: matches.map((match, index) => ({
			row: index + 2,
			sequence: index + 1,
			result: 'recorded',
			match: match.code,
			issues: [],
			warnings: []
		})),
		recorded: matches.map((match) => ({ key: match.code, match: match.code })),
		...overrides
	};
	(mockStore.state.resultsFiles ??= []).push(file);
	return file;
}

/** A row of a results file that failed, for `leagueUpload`'s rows. */
export const failedRow = (row: number): MockResultsFile['rows'][number] => ({
	row,
	sequence: row - 1,
	result: 'failed',
	match: null,
	issues: [{ columns: ['date'], code: 'invalid_date', message: 'Enter the date as YYYY-MM-DD.' }],
	warnings: []
});

export type NewMatch = components['schemas']['MatchCreateIn'];

/** A made-up match the league doesn't have yet. */
export const newMatch = (overrides: Partial<NewMatch> = {}): NewMatch => ({
	format: 'doubles',
	played_on: '2026-11-20',
	team_a: [codeOf('tamsin'), codeOf('oren')],
	team_b: [codeOf('bea'), codeOf('kit')],
	games: [
		{ team_a: 11, team_b: 7 },
		{ team_a: 11, team_b: 9 }
	],
	...overrides
});
