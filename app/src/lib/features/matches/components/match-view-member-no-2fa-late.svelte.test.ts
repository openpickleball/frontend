/**
 * A player who is also a member of the Event's organizer, with two-factor off, opens a disputed
 * Event match from its address. The match read answers before the memberships, and the
 * memberships and `mfaEnrolled === false` then arrive together. The account may not list
 * disputes, so the page must settle on "not listed" and show the report section, whatever the
 * timing.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, sampleMatch } from '../testing.js';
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

const ORGANIZER = 'O-TEST-0001';
const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: ORGANIZER };
// Tamsin plays in it, on side A.
const MATCH = sampleMatch({ status: 'disputed', event: EVENT, viewerSide: 'a' });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = null;
	session.mfaEnrolled = null;
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.getMatch.mockResolvedValue(MATCH);
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockImplementation(async () =>
		services.mayListOrganizerDisputes() ? MATCH : null
	);
});
afterEach(() => session.reset());

it('shows the report section once the memberships and two-factor off arrive together', async () => {
	await render(MatchView, { code: MATCH.code });
	await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
	await vi.waitFor(() => expect(mocked.getMatch).toHaveBeenCalled());
	await new Promise((done) => setTimeout(done, 100));
	session.organizers = [
		{
			organizer: ORGANIZER,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = false;
	await expect.element(page.getByRole('region', { name: 'Event organizer' })).toBeVisible();
	await expect
		.element(page.getByRole('region', { name: 'Settle this dispute' }))
		.not.toBeInTheDocument();
});
