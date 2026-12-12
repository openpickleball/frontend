import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { viewerMatch } from '../testing.js';
import StatusPanel from './status-panel.svelte';

// Correct comes before Dispute only where the panel offers both. Everywhere else it stays last.
it.each([
	['a match the player disputed', viewerMatch({ decision: 'dispute' }, { status: 'disputed' })],
	['a pending match after a withdraw', viewerMatch({ decision: 'withdraw' })]
])('keeps Correct the score last on %s, held or not', async (_name, match) => {
	for (const hold of [undefined, { vouched: false }]) {
		const screen = await render(StatusPanel, {
			match,
			hold,
			correctHref: '/matches/M-7QK2-H9WD-3NF0/correct',
			onconfirm: vi.fn(),
			ondispute: vi.fn()
		});
		const ids = [
			...screen.container.querySelectorAll('a, button:not([data-slot="info-button"])')
		].map((el) => el.id);
		const first = match.status === 'disputed' ? 'withdraw-button' : 'confirm-button';
		expect(ids).toEqual([first, ...(hold ? ['vouch-button'] : []), 'correct-button']);
		screen.unmount();
	}
});
