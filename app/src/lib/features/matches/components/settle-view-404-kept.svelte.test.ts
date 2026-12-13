/**
 * A correction's 404 reads the memberships again. When that read leaves none (the member was
 * removed, or the read failed), the page must keep the form, its 404 message and what was
 * entered (criterion 9), not read the list again and replace the form.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { sampleMatch } from '../testing.js';
import SettleView from './settle-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn()
}));
const find = vi.mocked(services.findOrganizerDispute);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });

beforeEach(() => {
	vi.resetAllMocks();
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
	find.mockImplementation(async () => (services.mayListOrganizerDisputes() ? MATCH : null));
});
afterEach(() => session.reset());

it('keeps the form, the 404 message and the reason when the memberships come back empty', async () => {
	// As `correctDisputedMatch` does: read the memberships again, then throw the 404.
	const settle = vi.fn(async () => {
		session.organizers = [];
		throw new AppError({
			kind: 'not_found',
			status: 404,
			code: 'not_found',
			message: 'Not found.',
			fields: {}
		});
	});
	await render(SettleView, { code: MATCH.code, settle });
	const reason = page.getByRole('textbox', { name: 'Reason' });
	await reason.fill('Checked the sheet.');
	await page.getByRole('button', { name: 'Save the correction' }).click();
	await expect
		.element(page.getByText(/You can't settle this dispute\. You may no longer be a member/))
		.toBeVisible();
	await new Promise((done) => setTimeout(done, 300));
	await expect
		.element(page.getByText(/You can't settle this dispute\. You may no longer be a member/))
		.toBeVisible();
	await expect.element(reason).toHaveValue('Checked the sheet.');
});
