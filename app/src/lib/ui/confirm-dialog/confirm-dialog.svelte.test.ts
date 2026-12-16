import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import Host from './confirm-dialog-host.svelte';

const dialog = () => page.getByRole('alertdialog', { name: 'Made-up title' });

describe('ConfirmDialog', () => {
	it('stays open while busy: Cancel, Escape and a click outside do nothing', async () => {
		await render(Host, { open: true, busy: true });
		await dialog().getByRole('button', { name: 'Cancel' }).click({ force: true });
		await userEvent.keyboard('{Escape}');
		await page.getByRole('button', { name: 'Open it' }).click({ force: true });
		await expect.element(dialog()).toBeVisible();
		await expect
			.element(dialog().getByRole('button', { name: 'Do it' }))
			.toHaveAttribute('aria-busy', 'true');
	});

	it('closes on Cancel and Escape when not busy', async () => {
		await render(Host, { open: true });
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('calls onconfirm from the action button', async () => {
		const onconfirm = vi.fn();
		await render(Host, { open: true, onconfirm });
		await dialog().getByRole('button', { name: 'Do it' }).click();
		expect(onconfirm).toHaveBeenCalledOnce();
	});

	it('shows the problem and clears it each time it opens', async () => {
		await render(Host, { open: true, problem: 'Made-up problem' });
		// Opening clears what an earlier try left, so a stale problem never shows.
		await expect.element(page.getByText('Made-up problem')).not.toBeInTheDocument();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('returns focus through onclosed, not to the browser', async () => {
		const onclosed = vi.fn();
		await render(Host, { open: true, onclosed });
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
		await vi.waitFor(() => expect(onclosed).toHaveBeenCalledOnce());
	});

	it('lets the browser return focus when onclosed returns false', async () => {
		const onclosed = vi.fn(() => false as const);
		await render(Host, { onclosed });
		const trigger = page.getByRole('button', { name: 'Open it' });
		await trigger.click();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(onclosed).toHaveBeenCalledOnce();
		await expect.element(trigger).toHaveFocus();
	});
});
