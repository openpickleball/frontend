/**
 * Rename belongs to the account that opened it (frontend#517): another account that signs in here
 * must not get its dialog, what was typed in it, or its answer. Made-up organizers only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import YourOrganizers from './your-organizers.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	renameOrganizer: vi.fn()
}));

const membership = (organizer: string, name: string): OrganizerMembership => ({
	organizer,
	name,
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	trial: null
});

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'first@example.com' });
	session.organizers = [membership('G-TEST-0001', 'Saltmarsh Open Play')];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('closes for another account, which can open its own at once', async () => {
	vi.mocked(services.renameOrganizer).mockReturnValue(new Promise(() => {}));
	const screen = await render(YourOrganizers);
	const dialog = screen.getByRole('dialog');
	await screen.getByRole('button', { name: 'Rename Saltmarsh Open Play' }).click();
	await dialog.getByRole('textbox').fill('Typed by the first');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect
		.element(dialog.getByRole('button', { name: 'Save' }))
		.toHaveAttribute('aria-busy', 'true');

	session.apply({ status: 'signed_in', email: 'second@example.com' });
	session.organizers = [membership('G-TEST-0002', 'Fenwick Ladder')];
	session.mfaEnrolled = true;
	await expect.element(dialog, { timeout: 2000 }).not.toBeInTheDocument();

	await screen.getByRole('button', { name: 'Rename Fenwick Ladder' }).click();
	await expect.element(dialog.getByRole('textbox')).toHaveValue('Fenwick Ladder');
	await expect
		.element(dialog.getByRole('button', { name: 'Save' }))
		.toHaveAttribute('aria-busy', 'false');
});
