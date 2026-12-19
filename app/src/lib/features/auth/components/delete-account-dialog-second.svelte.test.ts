/**
 * The delete dialog opened again while an earlier deletion is still out (frontend#652), as after the
 * back button. A second one can't start: the first one's end would let go of Sign out too early.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { deleteAccount } from '../services.js';
import { session } from '../session.svelte.js';
import DeleteAccountDialog from './delete-account-dialog.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	deleteAccount: vi.fn()
}));

const button = () =>
	page
		.getByRole('alertdialog', { name: 'Delete your account?' })
		.getByRole('button', { name: /Delete account|Deleting/ });

beforeEach(() => {
	vi.mocked(deleteAccount).mockReset();
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});
afterEach(() => session.reset());

async function open() {
	await render(DeleteAccountDialog, { open: true });
	await page.getByLabelText('Type delete to confirm').fill('delete');
}

it('holds Delete while another deletion is out, and lets go after it', async () => {
	session.deleting = true;
	await open();
	expect(button().element().getAttribute('aria-disabled')).toBe('true');
	(button().element() as HTMLElement).click();
	expect(deleteAccount).not.toHaveBeenCalled();
	// This dialog's own deletion is not the one that is out.
	expect(button().element().querySelector('svg')).toBeNull();
	session.deleting = false;
	await expect.element(button()).toHaveAttribute('aria-disabled', 'false');
});

it('shows its own deletion as busy', async () => {
	let finish = () => {};
	vi.mocked(deleteAccount).mockImplementation(async () => {
		session.deleting = true;
		await new Promise<void>((resolve) => (finish = resolve));
		session.deleting = false;
		return 'deleted';
	});
	await open();
	await button().click();
	await vi.waitFor(() => expect(button().element().querySelector('svg')).not.toBeNull());
	expect(button().element().getAttribute('aria-disabled')).toBe('true');
	finish();
});
