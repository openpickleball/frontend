/**
 * Defect: the club's edit (frontend#518) compared with the club as it is now, not as the dialog
 * opened with it, and so sent back a value another admin had changed. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { OSIER } from './clubs-testing.js';
import ManageClubPage from './manage-club-page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	updateClub: vi.fn()
}));
const update = vi.mocked(services.updateClub);

beforeEach(() => {
	update.mockReset().mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

async function editing() {
	const screen = await render(ManageClubPage, { code: OSIER.club });
	const dialog = screen.getByRole('dialog');
	await screen.getByRole('button', { name: 'Edit' }).click();
	await expect.element(dialog).toBeVisible();
	const field = (name: string) => dialog.getByRole('textbox', { name });
	const press = (name: string) => dialog.getByRole('button', { name }).click();
	return {
		dialog,
		open,
		press,
		name: field('Club name'),
		region: field('State or region (optional)')
	};
}

it('never sends back a city another admin changed while it was open', async () => {
	const { dialog, press, region } = await editing();
	session.clubs = [{ ...OSIER, city: 'Saltmere' }];
	await region.fill('South Fen');
	await press('Save');
	await expect.element(dialog).not.toBeInTheDocument();
	expect(update).toHaveBeenCalledExactlyOnceWith(OSIER.club, { region: 'South Fen' });
});
