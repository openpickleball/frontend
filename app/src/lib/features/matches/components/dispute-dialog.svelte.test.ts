import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { viewerMatch } from '../testing.js';
import DisputeDialog from './dispute-dialog.svelte';

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
/** A pending event match: the player can't correct it, so the dialog is about the score. */
const match = viewerMatch({}, { event: EVENT });

describe('DisputeDialog', () => {
	it('asks for no reason, and says a player disputes a match once', async () => {
		await render(DisputeDialog, { open: true, match, onconfirm: vi.fn() });
		const dialog = page.getByRole('alertdialog', { name: 'Dispute this score?' });
		await expect.element(dialog).toBeVisible();
		await expect.element(dialog.getByText(/withdraw your dispute later/)).toBeVisible();
		await expect.element(dialog.getByText(/only dispute a match once/)).toBeVisible();
		await expect.element(dialog.getByText(/undo/)).not.toBeInTheDocument();
		await expect.element(dialog.getByRole('textbox')).not.toBeInTheDocument();
	});

	it('opens with focus on Cancel, the safe choice', async () => {
		await render(DisputeDialog, { open: true, match, onconfirm: vi.fn() });
		await expect.element(page.getByRole('button', { name: 'Cancel' })).toHaveFocus();
	});

	it('Cancel closes the dialog and disputes nothing', async () => {
		const onconfirm = vi.fn();
		await render(DisputeDialog, { open: true, match, onconfirm });
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
		expect(onconfirm).not.toHaveBeenCalled();
	});

	it('Escape closes it too', async () => {
		const onconfirm = vi.fn();
		await render(DisputeDialog, { open: true, match, onconfirm });
		await userEvent.keyboard('{Escape}');
		await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
		expect(onconfirm).not.toHaveBeenCalled();
	});

	it('"Dispute score" disputes once and closes the dialog', async () => {
		const onconfirm = vi.fn();
		await render(DisputeDialog, { open: true, match, onconfirm });
		await page.getByRole('button', { name: 'Dispute score' }).click();
		expect(onconfirm).toHaveBeenCalledOnce();
		await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
	});

	it('asks if a pending match the player can correct is wrong, and points to the correction', async () => {
		await render(DisputeDialog, { open: true, match: viewerMatch(), onconfirm: vi.fn() });
		const dialog = page.getByRole('alertdialog', { name: 'Is this match wrong?' });
		await expect
			.element(dialog.getByText(/If only the score is wrong, correct the score instead/))
			.toBeVisible();
		await expect.element(dialog.getByRole('button', { name: 'Dispute match' })).toBeVisible();
	});

	it("says some disputes are settled by the event's organizer on an event match", async () => {
		await render(DisputeDialog, { open: true, match, onconfirm: vi.fn() });
		await expect
			.element(page.getByRole('alertdialog').getByText(/the event's organizer can settle/))
			.toBeVisible();
	});

	it('says a player may be able to correct the score after a dispute of a confirmed match', async () => {
		const confirmed = viewerMatch({}, { status: 'confirmed' });
		await render(DisputeDialog, { open: true, match: confirmed, onconfirm: vi.fn() });
		const dialog = page.getByRole('alertdialog', { name: 'Dispute this match?' });
		await expect.element(dialog.getByText(/may then be able to correct the score/)).toBeVisible();
		await expect.element(dialog.getByRole('button', { name: 'Dispute match' })).toBeVisible();
	});
});
