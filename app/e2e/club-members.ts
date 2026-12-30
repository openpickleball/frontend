import type { Page } from '@playwright/test';
import { CLUB_MEMBERS, GRANTED_CLUB, PLAYERS } from '../src/lib/mocks/fixtures';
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
