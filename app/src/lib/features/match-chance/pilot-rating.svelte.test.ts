/**
 * Check your chance and Find even teams once the pilot is open (frontend#911). Both answers list
 * other players' ratings too, so neither says "your". Made-up players, ratings and chances.
 */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchResult } from '#lib/features/find-players/index.js';
import { PILOT_ANY, labelSays } from '#lib/ui/demonstration-badge/testing.js';
import { noteSentences } from './copy.js';
import EvenTeams from './even-teams.svelte';
import { fetchEvenTeams } from './even-teams.js';
import MatchChanceForm from './match-chance.svelte';
import type { ChanceQuestion, MatchChance } from './services.js';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

const code = (random: string) => buildCode('player', random) as PlayerCode;
const ME = code('4RWN8TQ');
const NAMES = { [code('9HJD3XK')]: 'Ada', [code('M2CF7YP')]: 'Bo', [code('T6BZ0NQ')]: 'Cleo' };

const lookup = async (wanted: PlayerCode): Promise<SearchResult> => ({
	ok: true,
	items: [{ code: wanted, name: NAMES[wanted] }]
});
const answer = async ({ format, team, opponents }: ChanceQuestion): Promise<MatchChance> => {
	const rating = { value: 3.4, reliabilityLevel: 'building' as const };
	return {
		format,
		gameTarget: 11,
		winBy: 2,
		bestOf: 1,
		winPercent: 52,
		players: [
			...team.map((one) => ({ code: one, side: 'team' as const, rating })),
			...opponents.map((one) => ({ code: one, side: 'opponents' as const, rating }))
		],
		unrated: [],
		demonstration: true
	};
};
const available = async () => 'on' as const;

/** Adds a player in each empty box, then presses the button. */
async function ask(press: string) {
	for (const [wanted, name] of Object.entries(NAMES)) {
		await page.getByRole('combobox').first().fill(wanted);
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('button', { name: `Remove ${name}` })).toBeVisible();
	}
	await page.getByRole('button', { name: press, exact: true }).click();
}

it('calls the chance an estimate from pilot ratings, and explains them', async () => {
	await render(MatchChanceForm, {
		own: ME,
		name: 'Tamsin Vale',
		format: 'doubles',
		lookup,
		deps: { fetch: answer, available }
	});
	await ask('Check your chance');
	expect(await labelSays('Your estimated chance')).toBe(PILOT_ANY);
	const note =
		'This is an estimate from pilot ratings, not a promise. It can change when ratings do.';
	await expect.element(page.getByText(note, { exact: true })).toBeVisible();
	expect(noteSentences('singles')).toBe(`${note} It hasn't been checked on singles matches yet.`);
});

it('explains the ratings behind even teams the same way', async () => {
	await render(EvenTeams, {
		own: ME,
		name: 'Tamsin Vale',
		lookup,
		deps: { fetch: (question) => fetchEvenTeams(question, answer), available }
	});
	await ask('Find even teams');
	expect(await labelSays(null)).toBe(PILOT_ANY);
});
