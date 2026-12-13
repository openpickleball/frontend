/** The match page's Details: win by and a score cap show only when they are unusual (frontend#571). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, games, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
});
afterEach(() => session.reset());

/** The terms and values in Details, such as `Games to: 11`. */
async function details(overrides: Partial<Match>) {
	const match = viewerMatch({}, overrides);
	matchCache.remember(match);
	mocked.getMatch.mockResolvedValue(match);
	const screen = await render(MatchView, { code: match.code });
	const region = screen.getByRole('region', { name: 'Details' });
	await expect.element(region).toBeVisible();
	const rows = [...region.element().querySelectorAll('dl > div')].map(
		(row) =>
			`${row.querySelector('dt')?.textContent?.trim()}: ${row.querySelector('dd')?.textContent?.trim()}`
	);
	return rows.filter((row) => !row.startsWith('Match code'));
}

const USUAL = ['Games to: 11', 'Scoring: Side-out'];

it('shows the score cap when there is one, and not a win by of 2', async () => {
	expect(await details({ winBy: 2, scoreCap: 15, bestOf: 1, games: games([15, 14]) })).toEqual([
		...USUAL,
		'Score cap: 15'
	]);
});

it('shows win by when it is 1, and no cap when there is none', async () => {
	expect(await details({ winBy: 1, scoreCap: null, bestOf: 1, games: games([12, 11]) })).toEqual([
		...USUAL,
		'Win by: 1'
	]);
});
