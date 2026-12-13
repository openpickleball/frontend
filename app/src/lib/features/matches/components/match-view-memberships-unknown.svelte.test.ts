/**
 * Opened from an address, a disputed Event match the viewer reads through `GET matches/{code}`
 * can answer before the memberships are known. Whether a member may settle it is unknown then,
 * so the page shows neither the report section nor the settle section until they are.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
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

const ORGANIZER = 'O-TEST-0001';
const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: ORGANIZER };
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
	mocked.getMatch.mockResolvedValue(MATCH);
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockImplementation(async () =>
		services.mayListOrganizerDisputes() ? MATCH : null
	);
});
afterEach(() => session.reset());

it('shows neither section until the memberships are known, then the settle section', async () => {
	await render(MatchView, { code: MATCH.code });
	await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
	await new Promise((done) => setTimeout(done, 200));
	await expect
		.element(page.getByRole('region', { name: 'Event organizer' }))
		.not.toBeInTheDocument();
	await expect
		.element(page.getByRole('region', { name: 'Settle this dispute' }))
		.not.toBeInTheDocument();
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
	session.mfaEnrolled = true;
	await expect.element(page.getByRole('region', { name: 'Settle this dispute' })).toBeVisible();
	await expect
		.element(page.getByRole('region', { name: 'Event organizer' }))
		.not.toBeInTheDocument();
});
