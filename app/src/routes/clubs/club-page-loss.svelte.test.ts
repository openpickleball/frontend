/** A club's admin page goes once the account is no admin of it any more (frontend#518). Made-up names. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import Page from './[code]/manage/+page.svelte';

vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(),
	afterNavigate: vi.fn()
}));

const OSIER = { club: 'C-TEST-0001', name: 'Osier Lane Club', city: '', region: '' };
const OTHER = { ...OSIER, club: 'C-TEST-0002', name: 'Alder Court' };
const show = () => render(Page, { params: { code: OSIER.club }, data: {} } as never);
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
	vi.mocked(invalidateAll).mockClear();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER, OTHER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('runs the load once when the club is gone, whatever else the account has', async () => {
	await show();
	session.clubs = [OTHER];
	await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	session.clubs = [OTHER];
	await settled();
	expect(invalidateAll).toHaveBeenCalledOnce();
});

it('keeps the page and its club through a read that failed', async () => {
	const screen = await show();
	session.clubsFailed = true;
	await settled();
	expect(invalidateAll).not.toHaveBeenCalled();
	await expect.element(screen.getByRole('heading', { level: 1, name: OSIER.name })).toBeVisible();
});

it('shows nothing of the club to another account that signs in here', async () => {
	const screen = await show();
	session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
	await expect.element(screen.getByText(OSIER.name)).not.toBeInTheDocument();
	// Their clubs are unknown after a failed read, so the load runs again and says so.
	session.clubsFailed = true;
	await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
});
