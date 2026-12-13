/**
 * Opened straight from an address (the dispute email), the match page can read the match before
 * the memberships are known. The read must run again once they are, so a member who did not
 * play still gets the match from the disputes list, not "We couldn't find this match".
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch } from '../testing.js';
import MatchView from './match-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	getMatch: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = null;
	session.mfaEnrolled = null;
	myCode.code = KIT;
	myCode.status = 'ready';
	mocked.getMatch.mockRejectedValue(
		new AppError({ kind: 'not_found', status: 404, code: 'not_found', message: 'x', fields: {} })
	);
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(MATCH);
});
afterEach(() => session.reset());

it('reads the match again once the memberships are known, and shows it to settle', async () => {
	await render(MatchView, { code: MATCH.code });
	await expect
		.element(page.getByRole('heading', { name: "We couldn't find this match" }))
		.toBeVisible();
	session.organizers = [
		{
			organizer: EVENT.organizer,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
	await expect.element(page.getByRole('region', { name: 'Settle this dispute' })).toBeVisible();
});
