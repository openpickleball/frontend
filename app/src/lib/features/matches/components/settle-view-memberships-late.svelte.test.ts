/**
 * Opened straight from an address, the correction page can mount before the memberships are
 * read again (the layout reads them after sign-in). It must wait for them, not decide at once
 * that the member may not list disputes and say the dispute isn't open.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { sampleMatch } from '../testing.js';
import SettleView from './settle-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn()
}));
const list = vi.mocked(services.findOrganizerDispute);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = null;
	session.mfaEnrolled = null;
});
afterEach(() => session.reset());

it('waits for the memberships, then reads the disputes list', async () => {
	list.mockImplementation(async () => (services.mayListOrganizerDisputes() ? MATCH : null));
	await render(SettleView, { code: MATCH.code });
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
	await expect.element(page.getByRole('heading', { name: 'First team' })).toBeVisible();
	await expect
		.element(page.getByText("This dispute isn't open for you to settle."))
		.not.toBeInTheDocument();
});
