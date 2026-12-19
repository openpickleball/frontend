/** What the link pages (frontend#520) need of `SignOutButton`: the page it is for, a hold and a label. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import SignOutButton from './sign-out-button.svelte';

const { logout } = vi.hoisted(() => ({ logout: vi.fn<() => Promise<void>>() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	logout
}));

beforeEach(() => {
	vi.resetAllMocks();
	logout.mockResolvedValue();
});

describe('SignOutButton', () => {
	it.each([
		['worked', '/account/login', () => Promise.resolve()],
		['failed', '/account/sign-out', () => Promise.reject(new Error('made-up'))]
	])('goes where the page it is for leads when the sign out %s', async (_, path, answer) => {
		logout.mockImplementation(answer);
		const invite = '/organizer/invites/made-up-key';
		const screen = await render(SignOutButton, { from: () => ({ pathname: invite, search: '' }) });
		await screen.getByRole('button', { name: 'Sign out' }).click();
		await vi.waitFor(() =>
			expect(vi.mocked(goto).mock.calls).toEqual([
				[
					`${path}?next=${encodeURIComponent(invite)}`,
					expect.objectContaining({ replaceState: true })
				]
			])
		);
	});

	it('does nothing while it is held, and works once it is not', async () => {
		const screen = await render(SignOutButton, { held: true });
		const button = screen.getByRole('button', { name: 'Sign out' });
		await expect.element(button).toHaveAttribute('aria-disabled', 'true');
		(button.element() as HTMLElement).click();
		expect(logout).not.toHaveBeenCalled();
		await screen.rerender({ held: false });
		await expect.element(button).toHaveAttribute('aria-disabled', 'false');
		(button.element() as HTMLElement).click();
		expect(logout).toHaveBeenCalledOnce();
	});

	it('can say something else', async () => {
		const screen = await render(SignOutButton, { label: 'Try signing out again' });
		await expect
			.element(screen.getByRole('button', { name: 'Try signing out again', exact: true }))
			.toBeVisible();
	});
});
