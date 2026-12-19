/**
 * A deletion answered after another account signed in here leaves that player where they are
 * (frontend#652). Made-up addresses only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { deleteAccount } from '../services.js';
import { session } from '../session.svelte.js';
import DeleteAccountDialog from './delete-account-dialog.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	deleteAccount: vi.fn()
}));

afterEach(() => session.reset());

it('does not move the next account off its page', async () => {
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	vi.mocked(deleteAccount).mockImplementation(async () => {
		session.apply({ status: 'signed_in', email: 'wren@example.com' });
		return 'deleted';
	});
	const screen = await render(DeleteAccountDialog, {});
	await screen.getByRole('button', { name: 'Delete your account' }).click();
	await screen.getByLabelText('Type delete to confirm').fill('delete');
	await screen.getByRole('button', { name: 'Delete account' }).click();
	await vi.waitFor(() => expect(deleteAccount).toHaveBeenCalledOnce());
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(goto).not.toHaveBeenCalled();
});
