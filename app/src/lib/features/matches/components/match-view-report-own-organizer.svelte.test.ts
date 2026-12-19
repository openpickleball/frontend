/**
 * A member of the Event's organizer reads a held match they did not play in from the holds list.
 * The "Event organizer" section is for the match's players, so it must not offer that member to
 * report their own organizer (frontend#472).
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
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const HELD = sampleMatch({ status: 'confirmed', event: EVENT, viewerSide: null });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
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
	myCode.code = KIT;
	myCode.status = 'ready';
	mocked.getMatch.mockRejectedValue(
		new AppError({ kind: 'not_found', status: 404, code: 'x', message: 'No.', fields: {} })
	);
	mocked.findHold.mockImplementation(async () => {
		matchCache.rememberHolds([{ match: HELD, vouched: false }]);
		return { match: HELD, vouched: false };
	});
});
afterEach(() => session.reset());

it('does not offer a member who did not play to report their own organizer', async () => {
	await render(MatchView, { code: HELD.code });
	// The page has read the match and the hold: the member can vouch for it.
	await expect.element(page.getByRole('button', { name: /vouch/i })).toBeVisible();
	await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
	expect(page.getByRole('button', { name: 'Report this organizer' }).elements()).toHaveLength(0);
	expect(page.getByRole('region', { name: 'Event organizer' }).elements()).toHaveLength(0);
});
