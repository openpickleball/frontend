/**
 * The report dialog that a player's picture and a club's share. What it does for a player is in
 * `report-picture-dialog.svelte.test.ts`: here is what the caller chooses.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import ReportPictureFormDialog from './report-picture-form-dialog.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const refusal = (kind: AppError['kind'], status: number) =>
	new AppError({ kind, status, code: 'x', message: 'Refused.', fields: {} });

const send = vi.fn<(reason: string) => Promise<void>>();
beforeEach(() => void send.mockReset().mockResolvedValue());

async function open() {
	const screen = await render(ReportPictureFormDialog, {
		note: 'It goes to the ducks.',
		reasons: [
			{ value: 'quack', label: 'It quacks' },
			{ value: 'other', label: 'Something else' }
		],
		returnTo: '/clubs/C-TEST-0001?a=b',
		alreadyReported: 'The ducks have it already.',
		send
	});
	await screen.getByRole('button', { name: 'Report picture' }).click();
	return { screen, dialog: screen.getByRole('dialog', { name: 'Report this picture' }) };
}
async function sent() {
	const { screen, dialog } = await open();
	await dialog.getByRole('radio', { name: 'It quacks' }).click();
	await dialog.getByRole('button', { name: 'Send report' }).click();
	return { screen, dialog };
}

it('has the note and the reasons it is given, and sends the one that was picked', async () => {
	const { screen, dialog } = await open();
	await expect.element(dialog.getByText('It goes to the ducks.')).toBeVisible();
	const labels = dialog.getByRole('radio').elements();
	expect(labels.map((radio) => radio.textContent?.trim())).toEqual(['It quacks', 'Something else']);
	await dialog.getByRole('radio', { name: 'It quacks' }).click();
	await dialog.getByRole('button', { name: 'Send report' }).click();
	await expect.element(dialog).not.toBeInTheDocument();
	expect(send.mock.calls).toEqual([['quack']]);
	await expect.element(screen.getByRole('button', { name: 'Report picture' })).toBeVisible();
});

it('says in its own words that there is an open report', async () => {
	send.mockRejectedValueOnce(refusal('conflict', 409));
	const { dialog } = await sent();
	await expect.element(dialog.getByRole('alert')).toHaveTextContent('The ducks have it already.');
});

it('comes back to the page it is given after a sign in', async () => {
	send.mockRejectedValueOnce(refusal('unauthenticated', 401));
	const { dialog } = await sent();
	await expect
		.element(dialog.getByRole('link', { name: 'Sign in' }))
		.toHaveAttribute('href', `/account/login?next=${encodeURIComponent('/clubs/C-TEST-0001?a=b')}`);
});
