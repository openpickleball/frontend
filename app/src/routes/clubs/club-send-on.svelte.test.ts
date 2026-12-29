/**
 * `/clubs/{code}` sends an admin of the club on to its admin page (frontend#993). Anyone else is
 * stopped by the load, or here once they are no admin any more. Made-up names.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { goto, invalidateAll } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import Page from './[code]/+page.svelte';

vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));

const OSIER = { club: 'C-TEST-0001', name: 'Osier Lane Club', city: '', region: '' };
const OTHER = { ...OSIER, club: 'C-TEST-0002', name: 'Alder Court' };
const MANAGE = '/clubs/C-TEST-0001/manage';
const show = (code = OSIER.club) => render(Page, { params: { code }, data: {} } as never);
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
	vi.clearAllMocks();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER, OTHER];
	session.mfaEnrolled = true;
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

it('sends an admin on once, in place of its own history entry', async () => {
	const screen = await show();
	await vi.waitFor(() => expect(goto).toHaveBeenCalled());
	// The same clubs read again are no reason to go twice.
	session.clubs = [{ ...OSIER }, OTHER];
	await settled();
	expect(goto).toHaveBeenCalledExactlyOnceWith(MANAGE, { replaceState: true });
	await expect.element(screen.getByRole('heading', { level: 1, name: 'Club' })).toBeVisible();
	await expect.element(screen.getByRole('status')).toHaveTextContent('Loading the club…');
	expect(document.title).toBe('Club · OPEN Pickleball');
	// It holds nothing to manage: that is the admin page.
	await expect.element(screen.getByText(OSIER.name)).not.toBeInTheDocument();
});

it('goes to the code as OPEN writes it', async () => {
	await show(OSIER.club.toLowerCase());
	await vi.waitFor(() =>
		expect(goto).toHaveBeenCalledExactlyOnceWith(MANAGE, { replaceState: true })
	);
});

it('sends an account that is no admin of the club nowhere, and runs the load again', async () => {
	session.clubs = [OTHER];
	await show();
	await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	await settled();
	expect(goto).not.toHaveBeenCalled();
});
