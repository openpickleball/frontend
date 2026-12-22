/** What the listing dialog says when a sent change got no clear answer (frontend#512). Made-up organizers only. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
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

it.each<[AppErrorKind, number | null, string]>([
	['network', null, 'Check your connection and try again.'],
	['server', 503, 'Something went wrong on our side. Wait a moment, then try again.']
])(
	'says that it can not tell after a sent change fails with %s, and stays',
	async (kind, status, advice) => {
		setListing.mockRejectedValue(
			new AppError({ kind, status, code: 'x', message: 'It failed.', fields: {} })
		);
		const { dialog, action } = await opened();
		await action.click();
		const alert = dialog.getByRole('alert');
		await expect.element(alert).toMatchTextContent(`We can't tell if that worked. ${advice}`);
		await expect.element(alert).toHaveFocus();
		await expect.element(action).toHaveAttribute('aria-busy', 'false');
	}
);
