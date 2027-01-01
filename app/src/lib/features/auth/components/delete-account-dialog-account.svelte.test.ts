/** The delete dialog names the account it deletes. Made-up addresses only. */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { deleteAccount } from '../services.js';
import { session } from '../session.svelte.js';
import DeleteAccountDialog from './delete-account-dialog.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	deleteAccount: vi.fn()
}));

afterEach(() => session.reset());

it('shows the email address of the account', async () => {
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	const screen = await render(DeleteAccountDialog, {});
	await screen.getByRole('button', { name: 'Delete your account' }).click();
	await expect
		.element(screen.getByRole('alertdialog'))
		.toHaveAccessibleDescription(/quill@example\.com/);
});

it('deletes nothing once another account is signed in under the open dialog', async () => {
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	const screen = await render(DeleteAccountDialog, {});
	await screen.getByRole('button', { name: 'Delete your account' }).click();
	await screen.getByLabelText('Type delete to confirm').fill('delete');
	session.apply({ status: 'signed_in', email: 'wren@example.com' });
	await expect.element(screen.getByRole('alertdialog')).not.toBeInTheDocument();
	expect(deleteAccount).not.toHaveBeenCalled();
});
