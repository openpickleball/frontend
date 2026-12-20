/**
 * Another tab shares the sign-in cookie and can change the account while the listing dialog is open
 * (frontend#512). The change must not go out as that account. Made-up organizers only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import YourOrganizers from './your-organizers.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));
const { refreshSession } = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession
}));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	setOrganizerListing: vi.fn(),
	// What the backend has now: the same as the app.
	freshMembership: vi.fn(async () => MEMBERSHIP)
}));
const setListing = vi.mocked(services.setOrganizerListing);

const EMAIL = 'admin@example.com';
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-TEST-0002',
	name: 'Fenwick Ladder',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};

beforeEach(() => {
	refreshSession.mockResolvedValue({ status: 'signed_in', email: EMAIL });
	setListing.mockResolvedValue(undefined);
	session.apply({ status: 'signed_in', email: EMAIL });
	session.organizers = [MEMBERSHIP];
	session.mfaEnrolled = true;
});
afterEach(() => {
	vi.clearAllMocks();
	session.reset();
});

async function opened() {
	const screen = await render(YourOrganizers);
	await screen.getByRole('button', { name: 'List on openpb.org, Fenwick Ladder' }).click();
	const dialog = screen.getByRole('dialog');
	await expect.element(dialog).toBeVisible();
	return { dialog, action: dialog.getByRole('button', { name: 'List organizer' }) };
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

it.each([
	['another account', { status: 'signed_in', email: 'second@example.com' }],
	['nobody', { status: 'signed_out' }]
])('sends nothing and says nothing when %s is signed in now', async (_, state) => {
	const { dialog, action } = await opened();
	refreshSession.mockResolvedValue(state);
	await action.click();
	await pause();
	expect(setListing).not.toHaveBeenCalled();
	expect(toast).not.toHaveBeenCalled();
	expect(dialog.getByRole('alert').elements()).toHaveLength(0);
});

it('sends nothing when the backend can not say, and shows the ordinary error', async () => {
	const { dialog, action } = await opened();
	refreshSession.mockRejectedValue(
		new AppError({
			kind: 'network',
			status: null,
			code: 'network',
			message: 'Nothing reached the server.',
			fields: {}
		})
	);
	await action.click();
	await expect.element(dialog.getByRole('alert')).toMatchTextContent('Nothing reached the server.');
	expect(setListing).not.toHaveBeenCalled();
	await expect.element(action).toHaveAttribute('aria-busy', 'false');
});
