import type { Page } from '@playwright/test';
import { PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import type { MockMatch, MockState } from '../src/lib/mocks/store';

/** Tamsin's comebacks and deciding games (frontend#918) once `seedThreeGameMatches` ran. */
export const COMEBACKS = {
	doubles: 'You won 4 of 5 matches where you lost game 1 (80.0%).',
	singles: 'You won 3 of 5 matches where you lost game 1 (60.0%).'
};
export const DECIDING = {
	doubles: 'You won 4 of 6 deciding games (66.7%).',
	singles: 'You won 5 of 6 deciding games (83.3%).'
};

const won = { a: 11, b: 4 };
const lost = { a: 5, b: 11 };
/** The games of three best of 3 matches in each format, from Tamsin's side. None is close. */
const GAMES = {
	doubles: [
		[lost, won, won],
		[lost, won, won],
		[won, lost, lost]
	],
	singles: [
		[lost, won, won],
		[lost, won, won],
		[lost, won, lost]
	]
};

/**
 * Gives the made-up player Tamsin enough matches for both parts to be ready. They are older than
 * her others, so her runs, and her close games, stay as they are. Load a page after it.
 */
export async function seedThreeGameMatches(page: Page) {
	const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
	const added = (['doubles', 'singles'] as const).flatMap((format, which) =>
		GAMES[format].map((games, index) => ({
			code: buildCode('match', `C${String(which * 10 + index).padStart(10, '0')}`),
			format,
			status: 'confirmed',
			playedOn: `2026-08-0${index + 1}`,
			bestOf: 3,
			scoringType: 'side_out',
			gameTarget: 11,
			teamA: format === 'doubles' ? [code('tamsin'), code('bea')] : [code('tamsin')],
			teamB: format === 'doubles' ? [code('kit'), code('nell')] : [code('kit')],
			games,
			submittedBy: VERIFIED_EMAIL,
			createdAt: `2026-08-0${index + 1}T18:00:00Z`,
			decisions: []
		}))
	) as unknown as MockMatch[];
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate((matches) => {
		type Edit = { edit: (change: (state: MockState) => void) => void };
		(window as unknown as { __openMock: Edit }).__openMock.edit((state) => {
			let seq = Math.max(...state.matches.map((match) => match.seq));
			for (const match of matches) state.matches.push({ ...match, seq: ++seq });
		});
	}, added);
}
