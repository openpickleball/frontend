import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { voidedMatch } from '../testing.js';
import StatusPanel from './status-panel.svelte';

// The panel of a voided match whose void can be, is or was disputed (plan `void-disputes`).
const handlers = () => ({ onconfirm: vi.fn(), ondispute: vi.fn(), onwithdraw: vi.fn() });
const open = { open: true, endsOn: '2027-01-11', canDisputeUntil: null } as const;
const panel = page.getByTestId('status-panel');

describe('StatusPanel for a voided match', () => {
	it('offers to dispute the void, with the last day to do it', async () => {
		const h = handlers();
		await render(StatusPanel, { match: voidedMatch(), ...h });
		await expect
			.element(panel.getByText(/you can dispute the void until 10 Jan 2027/))
			.toBeVisible();
		await expect.element(panel).toHaveAttribute('data-tone', 'plain');
		await panel.getByRole('button', { name: 'Dispute this void' }).click();
		expect(h.ondispute).toHaveBeenCalledOnce();
	});

	it('offers to withdraw an open dispute of theirs, and explains how it ends', async () => {
		const h = handlers();
		await render(StatusPanel, { match: voidedMatch({ ...open, mine: 'open' }), ...h });
		await expect.element(panel).toHaveAttribute('data-tone', 'disputed');
		await expect
			.element(panel.getByRole('button', { name: 'Dispute this void' }))
			.not.toBeInTheDocument();
		await panel.getByRole('button', { name: 'What does disputed void mean?' }).click();
		await expect.element(page.getByText(/by 11 Jan 2027, the void stands/)).toBeVisible();
		await panel.getByRole('button', { name: 'Withdraw my dispute' }).click();
		expect(h.onwithdraw).toHaveBeenCalledOnce();
	});

	it.each([
		['dispute-void', voidedMatch(), 'Dispute this void'],
		['withdraw-void', voidedMatch({ ...open, mine: 'open' }), 'Withdrawing…']
	] as const)('waits on the %s button while it is sent', async (busy, match, name) => {
		const h = handlers();
		await render(StatusPanel, { match, busy, ...h });
		const button = panel.getByRole('button', { name });
		await expect.element(button).toHaveAttribute('aria-busy', 'true');
		(button.element() as HTMLElement).click();
		expect(h.ondispute).not.toHaveBeenCalled();
		expect(h.onwithdraw).not.toHaveBeenCalled();
	});

	it('leads to the matches once a new match replaced this one, and not otherwise', async () => {
		const link = panel.getByRole('link', { name: 'Go to your matches' });
		const screen = await render(StatusPanel, {
			match: voidedMatch({ outcome: 'restored', mine: 'closed', canDisputeUntil: null }),
			matchesHref: '/matches',
			...handlers()
		});
		await expect.element(link).toHaveAttribute('href', '/matches');
		await screen.rerender({ match: voidedMatch({ outcome: 'upheld', canDisputeUntil: null }) });
		await expect.element(link).not.toBeInTheDocument();
	});
});
