/**
 * An edit that is refused because OPEN took the club down (frontend#993): the clubs are read again
 * behind the open dialog, which keeps what was typed and says why. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { OSIER, takenDown } from './clubs-testing.js';
import ManageClubPage from './manage-club-page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	updateClub: vi.fn()
}));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER];
	session.mfaEnrolled = true;
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

it('keeps the typed values and the error, and the page has the notice', async () => {
	vi.mocked(services.updateClub).mockImplementationOnce(async () => {
		// What the real one does before it throws: the clubs, read again.
		session.clubs = [{ ...OSIER, taken_down: true }];
		throw takenDown();
	});
	const screen = await render(ManageClubPage, { code: OSIER.club });
	await screen.getByRole('button', { name: 'Edit' }).click();
	const dialog = screen.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'City (optional)' }).fill('Saltmere');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect.element(dialog.getByRole('alert')).toMatchTextContent('took this club down');
	await expect
		.element(dialog.getByRole('textbox', { name: 'City (optional)' }))
		.toHaveValue('Saltmere');
	await expect.element(screen.getByTestId('club-taken-down')).toBeInTheDocument();
});
