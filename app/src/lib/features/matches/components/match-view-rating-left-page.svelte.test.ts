import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import type { Hold, Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// The player vouches and leaves the page before the holds list answers. The page is gone, so it
// must not read the match for its rating change, nor write to the shared cache (frontend#921).
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	getMatch: vi.fn(),
	vouchForMatch: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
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
});
afterEach(() => session.reset());

it('reads and keeps nothing once the page is gone after a vouch', async () => {
	const held = viewerMatch(
		{ a: true, b: true, decision: 'confirm' },
		{ status: 'confirmed', viewerState: 'needs-you' }
	);
	const hold = { match: held, vouched: false };
	matchCache.rememberHolds([hold]);
	mocked.findHold.mockResolvedValue(hold);
	mocked.getMatch.mockResolvedValue({ ...held, ratingChange: null });
	const screen = await render(MatchView, { code: held.code });
	await expect.poll(() => mocked.getMatch.mock.calls.length).toBe(1);

	// The answer to the vouch has no rating change, and the holds list stays out.
	const answer: Match = { ...held, viewerState: 'confirmed' };
	const late = Promise.withResolvers<Hold | null>();
	mocked.vouchForMatch.mockResolvedValue(answer);
	mocked.findHold.mockReturnValue(late.promise);
	await page.getByRole('button', { name: 'This match really happened' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Vouch for match' }).click();
	await expect.poll(() => mocked.findHold.mock.calls.length).toBe(2);

	await screen.unmount();
	const before = matchCache.get(held.code);
	late.resolve(null);
	await expect.poll(() => vi.mocked(toast).mock.calls.length).toBe(1);
	await new Promise((resolve) => setTimeout(resolve, 50));

	expect(mocked.getMatch).toHaveBeenCalledTimes(1);
	expect(matchCache.get(held.code)).toBe(before);
});
