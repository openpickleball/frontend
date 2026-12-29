/**
 * Defect: the club's edit (frontend#518) forgot to say why the name is read-only once its first
 * message was gone. Made-up clubs only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { NAME_LOCKED } from '../copy.js';
import * as services from '../services.js';
import { OSIER, conflict, refusal } from './clubs-testing.js';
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
	const open = () => screen.getByRole('button', { name: 'Edit' }).click();
	await open();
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

it('says why a locked name is read-only, also after Cancel and Edit', async () => {
	update.mockRejectedValueOnce(conflict('name_locked'));
	const { dialog, open, press, name } = await editing();
	await name.fill('Another name');
	await press('Save');
	await expect.element(name).toHaveAttribute('readonly');
	await expect.element(name).toHaveAccessibleDescription(NAME_LOCKED);
	// So a screen reader reads the field, with the reason.
	await expect.element(name).toHaveFocus();
	await press('Cancel');
	await expect.element(dialog).not.toBeInTheDocument();
	await open();
	await expect.element(name).toHaveAttribute('readonly');
	await expect.element(dialog.getByText(NAME_LOCKED)).toBeVisible();
	await expect.element(name).toHaveAccessibleDescription(NAME_LOCKED);
});

it('still says it when a later save fails for another reason', async () => {
	update.mockRejectedValueOnce(conflict('name_locked')).mockRejectedValueOnce(refusal());
	const { dialog, press, name, region } = await editing();
	await name.fill('Another name');
	await press('Save');
	await expect.element(name).toHaveAttribute('readonly');
	await region.fill('South Fen');
	await press('Save');
	await expect
		.element(dialog.getByRole('alert'))
		.toHaveTextContent('Something went wrong on our side.');
	await expect.element(dialog.getByText(NAME_LOCKED)).toBeVisible();
	await expect.element(name).toHaveAccessibleDescription(NAME_LOCKED);
});
