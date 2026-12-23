import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createOfflineQueue } from '../queue.svelte.js';
import { memoryStore } from '../store.js';
import * as notice from './queue-notice.svelte';
import QueueNoticeLate from './queue-notice-late.svelte';

// Made-up players and account.
async function setup(waiting: number, load: () => Promise<typeof notice>) {
	const queue = createOfflineQueue({
		store: memoryStore(),
		send: async () => ({ kind: 'retry', offline: true }),
		online: () => false,
		newId: () => 'n1',
		exclusive: (work) => work()
	});
	await queue.setAccount('avery.nightjar@example.test');
	if (waiting > 0) {
		await queue.add({
			own: 'P-AAAA-BBBB',
			body: {
				format: 'singles',
				played_on: '2026-11-11',
				team_a: ['P-AAAA-BBBB'],
				team_b: ['P-CCCC-DDDD'],
				games: [{ team_a: 11, team_b: 6 }]
			},
			form: {}
		});
	}
	return render(QueueNoticeLate, { queue, onfix: vi.fn(), load });
}

const failing = () =>
	vi.fn(async () => notice).mockRejectedValueOnce(new TypeError('Failed to fetch'));

describe('QueueNotice, loaded late', () => {
	it('shows the waiting match once its code is here', async () => {
		const screen = await setup(1, async () => notice);
		await expect.element(screen.getByTestId('queue-waiting')).toBeVisible();
	});

	it('says the match is still on the device when the code did not load, and tries again', async () => {
		const screen = await setup(1, failing());
		await expect
			.element(screen.getByText("We couldn't load the matches waiting on this device."))
			.toBeVisible();
		await expect.element(screen.getByText(/They are still on this device\./)).toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(screen.getByTestId('queue-waiting')).toBeVisible();
	});

	it('shows nothing when the code did not load and no match waits', async () => {
		const load = failing();
		const screen = await setup(0, load);
		await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
	});
});
