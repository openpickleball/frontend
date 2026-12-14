/**
 * The invite route (frontend#517): one invite of one account at a time, and its key is passed on
 * nowhere. Made-up organizers and keys only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
const { accept } = vi.hoisted(() => ({
	accept: vi.fn<(key: string) => Promise<OrganizerMembership>>()
}));
vi.mock('#lib/features/organizer/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	acceptInvite: accept,
	readMemberships: async () => []
}));
// The backend says what the app knows. `invite-accept.svelte.test.ts` has the other answers.
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession: async () => ({ status: session.status, email: session.email })
}));

const JOINED: OrganizerMembership = {
	organizer: 'G-TEST-0001',
	name: 'Test Paddle League',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const open = (key = 'first-key') => render(Page, { params: { key } } as never);
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
	vi.resetAllMocks();
	accept.mockResolvedValue(JOINED);
	session.apply({ status: 'signed_in', email: 'first@example.com' });
	session.organizers = [];
	session.mfaEnrolled = true;
	myCode.status = 'ready';
});
afterEach(() => {
	myCode.reset();
	session.reset();
});

describe('the invite route', () => {
	it('keeps the address out of the Referer', async () => {
		await open();
		expect(document.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe(
			'no-referrer'
		);
	});

	it('starts again for another invite', async () => {
		const screen = await open();
		await screen.getByRole('button', { name: 'Accept invite' }).click();
		await expect.element(screen.getByText(/You are now an admin/)).toBeVisible();
		await screen.rerender({ params: { key: 'second-key' } } as never);
		await expect.element(screen.getByRole('button', { name: 'Accept invite' })).toBeVisible();
		expect(accept).toHaveBeenCalledOnce();
	});

	it('starts again for another account, and drops the answer of the first', async () => {
		let answer!: (joined: OrganizerMembership) => void;
		accept.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const screen = await open();
		await screen.getByRole('button', { name: 'Accept invite' }).click();
		await vi.waitFor(() => expect(accept).toHaveBeenCalledOnce());
		session.apply({ status: 'signed_in', email: 'second@example.com' });
		await expect.element(screen.getByText('second@example.com')).toBeVisible();
		answer(JOINED);
		await pause();
		expect(screen.container.textContent).not.toContain('You are now');
		await expect
			.element(screen.getByRole('button', { name: 'Accept invite' }))
			.toHaveAttribute('aria-disabled', 'false');
		expect(accept).toHaveBeenCalledOnce();
	});

	it('shows no invite while the session ends', async () => {
		const screen = await open();
		session.apply({ status: 'signed_out' });
		await expect
			.element(screen.getByRole('button', { name: 'Accept invite' }))
			.not.toBeInTheDocument();
	});
});
