import type { Page } from '@playwright/test';
import { CLUB_MEMBERS, GRANTED_CLUB, LARKSPUR, PLAYERS } from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;

/** The clubs the mock has Tamsin Vale in, and which one is her home club. */
export const setClubs = (page: Page, clubs: string[], home: string | null = null) =>
	page.evaluate(
		([others, player, clubs, home]) =>
			window.__openMock!.edit((state) => {
				state.clubMembers = [...others, ...clubs.map((club) => ({ club, player }))];
				state.players.find((p) => p.code === player)!.homeClubCode = home;
			}),
		[structuredClone([...CLUB_MEMBERS]), tamsin.code, clubs, home] as const
	);

/** `count` more made-up members of the club, "Zane Made-Up 01" and on, after everyone else. */
export const addMembers = (page: Page, count: number) =>
	page.evaluate(
		([members, extra, club, like]) =>
			window.__openMock!.edit((state) => {
				const player = state.players.find((p) => p.code === like)!;
				state.clubMembers = [...members, ...extra.map((e) => ({ club, player: e.code }))];
				state.players.push(...extra.map((e) => ({ ...structuredClone(player), ...e })));
			}),
		[
			structuredClone([...CLUB_MEMBERS]),
			Array.from({ length: count }, (_, i) => {
				const number = String(i + 1).padStart(2, '0');
				return {
					code: buildCode('player', `ZZZZZ${number}`),
					displayName: `Zane Made-Up ${number}`
				};
			}),
			GRANTED_CLUB,
			oren.code
		] as const
	);

/**
 * `count` more made-up members with a settled rating in both formats, "Zane Ranked 001" and on, below
 * everyone the club has already.
 */
export const addRanked = (page: Page, count: number) =>
	page.evaluate(
		([members, extra, club, like]) =>
			window.__openMock!.edit((state) => {
				const player = state.players.find((p) => p.code === like)!;
				const ratings = state.ratings[like];
				state.clubMembers = [...members, ...extra.map((e) => ({ club, player: e.code }))];
				state.players.push(...extra.map((e) => ({ ...structuredClone(player), ...e })));
				for (const [index, { code }] of extra.entries()) {
					const rating = { ...ratings.doubles!, rating: 3 - index * 0.01 };
					state.ratings[code] = { doubles: rating, singles: { ...rating } };
				}
			}),
		[
			structuredClone([...CLUB_MEMBERS]),
			Array.from({ length: count }, (_, i) => {
				const number = String(i + 1).padStart(3, '0');
				return {
					code: buildCode('player', `YYYY${number}`),
					displayName: `Zane Ranked ${number}`
				};
			}),
			GRANTED_CLUB,
			oren.code
		] as const
	);

/**
 * The club's matches in the mock: exactly `count`, newest first from November 28, 2026, singles and
 * doubles in turn. The first ends 11-1, the next 11-2 and on, so
 * that each row can be told apart. All are of one Event when it has a name here.
 */
export const setClubMatches = (page: Page, count: number, eventName?: string) =>
	page.evaluate(
		([made, club, singles, doubles, organizer, eventName]) =>
			window.__openMock!.edit((state) => {
				const like = state.matches.find((m) => m.status === 'confirmed' && !m.hold)!;
				// The others stay, at no club: the mocks drop a state with fewer matches than the fixtures.
				const others = state.matches.map((m) =>
					m.club?.code === club ? { ...m, club: undefined, event: undefined } : m
				);
				const added = made.map((code, i) => ({
					...structuredClone(like),
					code,
					format: i % 2 === 0 ? ('singles' as const) : ('doubles' as const),
					playedOn: new Date(Date.UTC(2026, 10, 28 - i)).toISOString().slice(0, 10),
					teamA: i % 2 === 0 ? [singles[0]] : [doubles[0], doubles[1]],
					teamB: i % 2 === 0 ? [singles[1]] : [doubles[2], doubles[3]],
					games: [{ a: 11, b: i + 1 }],
					event: eventName ? { code: 'E-SEED-0001', name: eventName, organizer } : undefined,
					club: { code: club, name: 'Juniper Court Club' },
					sentByApp: undefined
				}));
				state.matches = [...others, ...added];
			}),
		[
			Array.from({ length: count }, (_, i) =>
				buildCode('match', `CXBM${String(i + 1).padStart(7, '0')}`)
			),
			GRANTED_CLUB,
			[tamsin.code, oren.code],
			['tamsin', 'rosa', 'oren', 'idris'].map((key) => PLAYERS.find((p) => p.key === key)!.code),
			LARKSPUR,
			eventName
		] as const
	);

/** Tamsin Vale's settings in the mock. */
export const setPrivacy = (
	page: Page,
	change: { club?: string; search?: string; ranking?: string }
) =>
	page.evaluate(
		([player, change]) =>
			window.__openMock!.edit((state) => {
				const { privacy } = state.players.find((p) => p.code === player)!;
				if (change.club) {
					Object.assign(privacy, {
						club_visibility: change.club,
						home_club_visibility: change.club
					});
				}
				if (change.ranking) Object.assign(privacy, { ranking_visibility: change.ranking });
				if (change.search) Object.assign(privacy, { search_visibility: change.search });
			}),
		[tamsin.code, change] as const
	);
