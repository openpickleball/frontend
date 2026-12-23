/** A queued match that reached the backend too late (frontend#616). Made-up players and account. */
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createApi } from '#lib/api/index.js';
import { createOfflineQueue } from '../queue.svelte.js';
import { sendQueued } from '../send.js';
import { memoryStore } from '../store.js';
import type { MatchBody } from '../types.js';
import QueueNotice from './queue-notice.svelte';

const EMAIL = 'avery.nightjar@example.test';
const OWN = 'P-AAAA-BBBB';
const BACKEND = 'A match must be sent to OPEN within 30 days of the date it was played.';
const LATE =
	"It wasn't sent in time. A match must be sent within 30 days of the day it was played.";
const FIX = 'If the date is wrong, fix it and record the match again.';

const body: MatchBody = {
	format: 'singles',
	played_on: '2026-11-12',
	team_a: [OWN],
	team_b: ['P-CCCC-DDDD'],
	games: [{ team_a: 11, team_b: 6 }]
};
const tooOld = { field: 'body.played_on', code: 'too_old', message: BACKEND };

/** A queue with one match, refused by a 422 with these issues, read through the real client. */
async function refusedWith(errors: { field: string; code: string; message: string }[]) {
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up-token',
		fetch: async (input, init) => {
			// The player has no match on that day, so the queue sends this one.
			const read = new Request(input, init).method === 'GET';
			const answer = read
				? { items: [], count: 0 }
				: { code: 'validation_error', message: 'The request is not valid.', errors };
			return new Response(JSON.stringify(answer), {
				status: read ? 200 : 422,
				headers: { 'Content-Type': 'application/json' }
			});
		}
	});
	const store = memoryStore();
	const make = () =>
		createOfflineQueue({
			store,
			send: (match) => sendQueued(match, { api }),
			online: () => true,
			exclusive: (work) => work()
		});
	const queue = make();
	await queue.setAccount(EMAIL);
	await queue.add({ own: OWN, body, form: {} });
	await queue.flush();
	const onfix = vi.fn();
	return { queue, make, onfix, screen: await render(QueueNotice, { queue, onfix }) };
}
const lines = (screen: Awaited<ReturnType<typeof refusedWith>>['screen']) =>
	[...screen.container.querySelectorAll('li')].map((line) => line.textContent?.trim());

describe('QueueNotice for a match that is too old', () => {
	it('says it came too late and what to do, once, with both buttons', async () => {
		const { queue, screen, onfix } = await refusedWith([tooOld]);
		const refused = screen.getByTestId('queue-refused');
		await expect.element(refused.getByText('Played 12 Nov 2026 · 11-6')).toBeVisible();
		expect(lines(screen)).toEqual([LATE, FIX]);

		await screen.getByRole('button', { name: 'Fix and record again' }).click();
		// The form gets the backend's answer for its date field.
		expect(onfix.mock.calls[0][0].problem.fields).toEqual({ played_on: [BACKEND] });
		await screen.getByRole('button', { name: 'Delete' }).click();
		await expect.element(refused).not.toBeInTheDocument();
		expect(queue.unsent).toBe(0);
	});

	it('also says what else was wrong', async () => {
		const other = 'No player has this OPEN Code.';
		const { screen } = await refusedWith([
			{ field: 'body.team_b.0', code: 'unknown_player', message: other },
			tooOld
		]);
		expect(lines(screen)).toEqual([LATE, FIX, other]);
	});

	it('says the same after the app opens again', async () => {
		const { make, screen: before } = await refusedWith([tooOld]);
		await before.unmount();
		const queue = make();
		await queue.setAccount(EMAIL);
		const screen = await render(QueueNotice, { queue, onfix: vi.fn() });
		expect(lines(screen)).toEqual([LATE, FIX]);
	});
});
