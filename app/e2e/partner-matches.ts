import type { Page } from '@playwright/test';
import { CLUB_PLAYERS, MEMBER_PLAYERS, PLAYERS } from '../src/lib/mocks/fixtures';

const everyone = [...PLAYERS, ...MEMBER_PLAYERS, ...CLUB_PLAYERS];
export const codeOf = (key: string) => everyone.find((p) => p.key === key)!.code;

/** How many matches Tamsin won 11 to 9 with each partner, and by how much they beat the ratings. */
const TOGETHER: readonly [partner: string, matches: number, difference: number][] = [
	['oren', 8, 0.012],
	['bea', 7, -0.031],
	['idris', 6, 0.048],
	['kit', 5, 0.032],
	['rosa', 5, 0.009],
	['nell', 5, 0],
	['keeper', 5, -0.12],
	['warden', 2, 0.02],
	['scorer', 1, 0.02],
	['saul', 1, 0.02]
];

/** Replaces Tamsin's doubles matches with these. Load a page after it. */
export async function seedPartners(page: Page) {
	const matches = TOGETHER.flatMap(([key, count, difference]) =>
		Array.from({ length: count }, (_, index) => ({
			code: `M-${key}-${index}`,
			partner: codeOf(key),
			others: ['oren', 'bea'].includes(key)
				? [codeOf('kit'), codeOf('nell')]
				: [codeOf('oren'), codeOf('bea')],
			expectedShare: 11 / 20 - difference
		}))
	);
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		({ matches, tamsin }) =>
			window.__openMock!.edit((state) => {
				const like = state.matches.find((m) => m.format === 'doubles' && m.status === 'confirmed')!;
				let seq = Math.max(...state.matches.map((match) => match.seq));
				for (const match of state.matches) {
					if (match.format !== 'singles') match.status = 'voided';
				}
				for (const { code, partner, others, expectedShare } of matches) {
					state.matches.push({
						...structuredClone(like),
						code,
						status: 'confirmed',
						hold: undefined,
						bestOf: 1,
						teamA: [tamsin, partner],
						teamB: others,
						games: [{ a: 11, b: 9 }],
						expectedShare,
						seq: ++seq
					});
				}
			}),
		{ matches, tamsin: codeOf('tamsin') }
	);
}
